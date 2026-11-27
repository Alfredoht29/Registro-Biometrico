from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Empleado, AdminUser
from app.schemas import EmpleadoCreate, EmpleadoResponse, EmpleadoDismissRequest
from app.services.face_service import (
    decode_base64_image,
    save_optimized_face_image,
    extract_face_embedding,
    find_duplicate_employee,
    DUPLICATE_THRESHOLD,
    FaceValidationError
)
from app.services.minmoe_service import minmoe_client
from app.auth import get_current_admin

router = APIRouter(prefix="/api/employees", tags=["Gestión de Empleados"])

@router.get("", response_model=List[EmpleadoResponse])
def list_employees(
    include_dismissed: bool = Query(True, description="Incluir empleados dados de baja en el listado"),
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin)
):
    """Lista todos los empleados registrados (Protegido con JWT)."""
    query = db.query(Empleado)
    if not include_dismissed:
        query = query.filter(Empleado.is_active == True)
    
    employees = query.order_by(Empleado.created_at.desc()).all()
    results = []
    for emp in employees:
        resp = EmpleadoResponse.model_validate(emp)
        resp.full_name = emp.full_name
        results.append(resp)
    return results

@router.post("", response_model=EmpleadoResponse, status_code=status.HTTP_201_CREATED)
def create_employee(
    payload: EmpleadoCreate,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin)
):
    """
    Enrola un nuevo empleado (Protegido con JWT):
    1. Valida código de empleado único.
    2. Comprime la foto a JPEG ligero (~100-150 KB).
    3. Extrae embedding facial normalizado.
    4. Guarda en la base de datos local SQLite.
    5. Dispara sincronización placeholder a terminal MinMoe.
    """
    existing = db.query(Empleado).filter(Empleado.employee_code == payload.employee_code.strip()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Ya existe un empleado con el código '{payload.employee_code}'."
        )

    try:
        pil_img = decode_base64_image(payload.image_base64)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Error decodificando imagen facial: {str(exc)}"
        )

    try:
        embedding = extract_face_embedding(pil_img)
    except FaceValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc)
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Error en biometría facial: {str(exc)}"
        )

    # Validar que el rostro no esté ya registrado con otro colaborador activo (score >= 0.48)
    active_employees = db.query(Empleado).filter(Empleado.is_active == True).all()
    dup_emp, dup_score = find_duplicate_employee(
        new_embedding=embedding,
        active_employees=active_employees,
        duplicate_threshold=DUPLICATE_THRESHOLD
    )
    if dup_emp is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Este rostro ya está registrado con el colaborador activo "
                f"'{dup_emp.full_name}' (Código: {dup_emp.employee_code}). "
                "No se permite registrar el mismo rostro dos veces."
            )
        )

    # Guardar imagen optimizada en disco (~100-150 KB)
    abs_path, rel_path = save_optimized_face_image(pil_img, filename_prefix=f"emp_{payload.employee_code.strip()}")

    new_emp = Empleado(
        employee_code=payload.employee_code.strip(),
        first_name=payload.first_name.strip(),
        last_name=payload.last_name.strip(),
        face_image_path=rel_path,
        face_embedding=embedding,
        is_active=True,
        created_at=datetime.utcnow()
    )

    db.add(new_emp)
    db.commit()
    db.refresh(new_emp)

    # Integración placeholder con terminal MinMoe
    minmoe_client.sync_employee(
        employee_code=new_emp.employee_code,
        name=new_emp.full_name,
        photo_path=abs_path
    )

    resp = EmpleadoResponse.model_validate(new_emp)
    resp.full_name = new_emp.full_name
    return resp

@router.post("/{employee_id}/dismiss", response_model=EmpleadoResponse)
def dismiss_employee(
    employee_id: int,
    payload: EmpleadoDismissRequest,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin)
):
    """
    Realiza la baja lógica de un empleado (Protegido con JWT):
    1. Marca is_active = False.
    2. Registra motivo de baja y fecha/hora exacta.
    3. Notifica baja placeholder a terminal MinMoe.
    """
    emp = db.query(Empleado).filter(Empleado.id == employee_id).first()
    if not emp:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Empleado con ID {employee_id} no encontrado."
        )

    if not emp.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"El empleado {emp.full_name} ya se encuentra dado de baja."
        )

    emp.is_active = False
    emp.dismissal_reason = payload.dismissal_reason.strip()
    emp.dismissed_at = datetime.utcnow()

    db.commit()
    db.refresh(emp)

    # Notificar baja placeholder a terminal MinMoe
    minmoe_client.delete_employee(emp.employee_code)

    resp = EmpleadoResponse.model_validate(emp)
    resp.full_name = emp.full_name
    return resp
