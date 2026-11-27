from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, BackgroundTasks, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Empleado, Asistencia, AdminUser
from app.schemas import CheckInRequest, CheckInResponse, AsistenciaResponse
from app.config import settings
from app.services.face_service import (
    verify_liveness_and_extract_frontal,
    find_matching_employee,
    COSINE_THRESHOLD,
    MARGIN_THRESHOLD,
    FaceValidationError,
    LivenessError,
    AmbiguousMatchError
)
from app.services.geo_service import (
    background_resolve_attendance_address,
    format_coords_fallback
)
from app.auth import get_current_admin

router = APIRouter(prefix="/api/attendance", tags=["Marcaje y Registros"])

@router.post("/check-in", response_model=CheckInResponse)
def check_in(
    payload: CheckInRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    """
    Marcaje biométrico público con Prueba de Vida Activa (Kiosko):
    1. Valida prueba de vida 3D en 2 frames (frontal + giro) contra ataques con fotos/pantallas.
    2. Valida rostro 1:N estricto (umbral 0.50 + margen 0.08) contra empleados activos.
    3. Guarda de inmediato el registro de asistencia en la base de datos (< 200 ms).
    4. Dispara la geocodificación inversa a texto plano en segundo plano (BackgroundTasks).
    """
    # 1. Prueba de vida activa (Anti-Spoofing) y extracción de embedding frontal
    try:
        query_embedding = verify_liveness_and_extract_frontal(
            frame_frontal_b64=payload.frame_frontal,
            frame_giro_b64=payload.frame_giro,
            expected_direction=payload.expected_direction
        )
    except (FaceValidationError, LivenessError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc)
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"No fue posible validar la prueba de vida y biometría: {str(exc)}"
        )

    # 2. Match 1:N estricto contra empleados activos
    active_employees = db.query(Empleado).filter(Empleado.is_active == True).all()
    if not active_employees:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No hay colaboradores activos registrados en el sistema para cotejo biométrico."
        )

    try:
        matched_employee, similarity_score = find_matching_employee(
            query_embedding=query_embedding,
            active_employees=active_employees,
            threshold=COSINE_THRESHOLD,
            margin_threshold=MARGIN_THRESHOLD
        )
    except AmbiguousMatchError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc)
        )

    if not matched_employee:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Rostro no reconocido. Verifica que estés registrado como colaborador activo y que tu rostro esté bien iluminado."
        )

    # 3. Guardar inmediatamente el registro de asistencia
    now = datetime.utcnow()
    initial_address = "Procesando ubicación..." if (payload.latitude is not None and payload.longitude is not None) else format_coords_fallback(None, None)

    attendance = Asistencia(
        employee_id=matched_employee.id,
        timestamp=now,
        status=payload.status or "IN",
        source=payload.source or "web_mobile",
        latitude=payload.latitude,
        longitude=payload.longitude,
        location_address=initial_address,
        similarity_score=similarity_score
    )
    db.add(attendance)
    db.commit()
    db.refresh(attendance)

    # 4. Disparar geolocalización inversa asíncrona no bloqueante en BackgroundTasks
    if payload.latitude is not None and payload.longitude is not None:
        background_tasks.add_task(
            background_resolve_attendance_address,
            attendance.id,
            payload.latitude,
            payload.longitude
        )

    return CheckInResponse(
        success=True,
        message=f"Marcaje de {('Entrada' if attendance.status == 'IN' else 'Salida')} registrado exitosamente para {matched_employee.full_name}",
        attendance_id=attendance.id,
        employee_id=matched_employee.id,
        employee_name=matched_employee.full_name,
        employee_code=matched_employee.employee_code,
        timestamp=now,
        status=attendance.status,
        latitude=payload.latitude,
        longitude=payload.longitude,
        location_address=initial_address,
        similarity_score=similarity_score,
        face_image_url=f"/storage/{matched_employee.face_image_path}"
    )

@router.get("/logs", response_model=List[AsistenciaResponse])
def get_attendance_logs(
    limit: int = Query(100, ge=1, le=500),
    employee_id: Optional[int] = Query(None),
    status_filter: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin)
):
    """
    Consulta el historial completo de entradas y salidas con su dirección legible (Protegido con JWT).
    """
    query = db.query(Asistencia).join(Empleado)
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
