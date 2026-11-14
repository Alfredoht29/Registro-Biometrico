from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import ConfiguracionTenant, AdminUser
from app.schemas import ConfiguracionTenantResponse, ConfiguracionTenantUpdate
from app.auth import get_current_admin

router = APIRouter(prefix="/api/config", tags=["Whitelabel / Configuración"])

def get_or_create_tenant(db: Session) -> ConfiguracionTenant:
    tenant = db.query(ConfiguracionTenant).first()
    if not tenant:
        tenant = ConfiguracionTenant(
            company_name="Acme Corp On-Premise",
            logo_url="https://images.unsplash.com/photo-1599305445671-ac291c95aaa9?w=150&auto=format&fit=crop&q=80",
            primary_color="#2563eb"
        )
        db.add(tenant)
        db.commit()
        db.refresh(tenant)
    return tenant

@router.get("", response_model=ConfiguracionTenantResponse)
def get_tenant_config(db: Session = Depends(get_db)):
    """Retorna la configuración actual del Tenant / Whitelabel (Endpoint Público para Kiosko y Admin)."""
    return get_or_create_tenant(db)

@router.put("", response_model=ConfiguracionTenantResponse)
def update_tenant_config(
    config_in: ConfiguracionTenantUpdate,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin)
):
    """Actualiza los datos de personalización de la empresa (Whitelabel - Protegido con JWT)."""
    tenant = get_or_create_tenant(db)
    
    if config_in.company_name is not None:
        tenant.company_name = config_in.company_name.strip()
    if config_in.logo_url is not None:
        tenant.logo_url = config_in.logo_url.strip()
    if config_in.primary_color is not None:
        tenant.primary_color = config_in.primary_color.strip()
    
    tenant.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(tenant)
    return tenant
