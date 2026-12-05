from typing import List
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Horario, Empleado, AdminUser
from app.schemas import HorarioCreate, HorarioUpdate, HorarioResponse, MessageResponse
from app.auth import get_current_admin, get_tenant_empresa_id

router = APIRouter(prefix="/api/schedules", tags=["Horarios y Tolerancias"])


@router.get("", response_model=List[HorarioResponse])
def list_schedules(
    request: Request,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """Lista los horarios configurados de la empresa actual."""
    empresa_id = get_tenant_empresa_id(request)
    return (
        db.query(Horario)
        .filter(Horario.empresa_id == empresa_id)
        .order_by(Horario.is_default.desc(), Horario.entry_time.asc(), Horario.id.asc())
        .all()
    )


@router.post("", response_model=HorarioResponse, status_code=status.HTTP_201_CREATED)
def create_schedule(
    payload: HorarioCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """Crea un nuevo horario de entrada para la empresa actual."""
    empresa_id = get_tenant_empresa_id(request)
    existing_count = db.query(Horario).filter(Horario.empresa_id == empresa_id).count()
    make_default = payload.is_default or existing_count == 0

    if make_default:
        db.query(Horario).filter(Horario.empresa_id == empresa_id).update(
            {"is_default": False}, synchronize_session=False
        )

    schedule = Horario(
        empresa_id=empresa_id,
        name=payload.name.strip(),
        entry_time=payload.entry_time,
        tolerance_minutes=payload.tolerance_minutes,
        is_default=make_default,
    )
    db.add(schedule)
    db.commit()
    db.refresh(schedule)
    return schedule


@router.put("/{schedule_id}", response_model=HorarioResponse)
def update_schedule(
    schedule_id: int,
    payload: HorarioUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """Actualiza un horario existente de la empresa actual."""
    empresa_id = get_tenant_empresa_id(request)
    schedule = (
        db.query(Horario)
        .filter(Horario.id == schedule_id, Horario.empresa_id == empresa_id)
        .first()
    )
    if not schedule:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Horario no encontrado.",
        )

    if payload.name is not None:
        schedule.name = payload.name.strip()
    if payload.entry_time is not None:
        schedule.entry_time = payload.entry_time
    if payload.tolerance_minutes is not None:
        schedule.tolerance_minutes = payload.tolerance_minutes
    if payload.is_default is not None:
        if payload.is_default:
            db.query(Horario).filter(
                Horario.empresa_id == empresa_id, Horario.id != schedule_id
            ).update({"is_default": False}, synchronize_session=False)
            schedule.is_default = True
        else:
            schedule.is_default = False

    db.commit()
    db.refresh(schedule)
    return schedule


@router.delete("/{schedule_id}", response_model=MessageResponse)
def delete_schedule(
    schedule_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """Elimina un horario de la empresa desvinculando a los empleados que lo tenían asignado."""
    empresa_id = get_tenant_empresa_id(request)
    schedule = (
        db.query(Horario)
        .filter(Horario.id == schedule_id, Horario.empresa_id == empresa_id)
        .first()
    )
    if not schedule:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Horario no encontrado.",
        )

    was_default = schedule.is_default
    db.query(Empleado).filter(
        Empleado.empresa_id == empresa_id, Empleado.horario_id == schedule_id
    ).update({"horario_id": None}, synchronize_session=False)

    db.delete(schedule)
    db.flush()

    if was_default:
        next_default = (
            db.query(Horario)
            .filter(Horario.empresa_id == empresa_id)
            .order_by(Horario.id.asc())
            .first()
        )
        if next_default:
            next_default.is_default = True

    db.commit()
    return MessageResponse(message="Horario eliminado correctamente.")
