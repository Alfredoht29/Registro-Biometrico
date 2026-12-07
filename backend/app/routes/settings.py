from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Empresa, Empleado, Suscripcion, AdminUser
from app.schemas import ConfiguracionTenantResponse, ConfiguracionTenantUpdate
from app.auth import get_current_admin, get_tenant_empresa_id

router = APIRouter(prefix="/api/config", tags=["Whitelabel / Configuración"])


def _build_tenant_config_response(db: Session, empresa: Empresa) -> ConfiguracionTenantResponse:
    active_count = (
        db.query(Empleado)
        .filter(Empleado.empresa_id == empresa.id, Empleado.is_active == True)
        .count()
    )
    sub = db.query(Suscripcion).filter(Suscripcion.empresa_id == empresa.id).first()
    eff_limit = sub.effective_employee_limit if sub else None
    plan_name = sub.plan.name if (sub and sub.plan) else None
    sub_status = sub.status if sub else "ACTIVE"

    return ConfiguracionTenantResponse(
        id=empresa.id,
        name=empresa.name,
        company_name=empresa.name,
        subdomain=empresa.subdomain,
        logo_url=empresa.logo_url or "",
        primary_color=empresa.primary_color or "#2563eb",
        updated_at=empresa.created_at or datetime.utcnow(),
        active_employees_count=active_count,
        employee_limit=eff_limit,
        plan_name=plan_name,
        subscription_status=sub_status,
    )


@router.get("", response_model=ConfiguracionTenantResponse)
def get_tenant_config(request: Request, db: Session = Depends(get_db)):
    """Retorna la configuración actual de la Empresa según su subdominio (Público para Kiosko y Admin)."""
    if getattr(request.state, "tenant_mode", None) == "SUPERADMIN":
        return ConfiguracionTenantResponse(
            id=0,
            name="SuperAdmin • Consola Global",
            company_name="SuperAdmin • Consola Global",
            subdomain="adminchecador",
            logo_url="",
            primary_color="#2563eb",
            updated_at=datetime.utcnow(),
            active_employees_count=0,
            employee_limit=None,
            plan_name="SuperAdmin",
            subscription_status="ACTIVE",
        )

    empresa_id = get_tenant_empresa_id(request)
    empresa = db.query(Empresa).filter(Empresa.id == empresa_id).first()
    if not empresa:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Empresa no encontrada.",
        )
    return _build_tenant_config_response(db, empresa)


@router.put("", response_model=ConfiguracionTenantResponse)
def update_tenant_config(
    config_in: ConfiguracionTenantUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """Actualiza los datos de personalización de la empresa activa (Protegido con JWT)."""
    empresa_id = get_tenant_empresa_id(request)
    empresa = db.query(Empresa).filter(Empresa.id == empresa_id).first()
    if not empresa:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Empresa no encontrada.",
        )

    new_name = config_in.name if config_in.name is not None else config_in.company_name
    if new_name is not None and new_name.strip():
        empresa.name = new_name.strip()
    if config_in.logo_url is not None:
        empresa.logo_url = config_in.logo_url.strip()
    if config_in.primary_color is not None and config_in.primary_color.strip():
        empresa.primary_color = config_in.primary_color.strip()

    db.commit()
    db.refresh(empresa)
    return _build_tenant_config_response(db, empresa)
