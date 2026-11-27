from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.config import settings
from app.database import engine, Base, SessionLocal
from app.models import ConfiguracionTenant, AdminUser
from app.auth import get_password_hash
from app.routes import auth as auth_routes
from app.routes import settings as settings_routes
from app.routes import employees as employees_routes
from app.routes import attendance as attendance_routes

# Inicializar tablas de base de datos y migrar columnas pendientes
Base.metadata.create_all(bind=engine)

# Auto-migración para SQLite: asegurar columnas de geolocalización en asistencias
try:
    with engine.connect() as conn:
        cols = [c[1] for c in conn.exec_driver_sql("PRAGMA table_info(asistencias)").fetchall()]
        if "latitude" not in cols:
            conn.exec_driver_sql("ALTER TABLE asistencias ADD COLUMN latitude FLOAT")
        if "longitude" not in cols:
            conn.exec_driver_sql("ALTER TABLE asistencias ADD COLUMN longitude FLOAT")
        conn.commit()
except Exception as _e:
    pass

# Crear registros iniciales si no existen (Tenant Whitelabel y Administrador Inicial)
with SessionLocal() as db:
    initial_tenant = db.query(ConfiguracionTenant).first()
    if not initial_tenant:
        initial_tenant = ConfiguracionTenant(
            company_name="Acme Corp On-Premise",
            logo_url="",
            primary_color="#2563eb"
        )
        db.add(initial_tenant)
        db.commit()
    elif initial_tenant.logo_url and "images.unsplash.com" in initial_tenant.logo_url:
        # Limpiar placeholder externo antiguo para usar DefaultLogo SVG
        initial_tenant.logo_url = ""
        db.commit()

    initial_admin = db.query(AdminUser).filter(AdminUser.username == settings.DEFAULT_ADMIN_USER).first()
    if not initial_admin:
        initial_admin = AdminUser(
            username=settings.DEFAULT_ADMIN_USER,
            password_hash=get_password_hash(settings.DEFAULT_ADMIN_PASS)
        )
        db.add(initial_admin)
        db.commit()

app = FastAPI(
    title=settings.APP_NAME,
    description="API REST On-Premise para Control de Asistencia y Reconocimiento Facial (Kiosko + Panel Admin)",
    version="2.0.0"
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
    "username": "usuario",
    "password": "contraseña",
    "new_password": "nueva contraseña",
    "master_recovery_password": "contraseña maestra de recuperación",
    "company_name": "nombre de la empresa",
    "logo_url": "URL del logotipo",
    "primary_color": "color primario",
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

# Configuración de CORS para acceso local y móvil en red LAN
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Servir archivos estáticos de rostros (/storage/faces/...)
app.mount("/storage", StaticFiles(directory=str(settings.STORAGE_DIR)), name="storage")

# Registrar Routers
app.include_router(auth_routes.router)
app.include_router(settings_routes.router)
app.include_router(employees_routes.router)
app.include_router(attendance_routes.router)

@app.get("/api/health", tags=["Salud"])
def health_check():
    return {
        "status": "healthy",
        "system": settings.APP_NAME,
        "environment": settings.ENVIRONMENT
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
