from datetime import datetime, timedelta, timezone
from typing import List, Optional
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session
from app.config import settings
from app.database import get_db
from app.models import Empleado, Asistencia, Horario, Suscripcion, AdminUser
from app.schemas import (
    CheckInRequest,
    CheckInResponse,
    AsistenciaResponse,
    JustificacionRetrasoRequest,
    GPS_REQUIRED_ERROR_MSG,
    MINMOE_TERMINAL_SOURCE,
    is_valid_gps_coordinates,
)
from app.services.face_service import (
    verify_liveness_and_extract_frontal,
    find_matching_employee,
    COSINE_THRESHOLD,
    MARGIN_THRESHOLD,
    FaceValidationError,
    LivenessError,
    AmbiguousMatchError,
)
from app.services.geo_service import resolve_attendance_address
from app.auth import get_current_admin, get_tenant_empresa_id

router = APIRouter(prefix="/api/attendance", tags=["Marcaje y Registros"])


def _get_local_wall_datetime() -> datetime:
    """Obtiene la fecha y hora local de referencia para evaluar horarios de entrada."""
    now_utc = datetime.now(timezone.utc)
    try:
        tz = ZoneInfo(settings.APP_TIMEZONE)
    except Exception:
        tz = timezone(timedelta(hours=-6))
    return now_utc.astimezone(tz).replace(tzinfo=None)


def _evaluate_is_late(db: Session, empresa_id: int, employee: Empleado, status_type: str) -> bool:
    """Evalúa si un marcaje de tipo IN excede entry_time + tolerance_minutes del horario aplicable."""
    if status_type != "IN":
        return False

    schedule: Optional[Horario] = None
    if employee.horario_id is not None:
        schedule = (
            db.query(Horario)
            .filter(Horario.id == employee.horario_id, Horario.empresa_id == empresa_id)
            .first()
        )
    if schedule is None:
        schedule = (
            db.query(Horario)
            .filter(Horario.empresa_id == empresa_id, Horario.is_default == True)
            .first()
        )
    if schedule is None:
        return False

    local_now = _get_local_wall_datetime()
    limit_dt = datetime.combine(local_now.date(), schedule.entry_time) + timedelta(
        minutes=schedule.tolerance_minutes or 0
    )
    return local_now > limit_dt


@router.post("/check-in", response_model=CheckInResponse)
def check_in(
    payload: CheckInRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Marcaje biométrico público con Prueba de Vida Activa (Kiosko Multi-Tenant):
    1. Valida suscripción activa de la empresa.
    2. Valida prueba de vida 3D en 2 frames (frontal + giro).
    3. Pre-filtra estrictamente por empresa_id e is_active == True.
    4. Evalúa puntualidad contra horario.entry_time + tolerance_minutes en marcajes IN.
    5. Inserta en PostgreSQL sin similarity_score.
    """
    empresa_id = get_tenant_empresa_id(request)

    effective_source = (payload.source or "web_mobile").strip() or "web_mobile"
    if effective_source != MINMOE_TERMINAL_SOURCE and not is_valid_gps_coordinates(
        payload.latitude, payload.longitude
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=GPS_REQUIRED_ERROR_MSG,
        )

    sub = db.query(Suscripcion).filter(Suscripcion.empresa_id == empresa_id).first()
    if sub and sub.status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="El servicio de asistencia para esta empresa se encuentra suspendido temporalmente.",
        )

    # 1. Prueba de vida activa (Anti-Spoofing) y extracción de embedding frontal
    try:
        query_embedding = verify_liveness_and_extract_frontal(
            frame_frontal_b64=payload.frame_frontal,
            frame_giro_b64=payload.frame_giro,
            expected_direction=payload.expected_direction,
        )
    except (FaceValidationError, LivenessError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"No fue posible validar la prueba de vida y biometría: {str(exc)}",
        )

    # 2. Pre-filtrado biométrico estricto por empresa_id e is_active == True
    active_employees = (
        db.query(Empleado)
        .filter(Empleado.empresa_id == empresa_id, Empleado.is_active == True)
        .all()
    )
    if not active_employees:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No hay colaboradores activos registrados en esta empresa para cotejo biométrico.",
        )

    try:
        matched_employee, _ = find_matching_employee(
            query_embedding=query_embedding,
            active_employees=active_employees,
            threshold=COSINE_THRESHOLD,
            margin_threshold=MARGIN_THRESHOLD,
        )
    except AmbiguousMatchError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )

    if not matched_employee:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Rostro no reconocido. Verifica que estés registrado como colaborador activo en esta empresa y con buena iluminación.",
        )

    # 3. Evaluar horario/retardo y resolver dirección en texto plano previo al INSERT
    now = datetime.utcnow()
    effective_status = payload.status or "IN"
    is_late = _evaluate_is_late(db, empresa_id, matched_employee, effective_status)
    if effective_source == MINMOE_TERMINAL_SOURCE:
        effective_latitude = None
        effective_longitude = None
        resolved_address = "Terminal Física MinMoe"
    else:
        effective_latitude = payload.latitude
        effective_longitude = payload.longitude
        resolved_address = resolve_attendance_address(effective_latitude, effective_longitude)

    attendance = Asistencia(
        empresa_id=empresa_id,
        employee_id=matched_employee.id,
        timestamp=now,
        status=effective_status,
        source=effective_source,
        latitude=effective_latitude,
        longitude=effective_longitude,
        location_address=resolved_address,
        is_late=is_late,
        justificacion_retraso=None,
    )
    db.add(attendance)
    db.commit()
    db.refresh(attendance)

    return CheckInResponse(
        success=True,
        message=f"Marcaje de {('Entrada' if attendance.status == 'IN' else 'Salida')} registrado exitosamente para {matched_employee.full_name}",
        attendance_id=attendance.id,
        employee_id=matched_employee.id,
        employee_name=matched_employee.full_name,
        employee_code=matched_employee.employee_code,
        timestamp=now,
        status=attendance.status,
        is_late=is_late,
        latitude=effective_latitude,
        longitude=effective_longitude,
        maps_url=attendance.maps_url,
        location_address=resolved_address,
        face_image_url=f"/storage/{matched_employee.face_image_path}",
    )


@router.get("/logs", response_model=List[AsistenciaResponse])
def get_attendance_logs(
    request: Request,
    limit: int = Query(100, ge=1, le=500),
    employee_id: Optional[int] = Query(None),
    status_filter: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """Consulta el historial de entradas y salidas de la empresa actual (Protegido con JWT)."""
    empresa_id = get_tenant_empresa_id(request)
    query = (
        db.query(Asistencia)
        .join(Empleado)
        .filter(Asistencia.empresa_id == empresa_id)
    )
    if employee_id:
        query = query.filter(Asistencia.employee_id == employee_id)
    if status_filter:
        query = query.filter(Asistencia.status == status_filter)

    attendances = query.order_by(Asistencia.timestamp.desc()).limit(limit).all()
    results = []
    for att in attendances:
        resp = AsistenciaResponse.model_validate(att)
        if att.empleado:
            resp.employee_name = att.empleado.full_name
            resp.employee_code = att.empleado.employee_code
        results.append(resp)
    return results


@router.patch("/{attendance_id}/justify", response_model=AsistenciaResponse)
@router.post("/{attendance_id}/justify", response_model=AsistenciaResponse)
def justify_late_attendance(
    attendance_id: int,
    payload: JustificacionRetrasoRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """
    Registra por única ocasión la justificación de un retardo (permitido por el trigger
    de inmutabilidad únicamente cuando justificacion_retraso es NULL).
    """
    empresa_id = get_tenant_empresa_id(request)
    att = (
        db.query(Asistencia)
        .filter(Asistencia.id == attendance_id, Asistencia.empresa_id == empresa_id)
        .first()
    )
    if not att:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registro de asistencia no encontrado.",
        )
    if not att.is_late:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Solo se puede registrar justificación en marcajes con retardo.",
        )
    if att.justificacion_retraso is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Este retardo ya cuenta con una justificación registrada y es inmutable.",
        )

    clean_reason = payload.justificacion_retraso.strip()
    db.query(Asistencia).filter(
        Asistencia.id == attendance_id, Asistencia.empresa_id == empresa_id
    ).update({"justificacion_retraso": clean_reason}, synchronize_session=False)
    db.commit()

    updated = (
        db.query(Asistencia)
        .filter(Asistencia.id == attendance_id, Asistencia.empresa_id == empresa_id)
        .first()
    )
    resp = AsistenciaResponse.model_validate(updated)
    if updated.empleado:
        resp.employee_name = updated.empleado.full_name
        resp.employee_code = updated.empleado.employee_code
    return resp
