from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, ConfigDict, Field

# --- Auth Schemas ---

class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=80, description="Nombre de usuario administrador")
    password: str = Field(..., min_length=1, description="Contraseña de acceso")

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    username: str

class RecoverPasswordRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=80)
    master_recovery_password: str = Field(..., min_length=1, description="Contraseña maestra de recuperación (.env)")
    new_password: str = Field(..., min_length=6, description="Nueva contraseña administrativa")

class MessageResponse(BaseModel):
    message: str
    success: bool = True


# --- Tenant / Whitelabel Schemas ---

class ConfiguracionTenantBase(BaseModel):
    company_name: str = Field(..., max_length=120, description="Nombre de la empresa")
    logo_url: Optional[str] = Field(default="", max_length=500, description="URL directa a logo corporativo")
    primary_color: Optional[str] = Field(default="#2563eb", max_length=30, description="Color primario hexadecimal")

class ConfiguracionTenantUpdate(BaseModel):
    company_name: Optional[str] = Field(None, max_length=120)
    logo_url: Optional[str] = Field(None, max_length=500)
    primary_color: Optional[str] = Field(None, max_length=30)

class ConfiguracionTenantResponse(ConfiguracionTenantBase):
    id: int
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Empleado Schemas ---

class EmpleadoBase(BaseModel):
    employee_code: str = Field(..., max_length=50, description="Código único de nómina o empleado")
    first_name: str = Field(..., max_length=100)
    last_name: str = Field(..., max_length=100)

class EmpleadoCreate(EmpleadoBase):
    image_base64: str = Field(..., description="Imagen del rostro en formato Base64 o DataURL")

class EmpleadoDismissRequest(BaseModel):
    dismissal_reason: str = Field(..., min_length=2, max_length=500, description="Motivo de la baja laboral")

class EmpleadoResponse(EmpleadoBase):
    id: int
    face_image_path: str
    is_active: bool
    dismissal_reason: Optional[str] = None
    dismissed_at: Optional[datetime] = None
    created_at: datetime
    full_name: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


# --- Asistencia / Check-in Schemas ---

class CheckInRequest(BaseModel):
    frame_frontal: str = Field(..., description="Imagen capturada de frente (Base64 JPEG)")
    frame_giro: str = Field(..., description="Imagen capturada realizando el giro de prueba de vida (Base64 JPEG)")
    expected_direction: str = Field(..., description="Dirección solicitada para la prueba de vida: 'izquierda' o 'derecha'")
    latitude: Optional[float] = Field(default=None, description="Latitud capturada por el navegador")
    longitude: Optional[float] = Field(default=None, description="Longitud capturada por el navegador")
    status: Optional[str] = Field(default="IN", description="Tipo de marcaje: IN o OUT")
    source: Optional[str] = Field(default="web_mobile", description="Origen de marcaje")

class CheckInResponse(BaseModel):
    success: bool
    message: str
    attendance_id: Optional[int] = None
    employee_id: Optional[int] = None
    employee_name: Optional[str] = None
    employee_code: Optional[str] = None
    timestamp: datetime
    status: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_address: str
    similarity_score: Optional[float] = None
    face_image_url: Optional[str] = None

class AsistenciaResponse(BaseModel):
    id: int
    employee_id: int
    employee_name: Optional[str] = None
    employee_code: Optional[str] = None
    timestamp: datetime
    status: str
    source: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_address: str
    similarity_score: Optional[float] = None

    model_config = ConfigDict(from_attributes=True)
