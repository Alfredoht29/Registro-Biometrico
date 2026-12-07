import re
from datetime import datetime, time
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Empresa, Plan, Suscripcion, Empleado, Horario, AdminUser
from app.schemas import (
    PlanResponse,
    EmpresaCreateRequest,
    EmpresaUpdateRequest,
    SuscripcionUpdateRequest,
    EmpresaSuperAdminResponse,
    SuscripcionSummary,
    TenantAdminCreateRequest,
    TenantAdminResponse,
    TenantAdminWithTempPasswordResponse,
    MessageResponse,
)
from app.auth import require_superadmin, get_password_hash, generate_temporary_password

router = APIRouter(prefix="/api/superadmin", tags=["SuperAdmin Multi-Tenant"])

RESERVED_SUBDOMAINS = {"admin", "adminchecador", "www", "api", "mail", "ftp", "localhost"}
SUBDOMAIN_REGEX = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")


def _normalize_and_validate_subdomain(raw_sub: str) -> str:
    sub = (raw_sub or "").strip().lower()
    if not SUBDOMAIN_REGEX.match(sub):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El subdominio solo puede contener letras minúsculas, números y guiones intermedios (mínimo 2 caracteres).",
        )
    if sub in RESERVED_SUBDOMAINS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"El subdominio '{sub}' está reservado por el sistema.",
        )
    return sub


def _build_company_response(
    empresa: Empresa,
    active_count: int,
    dismissed_count: int,
) -> EmpresaSuperAdminResponse:
    sub = empresa.suscripcion
    sub_summary = None
    if sub and sub.plan:
        sub_summary = SuscripcionSummary(
            id=sub.id,
            plan_id=sub.plan_id,
            plan_name=sub.plan.name,
            plan_employee_limit=sub.plan.employee_limit,
            plan_price_mxn=sub.plan.price_mxn,
            custom_employee_limit=sub.custom_employee_limit,
            custom_price_mxn=sub.custom_price_mxn,
            effective_employee_limit=sub.effective_employee_limit,
            effective_price_mxn=sub.effective_price_mxn,
            status=sub.status,
            starts_at=sub.starts_at,
            ends_at=sub.ends_at,
        )

    return EmpresaSuperAdminResponse(
        id=empresa.id,
        name=empresa.name,
        subdomain=empresa.subdomain,
        logo_url=empresa.logo_url or "",
        primary_color=empresa.primary_color or "#2563eb",
        is_active=empresa.is_active,
        created_at=empresa.created_at,
        active_employees_count=active_count,
        dismissed_employees_count=dismissed_count,
        subscription=sub_summary,
    )


def _get_employee_counts_map(db: Session, empresa_ids: List[int]):
    if not empresa_ids:
        return {}, {}
    rows = (
        db.query(
            Empleado.empresa_id,
            Empleado.is_active,
            func.count(Empleado.id),
        )
        .filter(Empleado.empresa_id.in_(empresa_ids))
        .group_by(Empleado.empresa_id, Empleado.is_active)
        .all()
    )
    active_map = {}
    dismissed_map = {}
    for emp_id, is_act, cnt in rows:
        if is_act:
            active_map[emp_id] = int(cnt)
        else:
            dismissed_map[emp_id] = int(cnt)
    return active_map, dismissed_map


@router.get("/plans", response_model=List[PlanResponse])
def list_plans(
    db: Session = Depends(get_db),
    _superadmin: dict = Depends(require_superadmin),
):
    """Lista el catálogo completo de planes comerciales."""
    return db.query(Plan).order_by(Plan.id.asc()).all()


@router.get("/companies", response_model=List[EmpresaSuperAdminResponse])
def list_companies(
    db: Session = Depends(get_db),
    _superadmin: dict = Depends(require_superadmin),
):
    """Lista todas las empresas con su suscripción vigente y conteo de licencias activas."""
    companies = db.query(Empresa).order_by(Empresa.created_at.desc(), Empresa.id.desc()).all()
    emp_ids = [c.id for c in companies]
    active_map, dismissed_map = _get_employee_counts_map(db, emp_ids)
    return [
        _build_company_response(
            c,
            active_count=active_map.get(c.id, 0),
            dismissed_count=dismissed_map.get(c.id, 0),
        )
        for c in companies
    ]


@router.post("/companies", response_model=EmpresaSuperAdminResponse, status_code=status.HTTP_201_CREATED)
def create_company(
    payload: EmpresaCreateRequest,
    db: Session = Depends(get_db),
    _superadmin: dict = Depends(require_superadmin),
):
    """Registra una nueva empresa (Tenant), su suscripción inicial y su horario base por defecto."""
    subdomain = _normalize_and_validate_subdomain(payload.subdomain)

    existing = db.query(Empresa).filter(Empresa.subdomain == subdomain).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"El subdominio '{subdomain}' ya está asignado a otra empresa.",
        )

    plan = db.query(Plan).filter(Plan.id == payload.plan_id).first()
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="El plan seleccionado no existe.",
        )

    is_enterprise = plan.employee_limit is None and plan.price_mxn is None
    custom_limit = payload.custom_employee_limit if is_enterprise else None
    custom_price = payload.custom_price_mxn if is_enterprise else None

    empresa = Empresa(
        name=payload.name.strip(),
        subdomain=subdomain,
        logo_url=(payload.logo_url or "").strip(),
        primary_color=(payload.primary_color or "#2563eb").strip() or "#2563eb",
        is_active=payload.is_active,
        created_at=datetime.utcnow(),
    )
    db.add(empresa)
    db.flush()

    suscripcion = Suscripcion(
        empresa_id=empresa.id,
        plan_id=plan.id,
        custom_employee_limit=custom_limit,
        custom_price_mxn=custom_price,
        status="ACTIVE",
        starts_at=datetime.utcnow(),
        ends_at=payload.ends_at,
    )
    db.add(suscripcion)

    default_schedule = Horario(
        empresa_id=empresa.id,
        name="Horario General",
        entry_time=time(9, 0),
        tolerance_minutes=10,
        is_default=True,
    )
    db.add(default_schedule)

    db.commit()
    db.refresh(empresa)
    return _build_company_response(empresa, active_count=0, dismissed_count=0)


@router.put("/companies/{empresa_id}", response_model=EmpresaSuperAdminResponse)
def update_company(
    empresa_id: int,
    payload: EmpresaUpdateRequest,
    db: Session = Depends(get_db),
    _superadmin: dict = Depends(require_superadmin),
):
    """Actualiza datos generales, subdominio o estado activo/inactivo de una empresa."""
    empresa = db.query(Empresa).filter(Empresa.id == empresa_id).first()
    if not empresa:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Empresa no encontrada.",
        )

    if payload.subdomain is not None:
        new_sub = _normalize_and_validate_subdomain(payload.subdomain)
        dup = (
            db.query(Empresa)
            .filter(Empresa.subdomain == new_sub, Empresa.id != empresa_id)
            .first()
        )
        if dup:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"El subdominio '{new_sub}' ya está en uso por otra empresa.",
            )
        empresa.subdomain = new_sub

    if payload.name is not None:
        empresa.name = payload.name.strip()
    if payload.logo_url is not None:
        empresa.logo_url = payload.logo_url.strip()
    if payload.primary_color is not None and payload.primary_color.strip():
        empresa.primary_color = payload.primary_color.strip()
    if payload.is_active is not None:
        empresa.is_active = payload.is_active

    db.commit()
    db.refresh(empresa)
    active_map, dismissed_map = _get_employee_counts_map(db, [empresa.id])
    return _build_company_response(
        empresa,
        active_count=active_map.get(empresa.id, 0),
        dismissed_count=dismissed_map.get(empresa.id, 0),
    )


@router.put("/companies/{empresa_id}/subscription", response_model=EmpresaSuperAdminResponse)
def update_company_subscription(
    empresa_id: int,
    payload: SuscripcionUpdateRequest,
    db: Session = Depends(get_db),
    _superadmin: dict = Depends(require_superadmin),
):
    """Asigna o cambia el plan, estado de suscripción y límites/precios personalizados (Empresarial)."""
    empresa = db.query(Empresa).filter(Empresa.id == empresa_id).first()
    if not empresa:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Empresa no encontrada.",
        )

    plan = db.query(Plan).filter(Plan.id == payload.plan_id).first()
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="El plan seleccionado no existe.",
        )

    is_enterprise = plan.employee_limit is None and plan.price_mxn is None
    custom_limit = payload.custom_employee_limit if is_enterprise else None
    custom_price = payload.custom_price_mxn if is_enterprise else None

    sub = db.query(Suscripcion).filter(Suscripcion.empresa_id == empresa_id).first()
    if not sub:
        sub = Suscripcion(
            empresa_id=empresa_id,
            plan_id=plan.id,
            custom_employee_limit=custom_limit,
            custom_price_mxn=custom_price,
            status=payload.status,
            starts_at=payload.starts_at or datetime.utcnow(),
            ends_at=payload.ends_at,
        )
        db.add(sub)
    else:
        sub.plan_id = plan.id
        sub.custom_employee_limit = custom_limit
        sub.custom_price_mxn = custom_price
        sub.status = payload.status
        if payload.starts_at is not None:
            sub.starts_at = payload.starts_at
        sub.ends_at = payload.ends_at

    db.commit()
    db.refresh(empresa)
    active_map, dismissed_map = _get_employee_counts_map(db, [empresa.id])
    return _build_company_response(
        empresa,
        active_count=active_map.get(empresa.id, 0),
        dismissed_count=dismissed_map.get(empresa.id, 0),
    )


# --- Gestión Dinámica de Cuentas Admin por Tenant ---

@router.get("/tenants/{empresa_id}/admins", response_model=List[TenantAdminResponse])
def list_tenant_admins(
    empresa_id: int,
    db: Session = Depends(get_db),
    _superadmin: dict = Depends(require_superadmin),
):
    """Lista las cuentas de administrador registradas para un Tenant específico."""
    empresa = db.query(Empresa).filter(Empresa.id == empresa_id).first()
    if not empresa:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Empresa no encontrada.",
        )
    return (
        db.query(AdminUser)
        .filter(AdminUser.empresa_id == empresa_id)
        .order_by(AdminUser.id.asc())
        .all()
    )


@router.post(
    "/tenants/{empresa_id}/admins",
    response_model=TenantAdminWithTempPasswordResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_tenant_admin(
    empresa_id: int,
    payload: TenantAdminCreateRequest,
    db: Session = Depends(get_db),
    _superadmin: dict = Depends(require_superadmin),
):
    """
    Crea una cuenta de administrador para el Tenant generando una contraseña temporal segura (12 caracteres)
    con cambio obligatorio en el primer inicio de sesión. La contraseña temporal solo se muestra en esta respuesta.
    """
    empresa = db.query(Empresa).filter(Empresa.id == empresa_id).first()
    if not empresa:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Empresa no encontrada.",
        )

    clean_username = payload.username.strip()
    if not clean_username:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El nombre de usuario es obligatorio.",
        )

    existing = (
        db.query(AdminUser)
        .filter(AdminUser.empresa_id == empresa_id, AdminUser.username == clean_username)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Ya existe un administrador con el usuario '{clean_username}' en esta empresa.",
        )

    temp_password = generate_temporary_password(12)
    admin = AdminUser(
        empresa_id=empresa_id,
        username=clean_username,
        password_hash=get_password_hash(temp_password),
        must_change_password=True,
        token_version=1,
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)

    return TenantAdminWithTempPasswordResponse(
        id=admin.id,
        empresa_id=admin.empresa_id,
        username=admin.username,
        must_change_password=admin.must_change_password,
        token_version=admin.token_version,
        created_at=admin.created_at,
        updated_at=admin.updated_at,
        temporary_password=temp_password,
    )


@router.post(
    "/tenants/{empresa_id}/admins/{admin_id}/reset-password",
    response_model=TenantAdminWithTempPasswordResponse,
)
def reset_tenant_admin_password(
    empresa_id: int,
    admin_id: int,
    db: Session = Depends(get_db),
    _superadmin: dict = Depends(require_superadmin),
):
    """
    Resetea la contraseña de un administrador del Tenant: genera una nueva contraseña temporal,
    activa must_change_password = True e incrementa token_version para invalidar JWTs previos.
    """
    admin = (
        db.query(AdminUser)
        .filter(AdminUser.id == admin_id, AdminUser.empresa_id == empresa_id)
        .first()
    )
    if not admin:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cuenta de administrador no encontrada para esta empresa.",
        )

    temp_password = generate_temporary_password(12)
    admin.password_hash = get_password_hash(temp_password)
    admin.must_change_password = True
    admin.token_version = (admin.token_version or 1) + 1
    db.commit()
    db.refresh(admin)

    return TenantAdminWithTempPasswordResponse(
        id=admin.id,
        empresa_id=admin.empresa_id,
        username=admin.username,
        must_change_password=admin.must_change_password,
        token_version=admin.token_version,
        created_at=admin.created_at,
        updated_at=admin.updated_at,
        temporary_password=temp_password,
    )


@router.delete("/tenants/{empresa_id}/admins/{admin_id}", response_model=MessageResponse)
def delete_tenant_admin(
    empresa_id: int,
    admin_id: int,
    db: Session = Depends(get_db),
    _superadmin: dict = Depends(require_superadmin),
):
    """Elimina inmediatamente la cuenta de administrador del Tenant (revoca el acceso al instante)."""
    admin = (
        db.query(AdminUser)
        .filter(AdminUser.id == admin_id, AdminUser.empresa_id == empresa_id)
        .first()
    )
    if not admin:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cuenta de administrador no encontrada para esta empresa.",
        )

    username = admin.username
    db.delete(admin)
    db.commit()
    return MessageResponse(
        success=True,
        message=f"Cuenta de administrador '{username}' eliminada exitosamente.",
    )
