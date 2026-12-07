from pathlib import Path
from typing import Optional
from pydantic_settings import BaseSettings

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    APP_NAME: str = "On-Premise Biometric Attendance System"
    ENVIRONMENT: str = "production"
    DEBUG: bool = False
    DEBUG_DEFAULT_ENTRY_TIME: str = "09:00"
    DEBUG_DEFAULT_TOLERANCE_MINUTES: int = 10

    # Identidad Corporativa / Cliente configurable desde .env
    COMPANY_NAME: str = "Grupo Corporativo On-Premise"
    COMPANY_LOGO_URL: str = ""

    # Storage and Persistence
    DATA_DIR: Path = BASE_DIR / "data"
    STORAGE_DIR: Path = BASE_DIR / "storage"
    FACES_DIR: Path = BASE_DIR / "storage" / "faces"

    # PostgreSQL 16 Credentials & URLs
    POSTGRES_DB: str = "biometric_db"
    POSTGRES_USER: str = "biometric_admin"
    POSTGRES_PASSWORD: str = "BiometricAdmin2026!"
    POSTGRES_APP_USER: str = "biometric_app"
    POSTGRES_APP_PASSWORD: str = "BiometricApp2026!"

    DATABASE_URL: str = "postgresql://biometric_app:BiometricApp2026!@db:5432/biometric_db"
    DATABASE_ADMIN_URL: Optional[str] = None

    # PDF Export Security (AES-256 Owner Password)
    PDF_OWNER_PASSWORD: str = "AuditPdfOwnerSecret2026!"

    # Security & JWT
    JWT_SECRET_KEY: str = "kiosko-onpremise-super-secret-jwt-key-change-in-production-2026"
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 30  # 30 días para terminales y paneles administrativos on-premise
    ADMIN_MASTER_RECOVERY_PASSWORD: str = "MasterRecoverySecret2026!"

    # Default Admin Credentials (Tenant)
    DEFAULT_ADMIN_USER: str = "admin"
    DEFAULT_ADMIN_PASS: str = "Admin2026!"

    # SuperAdmin Credentials & Multi-Tenant Settings
    SUPERADMIN_USER: str = "superadmin"
    SUPERADMIN_PASS: str = "SuperAdmin2026!"
    APP_DOMAIN: str = "dominio.com"
    SUPERADMIN_SUBDOMAIN: str = "adminchecador"
    DEFAULT_TENANT_SUBDOMAIN: str = "principal"
    APP_TIMEZONE: str = "America/Mexico_City"

    # Biometric Recognition (SFace Cosine Threshold = 0.50)
    FACE_SIMILARITY_THRESHOLD: float = 0.50

    # Geocoding
    NOMINATIM_USER_AGENT: str = "onpremise_biometric_attendance_system_v1"

    # Hikvision MinMoe Integration
    MINMOE_HOST: str = "192.168.1.100"
    MINMOE_USER: str = "admin"
    MINMOE_PASS: str = ""

    @property
    def effective_admin_db_url(self) -> str:
        if self.DATABASE_ADMIN_URL:
            return self.DATABASE_ADMIN_URL
        if "postgresql" in self.DATABASE_URL and self.POSTGRES_USER and self.POSTGRES_PASSWORD:
            host_part = self.DATABASE_URL.split("@", 1)[-1] if "@" in self.DATABASE_URL else f"db:5432/{self.POSTGRES_DB}"
            return f"postgresql://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}@{host_part}"
        return self.DATABASE_URL

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()

# Ensure directories exist
settings.DATA_DIR.mkdir(parents=True, exist_ok=True)
settings.FACES_DIR.mkdir(parents=True, exist_ok=True)
