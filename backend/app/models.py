from datetime import datetime
from sqlalchemy import Column, Integer, String, Boolean, DateTime, Float, ForeignKey, JSON, Text
from sqlalchemy.orm import relationship
from app.database import Base


class AdminUser(Base):
    __tablename__ = "admin_users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(80), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class ConfiguracionTenant(Base):
    __tablename__ = "configuracion_tenant"

    id = Column(Integer, primary_key=True, index=True)
    company_name = Column(String(120), nullable=False, default="Grupo Corporativo On-Premise")
    logo_url = Column(String(500), nullable=True, default="")
    primary_color = Column(String(30), nullable=True, default="#2563eb")
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class Empleado(Base):
    __tablename__ = "empleados"

    id = Column(Integer, primary_key=True, index=True)
    employee_code = Column(String(50), unique=True, index=True, nullable=False)
    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)
    face_image_path = Column(String(300), nullable=False)
    face_embedding = Column(JSON, nullable=False)  # Vector de floats normalizado serializado
    is_active = Column(Boolean, default=True, index=True, nullable=False)
    dismissal_reason = Column(Text, nullable=True)
    dismissed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    # Sin cascade delete sobre asistencias: los registros de asistencia son inmutables por auditoría
    asistencias = relationship("Asistencia", back_populates="empleado")

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()


class Asistencia(Base):
    __tablename__ = "asistencias"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("empleados.id", ondelete="RESTRICT"), nullable=False, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)
    status = Column(String(20), default="IN", nullable=False)  # "IN", "OUT"
    source = Column(String(50), default="web_mobile", nullable=False)  # "web_mobile", "minmoe_terminal"
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_address = Column(String(300), nullable=False, default="Sede Principal On-Premise (Sin señal GPS)")
    similarity_score = Column(Float, nullable=True)

    empleado = relationship("Empleado", back_populates="asistencias")
