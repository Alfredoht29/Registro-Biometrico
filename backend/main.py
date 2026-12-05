import json
import re
from datetime import datetime, time
from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session

from app.config import settings
from app.database import init_database_and_audit, SessionLocal
from app.models import ConfiguracionTenant, AdminUser, Empresa, Plan, Suscripcion, Horario
from app.auth import get_password_hash
from app.routes import auth as auth_routes
from app.routes import settings as settings_routes
from app.routes import employees as employees_routes
from app.routes import attendance as attendance_routes
from app.routes import reports as reports_routes
from app.routes import schedules as schedules_routes
from app.routes import superadmin as superadmin_routes

SEED_PLANS = [
    {"name": "Plan 10", "employee_limit": 10, "price_mxn": 800.0},
    {"name": "Plan 20", "employee_limit": 20, "price_mxn": 1400.0},
    {"name": "Plan 30", "employee_limit": 30, "price_mxn": 1980.0},
    {"name": "Plan 40", "employee_limit": 40, "price_mxn": 2520.0},
    {"name": "Plan 50", "employee_limit": 50, "price_mxn": 2980.0},
    {"name": "Empresarial", "employee_limit": None, "price_mxn": None},
]


def _parse_hhmm_time(raw_value: str, fallback: time = time(9, 0)) -> time:
    """Parsea una hora en formato estricto 24h HH:MM."""
    text_val = (raw_value or "").strip()
    match = re.match(r"^([01]\d|2[0-3]):([0-5]\d)$", text_val)
    if not match:
        return fallback
    return time(int(match.group(1)), int(match.group(2)))


def _seed_initial_records(db: Session) -> None:
    """
    Inicializa catálogo de planes comerciales, empresa por defecto (migración o primer arranque),
    suscripción activa, horario base y usuario administrador por defecto.
    """
    # 1. Seed automático de Planes
    for plan_data in SEED_PLANS:
        existing_plan = db.query(Plan).filter(Plan.name == plan_data["name"]).first()
        if not existing_plan:
            db.add(Plan(**plan_data))
        else:
            existing_plan.employee_limit = plan_data["employee_limit"]
            existing_plan.price_mxn = plan_data["price_mxn"]
    db.commit()

    # 2. Sincronizar configuración base y asegurar al menos una Empresa inicial
    env_company = (settings.COMPANY_NAME or "Grupo Corporativo On-Premise").strip()
    env_logo = (settings.COMPANY_LOGO_URL or "").strip()
    brand_state_file = settings.FACES_DIR / ".env_brand_state.json"

    prev_env_company = None
    prev_env_logo = None
    if brand_state_file.exists():
        try:
            saved = json.loads(brand_state_file.read_text(encoding="utf-8"))
            prev_env_company = saved.get("company_name")
            prev_env_logo = saved.get("logo_url")
        except Exception:
            pass

    initial_tenant = db.query(ConfiguracionTenant).first()
    if not initial_tenant:
        initial_tenant = ConfiguracionTenant(
            company_name=env_company,
            logo_url=env_logo,
            primary_color="#2563eb",
        )
        db.add(initial_tenant)
        db.commit()
    else:
        changed = False
        if initial_tenant.logo_url and "images.unsplash.com" in initial_tenant.logo_url:
            initial_tenant.logo_url = ""
            changed = True
        if initial_tenant.company_name == "Acme Corp On-Premise" or prev_env_company != env_company:
            initial_tenant.company_name = env_company
            changed = True
        if env_logo and prev_env_logo != env_logo:
            initial_tenant.logo_url = env_logo
            changed = True
        if changed:
            db.commit()

    try:
        brand_state_file.write_text(
            json.dumps({"company_name": env_company, "logo_url": env_logo}, ensure_ascii=False),
            encoding="utf-8",
        )
    except Exception:
        pass

    default_sub = re.sub(r"[^a-z0-9-]", "", (settings.DEFAULT_TENANT_SUBDOMAIN or "principal").lower()) or "principal"
    default_empresa = db.query(Empresa).order_by(Empresa.id.asc()).first()
    if not default_empresa:
        default_empresa = Empresa(
            name=initial_tenant.company_name or env_company,
            subdomain=default_sub,
            logo_url=initial_tenant.logo_url or env_logo,
            primary_color=initial_tenant.primary_color or "#2563eb",
            is_active=True,
            created_at=datetime.utcnow(),
        )
        db.add(default_empresa)
        db.commit()
        db.refresh(default_empresa)

    # Asegurar que la empresa inicial cuente con suscripción y horario por defecto
    default_sub_rec = db.query(Suscripcion).filter(Suscripcion.empresa_id == default_empresa.id).first()
    if not default_sub_rec:
        default_plan = db.query(Plan).filter(Plan.name == "Plan 50").first() or db.query(Plan).first()
        if default_plan:
            db.add(
                Suscripcion(
                    empresa_id=default_empresa.id,
                    plan_id=default_plan.id,
                    status="ACTIVE",
                    starts_at=datetime.utcnow(),
                )
            )
            db.commit()

    default_sched = (
        db.query(Horario)
        .filter(Horario.empresa_id == default_empresa.id, Horario.is_default == True)
        .first()
        or db.query(Horario).filter(Horario.empresa_id == default_empresa.id).first()
    )
    debug_entry_time = _parse_hhmm_time(settings.DEBUG_DEFAULT_ENTRY_TIME, fallback=time(9, 0))
    debug_tolerance = max(0, min(240, int(settings.DEBUG_DEFAULT_TOLERANCE_MINUTES or 0)))

    if not default_sched:
        db.add(
            Horario(
                empresa_id=default_empresa.id,
                name="Horario General",
                entry_time=debug_entry_time if settings.DEBUG else time(9, 0),
                tolerance_minutes=debug_tolerance if settings.DEBUG else 10,
                is_default=True,
            )
        )
        db.commit()
    elif settings.DEBUG:
        default_sched.entry_time = debug_entry_time
        default_sched.tolerance_minutes = debug_tolerance
        default_sched.is_default = True
        db.commit()

    # 3. Asegurar administrador inicial para el tenant por defecto (solo en modo DEBUG o si no existe ninguno)
    if settings.DEBUG and settings.DEFAULT_ADMIN_USER and settings.DEFAULT_ADMIN_PASS:
        initial_admin = (
            db.query(AdminUser)
            .filter(
                AdminUser.empresa_id == default_empresa.id,
                AdminUser.username == settings.DEFAULT_ADMIN_USER,
            )
            .first()
        )
        if not initial_admin:
            initial_admin = AdminUser(
                empresa_id=default_empresa.id,
                username=settings.DEFAULT_ADMIN_USER,
                password_hash=get_password_hash(settings.DEFAULT_ADMIN_PASS),
                must_change_password=False,
                token_version=1,
            )
            db.add(initial_admin)
            db.commit()


# Inicializar tablas, migración incremental, privilegios restringidos y trigger en PostgreSQL 16
init_database_and_audit(seed_callback=_seed_initial_records)

app = FastAPI(
    title=settings.APP_NAME,
    description="API REST Multi-Tenant para Control de Asistencia y Reconocimiento Facial (Kiosko + Admin + SuperAdmin)",
    version="4.0.0",
)

FIELD_LABELS = {
    "frame_frontal": "fotografía frontal",
    "frame_giro": "fotografía de giro (prueba de vida)",
    "expected_direction": "dirección de prueba de vida",
    "image_base64": "fotografía del rostro",
    "employee_code": "código de empleado",
    "first_name": "nombres",
    "last_name": "apellidos",
    "dismissal_reason": "motivo de la baja",
    "justificacion_retraso": "justificación de retraso",
    "username": "usuario",
    "password": "contraseña",
    "new_password": "nueva contraseña",
    "master_recovery_password": "contraseña maestra de recuperación",
    "company_name": "nombre de la empresa",
    "name": "nombre",
    "subdomain": "subdominio",
    "entry_time": "hora de entrada",
    "tolerance_minutes": "minutos de tolerancia",
    "logo_url": "URL del logotipo",
    "primary_color": "color primario",
    "year": "año del corte",
    "month": "mes del corte",
}


@app.exception_handler(RequestValidationError)
async def custom_validation_exception_handler(request: Request, exc: RequestValidationError):
    """Convierte errores de validación de Pydantic (422) en mensajes legibles en español."""
    errors = exc.errors()
    missing_fields = [
        err.get("loc", [""])[-1]
        for err in errors
        if err.get("type") == "missing"
    ]

    if "frame_frontal" in missing_fields or "frame_giro" in missing_fields:
        return JSONResponse(
            status_code=status.HTTP_400_BAD_REQUEST,
            content={
                "detail": (
                    "Faltan las capturas de prueba de vida para validar tu identidad. "
                    "Recarga la página e inicia el escaneo nuevamente."
                )
            },
        )

    messages = []
    for err in errors:
        raw_field = str(err.get("loc", ["campo"])[-1])
        label = FIELD_LABELS.get(raw_field, raw_field)
        err_type = err.get("type", "")
        ctx = err.get("ctx") or {}

        if err_type == "missing":
            messages.append(f"El campo '{label}' es obligatorio.")
        elif err_type == "string_too_short":
            min_len = ctx.get("min_length", 1)
            messages.append(f"El campo '{label}' es demasiado corto (mínimo {min_len} caracteres).")
        elif err_type == "string_too_long":
            max_len = ctx.get("max_length", "")
            messages.append(f"El campo '{label}' excede el límite permitido ({max_len} caracteres).")
        else:
            messages.append(f"El valor ingresado en '{label}' no tiene un formato válido.")

    detail_str = " ".join(dict.fromkeys(messages)) or "Los datos enviados no son válidos. Revisa el formulario e intenta de nuevo."
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={"detail": detail_str},
    )


IPV4_REGEX = re.compile(r"^\d{1,3}(?:\.\d{1,3}){3}$")
BYPASS_TENANT_PREFIXES = ("/api/health", "/storage", "/docs", "/openapi.json", "/redoc")


@app.middleware("http")
async def tenant_resolution_middleware(request: Request, call_next):
    """
    Middleware Multi-Tenant basado en la cabecera Host:
    - admin.* -> modo SUPERADMIN.
    - {subdominio}.* -> busca empresa activa e inyecta request.state.empresa_id (404 si no existe, 403 si inactiva).
    - localhost / IP directa (desarrollo local sin subdominio) -> resuelve empresa por defecto.
    """
    if request.method == "OPTIONS":
        return await call_next(request)

    path = request.url.path
    if any(path == p or path.startswith(p + "/") for p in BYPASS_TENANT_PREFIXES):
        return await call_next(request)

    raw_host = request.headers.get("host", "")
    host = raw_host.split(":", 1)[0].strip().lower()

    if host.startswith("admin."):
        request.state.tenant_mode = "SUPERADMIN"
        request.state.empresa_id = None
        return await call_next(request)

    db = SessionLocal()
    try:
        if "." in host and not IPV4_REGEX.match(host):
            subdomain = host.split(".", 1)[0]
            empresa = db.query(Empresa).filter(Empresa.subdomain == subdomain).first()
            if not empresa:
                return JSONResponse(
                    status_code=status.HTTP_404_NOT_FOUND,
                    content={"detail": f"No existe ninguna empresa registrada bajo el subdominio '{subdomain}'."},
                )
            if not empresa.is_active:
                return JSONResponse(
                    status_code=status.HTTP_403_FORBIDDEN,
                    content={"detail": f"El acceso para la empresa '{empresa.name}' se encuentra desactivado."},
                )
            request.state.tenant_mode = "TENANT"
            request.state.empresa_id = empresa.id
        else:
            default_sub = re.sub(r"[^a-z0-9-]", "", (settings.DEFAULT_TENANT_SUBDOMAIN or "principal").lower()) or "principal"
            empresa = (
                db.query(Empresa).filter(Empresa.subdomain == default_sub).first()
                or db.query(Empresa).order_by(Empresa.id.asc()).first()
            )
            if not empresa:
                return JSONResponse(
                    status_code=status.HTTP_404_NOT_FOUND,
                    content={"detail": "No hay empresas configuradas en el servidor."},
                )
            if not empresa.is_active:
                return JSONResponse(
                    status_code=status.HTTP_403_FORBIDDEN,
                    content={"detail": f"El acceso para la empresa '{empresa.name}' se encuentra desactivado."},
                )
            request.state.tenant_mode = "TENANT"
            request.state.empresa_id = empresa.id
    finally:
        db.close()

    return await call_next(request)


# Configuración de CORS (registrada después de @app.middleware para envolver también respuestas 404/403)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

# Servir archivos estáticos de rostros (/storage/faces/{empresa_id}/...)
app.mount("/storage", StaticFiles(directory=str(settings.STORAGE_DIR)), name="storage")

# Registrar Routers
app.include_router(auth_routes.router)
app.include_router(settings_routes.router)
app.include_router(schedules_routes.router)
app.include_router(employees_routes.router)
app.include_router(attendance_routes.router)
app.include_router(reports_routes.router)
app.include_router(superadmin_routes.router)


@app.get("/api/health", tags=["Salud"])
def health_check():
    return {
        "status": "healthy",
        "system": settings.APP_NAME,
        "environment": settings.ENVIRONMENT,
        "database": "postgresql",
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
