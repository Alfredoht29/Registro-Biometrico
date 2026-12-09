import math
from datetime import datetime, time, timezone
from typing import Optional, List
from pydantic import BaseModel, ConfigDict, Field, field_serializer, model_validator



class UTCResponseModel(BaseModel):
    @field_serializer("*", when_used="json", check_fields=False)
    def serialize_utc(self, value):
        if isinstance(value, datetime):
            if value.tzinfo is None:
                value = value.replace(tzinfo=timezone.utc)
            return value.astimezone(timezone.utc).isoformat()
        return value


# --- Auth Schemas ---

class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=80, description="Nombre de usuario administrador")
    password: str = Field(..., min_length=1, description="Contraseña de acceso")


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    username: str
    role: Optional[str] = "ADMIN"
    require_password_change: bool = False


class ChangePasswordRequest(BaseModel):
    new_password: str = Field(..., min_length=6, max_length=128, description="Nueva contraseña administrativa")


class RecoverPasswordRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=80)
    master_recovery_password: str = Field(..., min_length=1, description="Contraseña maestra de recuperación (.env)")
    new_password: str = Field(..., min_length=6, description="Nueva contraseña administrativa")


class MessageResponse(BaseModel):
    message: str
    success: bool = True


# --- Tenant / Whitelabel Schemas ---

class ConfiguracionTenantBase(BaseModel):
    name: Optional[str] = Field(default=None, max_length=150, description="Nombre de la empresa")
    company_name: str = Field(..., max_length=150, description="Nombre de la empresa")
    logo_url: Optional[str] = Field(default="", max_length=500, description="URL directa a logo corporativo")
    primary_color: Optional[str] = Field(default="#2563eb", max_length=30, description="Color primario hexadecimal")


class ConfiguracionTenantUpdate(BaseModel):
    name: Optional[str] = Field(None, max_length=150)
    company_name: Optional[str] = Field(None, max_length=150)
    logo_url: Optional[str] = Field(None, max_length=500)
    primary_color: Optional[str] = Field(None, max_length=30)


class ConfiguracionTenantResponse(ConfiguracionTenantBase, UTCResponseModel):
    id: int
    subdomain: Optional[str] = None
    updated_at: datetime
    active_employees_count: int = 0
    employee_limit: Optional[int] = None
    plan_name: Optional[str] = None
    subscription_status: Optional[str] = "ACTIVE"

    model_config = ConfigDict(from_attributes=True)


# --- Horarios Schemas ---

class HorarioBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, description="Nombre del horario")
    entry_time: time = Field(..., description="Hora de entrada (HH:MM o HH:MM:SS)")
    tolerance_minutes: int = Field(default=10, ge=0, le=240, description="Minutos de tolerancia")
    is_default: bool = Field(default=False, description="Si es el horario por defecto de la empresa")


class HorarioCreate(HorarioBase):
    pass


class HorarioUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    entry_time: Optional[time] = None
    tolerance_minutes: Optional[int] = Field(None, ge=0, le=240)
    is_default: Optional[bool] = None


class HorarioResponse(HorarioBase):
    id: int
    empresa_id: int

    model_config = ConfigDict(from_attributes=True)


# --- Empleado Schemas ---

class EmpleadoBase(BaseModel):
    employee_code: str = Field(..., max_length=50, description="Código único de nómina o empleado")
    first_name: str = Field(..., max_length=100)
    last_name: str = Field(..., max_length=100)


class EmpleadoCreate(EmpleadoBase):
    image_base64: str = Field(..., description="Imagen del rostro en formato Base64 o DataURL")
    horario_id: Optional[int] = Field(default=None, description="ID del horario asignado")


class EmpleadoUpdate(BaseModel):
    employee_code: Optional[str] = Field(None, min_length=1, max_length=50)
    first_name: Optional[str] = Field(None, min_length=1, max_length=100)
    last_name: Optional[str] = Field(None, min_length=1, max_length=100)
    horario_id: Optional[int] = Field(default=None, description="ID del horario asignado (null = usar por defecto)")


class EmpleadoDismissRequest(BaseModel):
    dismissal_reason: str = Field(..., min_length=2, max_length=500, description="Motivo de la baja laboral")


class EmpleadoResponse(EmpleadoBase, UTCResponseModel):
    id: int
    empresa_id: int
    horario_id: Optional[int] = None
    horario_name: Optional[str] = None
    horario_entry_time: Optional[time] = None
    face_image_path: str
    is_active: bool
    dismissal_reason: Optional[str] = None
    dismissed_at: Optional[datetime] = None
    created_at: datetime
    full_name: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class LicenseStatusResponse(BaseModel):
    empresa_id: int
    active_count: int
    dismissed_count: int
    employee_limit: Optional[int] = None
    plan_name: Optional[str] = None
    status: str = "ACTIVE"
    can_add: bool = True


# --- Asistencia / Check-in Schemas (SIN similarity_score) ---

GPS_REQUIRED_ERROR_MSG = (
    "Ubicación GPS obligatoria: activa los permisos de ubicación en tu dispositivo "
    "para registrar tu asistencia."
)
MINMOE_TERMINAL_SOURCE = "minmoe_terminal"


def is_valid_gps_coordinates(latitude: Optional[float], longitude: Optional[float]) -> bool:
    """Valida que latitud y longitud sean numéricas, finitas, en rango real y distintas de (0.0, 0.0)."""
    if latitude is None or longitude is None:
        return False
    if isinstance(latitude, bool) or isinstance(longitude, bool):
        return False
    if not isinstance(latitude, (int, float)) or not isinstance(longitude, (int, float)):
        return False
    if not (math.isfinite(latitude) and math.isfinite(longitude)):
        return False
    if not (-90.0 <= float(latitude) <= 90.0 and -180.0 <= float(longitude) <= 180.0):
        return False
    if float(latitude) == 0.0 and float(longitude) == 0.0:
        return False
    return True


class CheckInRequest(BaseModel):
    frame_frontal: str = Field(..., description="Imagen capturada de frente (Base64 JPEG)")
    frame_giro: str = Field(..., description="Imagen capturada realizando el giro de prueba de vida (Base64 JPEG)")
    expected_direction: str = Field(..., description="Dirección solicitada para la prueba de vida: 'izquierda' o 'derecha'")
    latitude: Optional[float] = Field(default=None, description="Latitud capturada por el navegador")
    longitude: Optional[float] = Field(default=None, description="Longitud capturada por el navegador")
    status: Optional[str] = Field(default="IN", description="Tipo de marcaje: IN o OUT")
    source: Optional[str] = Field(default="web_mobile", description="Origen de marcaje")

    @model_validator(mode="after")
    def validate_gps_by_source(self) -> "CheckInRequest":
        effective_source = (self.source or "web_mobile").strip() or "web_mobile"
        self.source = effective_source

        if effective_source == MINMOE_TERMINAL_SOURCE:
            # Única excepción: terminal física Hikvision MinMoe sin coordenadas GPS
            self.latitude = None
            self.longitude = None
            return self

        if not is_valid_gps_coordinates(self.latitude, self.longitude):
            raise ValueError(GPS_REQUIRED_ERROR_MSG)

        return self


class CheckInResponse(UTCResponseModel):
    success: bool
    message: str
    attendance_id: Optional[int] = None
    employee_id: Optional[int] = None
    employee_name: Optional[str] = None
    employee_code: Optional[str] = None
    timestamp: datetime
    status: str
    is_late: bool = False
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    maps_url: Optional[str] = None
    location_address: str
    face_image_url: Optional[str] = None


class JustificacionRetrasoRequest(BaseModel):
    justificacion_retraso: str = Field(..., min_length=3, max_length=1000, description="Justificación del retardo")


class AsistenciaResponse(UTCResponseModel):
    id: int
    empresa_id: int
    employee_id: int
    employee_name: Optional[str] = None
    employee_code: Optional[str] = None
    timestamp: datetime
    status: str
    source: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    maps_url: Optional[str] = None
    location_address: str
    is_late: bool = False
    justificacion_retraso: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


# --- SuperAdmin Schemas (Planes, Empresas y Suscripciones) ---

class PlanResponse(BaseModel):
    id: int
    name: str
    employee_limit: Optional[int] = None
    price_mxn: Optional[float] = None

    model_config = ConfigDict(from_attributes=True)


class SuscripcionSummary(UTCResponseModel):
    id: int
    plan_id: int
    plan_name: str
    plan_employee_limit: Optional[int] = None
    plan_price_mxn: Optional[float] = None
    custom_employee_limit: Optional[int] = None
    custom_price_mxn: Optional[float] = None
    effective_employee_limit: Optional[int] = None
    effective_price_mxn: Optional[float] = None
    status: str
    starts_at: datetime
    ends_at: Optional[datetime] = None


class EmpresaCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=150, description="Nombre de la empresa")
    subdomain: str = Field(..., min_length=2, max_length=63, description="Subdominio único (ej. acme)")
    logo_url: Optional[str] = Field(default="", max_length=500)
    primary_color: Optional[str] = Field(default="#2563eb", max_length=30)
    is_active: bool = Field(default=True)
    plan_id: int = Field(..., description="ID del plan inicial")
    custom_employee_limit: Optional[int] = Field(default=None, ge=1)
    custom_price_mxn: Optional[float] = Field(default=None, ge=0)
    ends_at: Optional[datetime] = None


class EmpresaUpdateRequest(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=150)
    subdomain: Optional[str] = Field(None, min_length=2, max_length=63)
    logo_url: Optional[str] = Field(None, max_length=500)
    primary_color: Optional[str] = Field(None, max_length=30)
    is_active: Optional[bool] = None


class SuscripcionUpdateRequest(BaseModel):
    plan_id: int = Field(..., description="ID del plan asignado")
    custom_employee_limit: Optional[int] = Field(default=None, ge=1)
    custom_price_mxn: Optional[float] = Field(default=None, ge=0)
    status: str = Field(default="ACTIVE", pattern="^(ACTIVE|SUSPENDED)$")
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None


class EmpresaSuperAdminResponse(UTCResponseModel):
    id: int
    name: str
    subdomain: str
    logo_url: Optional[str] = None
    primary_color: Optional[str] = "#2563eb"
    is_active: bool
    created_at: datetime
    active_employees_count: int = 0
    dismissed_employees_count: int = 0
    subscription: Optional[SuscripcionSummary] = None


class TenantAdminCreateRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=80, description="Nombre de usuario único dentro de la empresa")


class TenantAdminResponse(UTCResponseModel):
    id: int
    empresa_id: int
    username: str
    must_change_password: bool
    token_version: int
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class TenantAdminWithTempPasswordResponse(TenantAdminResponse):
    temporary_password: str
