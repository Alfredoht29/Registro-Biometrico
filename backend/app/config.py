import os
from pathlib import Path
from pydantic_settings import BaseSettings

BASE_DIR = Path(__file__).resolve().parent.parent

class Settings(BaseSettings):
    APP_NAME: str = "On-Premise Biometric Attendance System"
    ENVIRONMENT: str = "production"
    DEBUG: bool = False
    
    # Storage and Persistence
    DATA_DIR: Path = BASE_DIR / "data"
    STORAGE_DIR: Path = BASE_DIR / "storage"
    FACES_DIR: Path = BASE_DIR / "storage" / "faces"
    
    DATABASE_URL: str = f"sqlite:///{BASE_DIR}/data/app.db"
    
    # Security & JWT
    JWT_SECRET_KEY: str = "kiosko-onpremise-super-secret-jwt-key-change-in-production-2026"
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 30  # 30 días para terminales y paneles administrativos on-premise
    ADMIN_MASTER_RECOVERY_PASSWORD: str = "MasterRecoverySecret2026!"
    
    # Default Admin Credentials
    DEFAULT_ADMIN_USER: str = "admin"
    DEFAULT_ADMIN_PASS: str = "Admin2026!"

    # Biometric Recognition (SFace Cosine Threshold = 0.50)
    FACE_SIMILARITY_THRESHOLD: float = 0.50
    
    # Geocoding
    NOMINATIM_USER_AGENT: str = "onpremise_biometric_attendance_system_v1"
    
    # Hikvision MinMoe Integration
    MINMOE_HOST: str = "192.168.1.100"
    MINMOE_USER: str = "admin"
    MINMOE_PASS: str = ""

    class Config:
        env_file = ".env"
        extra = "ignore"

settings = Settings()

# Ensure directories exist
settings.DATA_DIR.mkdir(parents=True, exist_ok=True)
settings.FACES_DIR.mkdir(parents=True, exist_ok=True)
