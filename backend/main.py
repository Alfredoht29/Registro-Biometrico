from fastapi import FastAPI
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

# Inicializar tablas de base de datos
Base.metadata.create_all(bind=engine)

# Crear registros iniciales si no existen (Tenant Whitelabel y Administrador Inicial)
with SessionLocal() as db:
    initial_tenant = db.query(ConfiguracionTenant).first()
    if not initial_tenant:
        initial_tenant = ConfiguracionTenant(
            company_name="Acme Corp On-Premise",
            logo_url="https://images.unsplash.com/photo-1599305445671-ac291c95aaa9?w=150&auto=format&fit=crop&q=80",
            primary_color="#2563eb"
        )
        db.add(initial_tenant)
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
