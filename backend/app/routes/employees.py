from fastapi.responses import FileResponse
import shutil
from datetime import datetime
from pathlib import Path
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session
from app.config import settings
from app.database import get_db
from app.models import Empleado, Horario, Suscripcion, AdminUser
from app.schemas import (
    EmpleadoCreate,
    EmpleadoUpdate,
    EmpleadoResponse,
    EmpleadoDismissRequest,
    LicenseStatusResponse,
)
from app.services.face_service import (
    decode_base64_image,
    save_optimized_face_image,
    extract_face_embedding,
    find_duplicate_employee,
    DUPLICATE_THRESHOLD,
    FaceValidationError,
)
from app.services.minmoe_service import minmoe_client
from app.auth import get_current_admin, get_tenant_empresa_id

router = APIRouter(prefix="/api/employees", tags=["Gestión de Empleados"])


def _to_empleado_response(emp: Empleado) -> EmpleadoResponse:
    resp = EmpleadoResponse.model_validate(emp)
    resp.full_name = emp.full_name
    if emp.horario:
        resp.horario_name = emp.horario.name
        resp.horario_entry_time = emp.horario.entry_time
    return resp


def _compute_license_status(db: Session, empresa_id: int) -> LicenseStatusResponse:
    active_count = (
        db.query(Empleado)
        .filter(Empleado.empresa_id == empresa_id, Empleado.is_active == True)
        .count()
    )
    dismissed_count = (
        db.query(Empleado)
        .filter(Empleado.empresa_id == empresa_id, Empleado.is_active == False)
        .count()
    )
    sub = db.query(Suscripcion).filter(Suscripcion.empresa_id == empresa_id).first()
    sub_status = sub.status if sub else "ACTIVE"
    eff_limit = sub.effective_employee_limit if sub else None
    plan_name = sub.plan.name if (sub and sub.plan) else None

    can_add = sub_status == "ACTIVE" and (eff_limit is None or active_count < eff_limit)
    return LicenseStatusResponse(
        empresa_id=empresa_id,
        active_count=active_count,
        dismissed_count=dismissed_count,
        employee_limit=eff_limit,
        plan_name=plan_name,
        status=sub_status,
        can_add=can_add,
    )


def _enforce_license_limit(db: Session, empresa_id: int) -> None:
    lic = _compute_license_status(db, empresa_id)
    if lic.status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="La suscripción de esta empresa se encuentra suspendida. Contacta al administrador de la plataforma.",
        )
    if lic.employee_limit is not None and lic.active_count >= lic.employee_limit:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Se alcanzó el límite de licencias activas de tu plan "
                f"({lic.active_count} / {lic.employee_limit}). "
                "Actualiza tu plan o da de baja a un colaborador para liberar una licencia."
            ),
        )



@router.get("/{employee_id}/photo")
def get_employee_photo(
    employee_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    empresa_id = get_tenant_empresa_id(request)

    emp = db.query(Empleado).filter(
        Empleado.id == employee_id,
        Empleado.empresa_id == empresa_id,
    ).first()

    if not emp or not emp.face_image_path:
        raise HTTPException(
            status_code=404,
            detail="Fotografia no encontrada."
        )

    root = settings.STORAGE_DIR.resolve()
    photo = (root / emp.face_image_path).resolve()

    if not photo.is_relative_to(root) or not photo.is_file():
        raise HTTPException(
            status_code=404,
            detail="Fotografia no encontrada."
        )

    return FileResponse(
        path=str(photo),
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/license", response_model=LicenseStatusResponse)
def get_license_status(
    request: Request,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """Retorna el conteo actual de licencias activas frente al límite contratado por la empresa."""
    empresa_id = get_tenant_empresa_id(request)
    return _compute_license_status(db, empresa_id)


@router.get("", response_model=List[EmpleadoResponse])
def list_employees(
    request: Request,
    include_dismissed: bool = Query(True, description="Incluir empleados dados de baja en el listado"),
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """Lista los empleados registrados de la empresa actual (Protegido con JWT)."""
    empresa_id = get_tenant_empresa_id(request)
    query = db.query(Empleado).filter(Empleado.empresa_id == empresa_id)
    if not include_dismissed:
        query = query.filter(Empleado.is_active == True)

    employees = query.order_by(Empleado.is_active.desc(), Empleado.created_at.desc()).all()
    return [_to_empleado_response(emp) for emp in employees]


@router.post("", response_model=EmpleadoResponse, status_code=status.HTTP_201_CREATED)
def create_employee(
    payload: EmpleadoCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """
    Enrola un nuevo empleado dentro del Tenant:
    1. Valida licencias disponibles (activos < limite_suscripcion).
    2. Valida código único dentro de la empresa y horario válido.
    3. Extrae embedding facial y valida duplicados solo dentro de empleados activos de la empresa.
    4. Guarda foto optimizada en ./storage/faces/{empresa_id}/.
    """
    empresa_id = get_tenant_empresa_id(request)
    _enforce_license_limit(db, empresa_id)

    clean_code = payload.employee_code.strip()
    existing = (
        db.query(Empleado)
        .filter(Empleado.empresa_id == empresa_id, Empleado.employee_code == clean_code)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Ya existe un empleado con el código '{clean_code}' en esta empresa.",
        )

    horario_id = payload.horario_id
    if horario_id is not None:
        sched = (
            db.query(Horario)
            .filter(Horario.id == horario_id, Horario.empresa_id == empresa_id)
            .first()
        )
        if not sched:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="El horario seleccionado no pertenece a esta empresa.",
            )

    try:
        pil_img = decode_base64_image(payload.image_base64)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Error decodificando imagen facial: {str(exc)}",
        )

    try:
        embedding = extract_face_embedding(pil_img)
    except FaceValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Error en biometría facial: {str(exc)}",
        )

    active_employees = (
        db.query(Empleado)
        .filter(Empleado.empresa_id == empresa_id, Empleado.is_active == True)
        .all()
    )
    dup_emp, _ = find_duplicate_employee(
        new_embedding=embedding,
        active_employees=active_employees,
        duplicate_threshold=DUPLICATE_THRESHOLD,
    )
    if dup_emp is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Este rostro ya está registrado con el colaborador activo "
                f"'{dup_emp.full_name}' (Código: {dup_emp.employee_code}). "
                "No se permite registrar el mismo rostro dos veces."
            ),
        )

    # Guardar imagen optimizada y ubicarla en ./storage/faces/{empresa_id}/
    raw_abs_path, _ = save_optimized_face_image(pil_img, filename_prefix=f"emp_{clean_code}")
    src_path = Path(raw_abs_path)
    tenant_faces_dir = settings.FACES_DIR / str(empresa_id)
    tenant_faces_dir.mkdir(parents=True, exist_ok=True)
    dest_path = tenant_faces_dir / src_path.name
    shutil.move(str(src_path), str(dest_path))
    rel_path = f"faces/{empresa_id}/{dest_path.name}"

    new_emp = Empleado(
        empresa_id=empresa_id,
        horario_id=horario_id,
        employee_code=clean_code,
        first_name=payload.first_name.strip(),
        last_name=payload.last_name.strip(),
        face_image_path=rel_path,
        face_embedding=embedding,
        is_active=True,
        created_at=datetime.utcnow(),
    )

    db.add(new_emp)
    db.commit()
    db.refresh(new_emp)

    minmoe_client.sync_employee(
        employee_code=new_emp.employee_code,
        name=new_emp.full_name,
        photo_path=str(dest_path),
    )

    return _to_empleado_response(new_emp)


@router.put("/{employee_id}", response_model=EmpleadoResponse)
def update_employee(
    employee_id: int,
    payload: EmpleadoUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """Actualiza datos básicos y horario asignado de un empleado de la empresa."""
    empresa_id = get_tenant_empresa_id(request)
    emp = (
        db.query(Empleado)
        .filter(Empleado.id == employee_id, Empleado.empresa_id == empresa_id)
        .first()
    )
    if not emp:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Empleado no encontrado.",
        )

    if payload.employee_code is not None:
        clean_code = payload.employee_code.strip()
        dup_code = (
            db.query(Empleado)
            .filter(
                Empleado.empresa_id == empresa_id,
                Empleado.employee_code == clean_code,
                Empleado.id != employee_id,
            )
            .first()
        )
        if dup_code:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Ya existe otro empleado con el código '{clean_code}' en esta empresa.",
            )
        emp.employee_code = clean_code

    if payload.first_name is not None:
        emp.first_name = payload.first_name.strip()
    if payload.last_name is not None:
        emp.last_name = payload.last_name.strip()

    if "horario_id" in payload.model_fields_set:
        if payload.horario_id is not None:
            sched = (
                db.query(Horario)
                .filter(Horario.id == payload.horario_id, Horario.empresa_id == empresa_id)
                .first()
            )
            if not sched:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="El horario seleccionado no pertenece a esta empresa.",
                )
        emp.horario_id = payload.horario_id

    db.commit()
    db.refresh(emp)
    return _to_empleado_response(emp)


@router.post("/{employee_id}/dismiss", response_model=EmpleadoResponse)
def dismiss_employee(
    employee_id: int,
    payload: EmpleadoDismissRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """Realiza la baja lógica de un empleado liberando su licencia activa sin borrar historial."""
    empresa_id = get_tenant_empresa_id(request)
    emp = (
        db.query(Empleado)
        .filter(Empleado.id == employee_id, Empleado.empresa_id == empresa_id)
        .first()
    )
    if not emp:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Empleado con ID {employee_id} no encontrado.",
        )

    if not emp.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"El empleado {emp.full_name} ya se encuentra dado de baja.",
        )

    emp.is_active = False
    emp.dismissal_reason = payload.dismissal_reason.strip()
    emp.dismissed_at = datetime.utcnow()

    db.commit()
    db.refresh(emp)

    minmoe_client.delete_employee(emp.employee_code)

    return _to_empleado_response(emp)


@router.post("/{employee_id}/reactivate", response_model=EmpleadoResponse)
def reactivate_employee(
    employee_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """
    Reactiva un empleado dado de baja validando primero que existan licencias disponibles
    en la suscripción de la empresa (si activos >= limite_suscripcion, rechaza con HTTP 403).
    """
    empresa_id = get_tenant_empresa_id(request)
    emp = (
        db.query(Empleado)
        .filter(Empleado.id == employee_id, Empleado.empresa_id == empresa_id)
        .first()
    )
    if not emp:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Empleado no encontrado.",
        )

    if emp.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"El colaborador {emp.full_name} ya se encuentra activo.",
        )

    _enforce_license_limit(db, empresa_id)

    active_employees = (
        db.query(Empleado)
        .filter(Empleado.empresa_id == empresa_id, Empleado.is_active == True)
        .all()
    )
    dup_emp, _ = find_duplicate_employee(
        new_embedding=emp.face_embedding,
        active_employees=active_employees,
        duplicate_threshold=DUPLICATE_THRESHOLD,
    )
    if dup_emp is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"El rostro de este expediente coincide con otro colaborador actualmente activo "
                f"('{dup_emp.full_name}', Código: {dup_emp.employee_code})."
            ),
        )

    emp.is_active = True
    emp.dismissal_reason = None
    emp.dismissed_at = None

    db.commit()
    db.refresh(emp)

    abs_photo = settings.STORAGE_DIR / emp.face_image_path
    minmoe_client.sync_employee(
        employee_code=emp.employee_code,
        name=emp.full_name,
        photo_path=str(abs_photo),
    )

    return _to_empleado_response(emp)
