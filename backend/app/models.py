from datetime import datetime
from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    JSON,
    Text,
    Time,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from app.database import Base


class AdminUser(Base):
    __tablename__ = "admin_users"
    __table_args__ = (
        UniqueConstraint("empresa_id", "username", name="uq_admin_users_empresa_username"),
    )

    id = Column(Integer, primary_key=True, index=True)
    empresa_id = Column(Integer, ForeignKey("empresas.id", ondelete="CASCADE"), index=True, nullable=False)
    username = Column(String(80), index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    must_change_password = Column(Boolean, default=True, nullable=False)
    token_version = Column(Integer, default=1, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    empresa = relationship("Empresa", back_populates="admins")


class ConfiguracionTenant(Base):
    __tablename__ = "configuracion_tenant"

    id = Column(Integer, primary_key=True, index=True)
    company_name = Column(String(120), nullable=False, default="Grupo Corporativo On-Premise")
    logo_url = Column(String(500), nullable=True, default="")
    primary_color = Column(String(30), nullable=True, default="#2563eb")
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class Empresa(Base):
    __tablename__ = "empresas"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False)
    subdomain = Column(String(80), unique=True, index=True, nullable=False)
    logo_url = Column(String(500), nullable=True)
    primary_color = Column(String(30), nullable=True, default="#2563eb")
    is_active = Column(Boolean, default=True, index=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    suscripcion = relationship("Suscripcion", back_populates="empresa", uselist=False, cascade="all, delete-orphan")
    admins = relationship("AdminUser", back_populates="empresa", cascade="all, delete-orphan")
    horarios = relationship("Horario", back_populates="empresa", cascade="all, delete-orphan")
    empleados = relationship("Empleado", back_populates="empresa")
    asistencias = relationship("Asistencia", back_populates="empresa")


class Plan(Base):
    __tablename__ = "planes"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(80), unique=True, nullable=False)
    employee_limit = Column(Integer, nullable=True)  # NULL = por cotización (Empresarial)
    price_mxn = Column(Float, nullable=True)         # NULL = por cotización (Empresarial)

    suscripciones = relationship("Suscripcion", back_populates="plan")


class Suscripcion(Base):
    __tablename__ = "suscripciones"

    id = Column(Integer, primary_key=True, index=True)
    empresa_id = Column(Integer, ForeignKey("empresas.id", ondelete="CASCADE"), unique=True, index=True, nullable=False)
    plan_id = Column(Integer, ForeignKey("planes.id", ondelete="RESTRICT"), nullable=False)
    custom_employee_limit = Column(Integer, nullable=True)
    custom_price_mxn = Column(Float, nullable=True)
    status = Column(String(20), default="ACTIVE", nullable=False)  # "ACTIVE" | "SUSPENDED"
    starts_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    ends_at = Column(DateTime, nullable=True)

    empresa = relationship("Empresa", back_populates="suscripcion")
    plan = relationship("Plan", back_populates="suscripciones")

    @property
    def effective_employee_limit(self):
        if self.custom_employee_limit is not None:
            return self.custom_employee_limit
        return self.plan.employee_limit if self.plan else None

    @property
    def effective_price_mxn(self):
        if self.custom_price_mxn is not None:
            return self.custom_price_mxn
        return self.plan.price_mxn if self.plan else None


class Horario(Base):
    __tablename__ = "horarios"

    id = Column(Integer, primary_key=True, index=True)
    empresa_id = Column(Integer, ForeignKey("empresas.id", ondelete="CASCADE"), index=True, nullable=False)
    name = Column(String(100), nullable=False)
    entry_time = Column(Time, nullable=False)
    tolerance_minutes = Column(Integer, default=10, nullable=False)
    is_default = Column(Boolean, default=False, nullable=False)

    empresa = relationship("Empresa", back_populates="horarios")
    empleados = relationship("Empleado", back_populates="horario")


class Empleado(Base):
    __tablename__ = "empleados"
    __table_args__ = (
        UniqueConstraint("empresa_id", "employee_code", name="uq_empleados_empresa_code"),
    )

    id = Column(Integer, primary_key=True, index=True)
    empresa_id = Column(Integer, ForeignKey("empresas.id", ondelete="RESTRICT"), index=True, nullable=False)
    horario_id = Column(Integer, ForeignKey("horarios.id", ondelete="SET NULL"), index=True, nullable=True)
    employee_code = Column(String(50), index=True, nullable=False)
    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)
    face_image_path = Column(String(300), nullable=False)
    face_embedding = Column(JSON, nullable=False)  # Vector de floats normalizado serializado
    is_active = Column(Boolean, default=True, index=True, nullable=False)
    dismissal_reason = Column(Text, nullable=True)
    dismissed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    empresa = relationship("Empresa", back_populates="empleados")
    horario = relationship("Horario", back_populates="empleados")
    # Sin cascade delete sobre asistencias: los registros de asistencia son inmutables por auditoría
    asistencias = relationship("Asistencia", back_populates="empleado")

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()


class Asistencia(Base):
    __tablename__ = "asistencias"

    id = Column(Integer, primary_key=True, index=True)
    empresa_id = Column(Integer, ForeignKey("empresas.id", ondelete="RESTRICT"), index=True, nullable=False)
    employee_id = Column(Integer, ForeignKey("empleados.id", ondelete="RESTRICT"), nullable=False, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)
    status = Column(String(20), default="IN", nullable=False)  # "IN", "OUT"
    source = Column(String(50), default="web_mobile", nullable=False)  # "web_mobile", "minmoe_terminal"
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_address = Column(String(300), nullable=False, default="Sede Principal On-Premise (Sin señal GPS)")
    is_late = Column(Boolean, default=False, nullable=False)
    justificacion_retraso = Column(Text, nullable=True)

    empresa = relationship("Empresa", back_populates="asistencias")
    empleado = relationship("Empleado", back_populates="asistencias")

    @property
    def maps_url(self):
        if self.latitude is not None and self.longitude is not None:
            return f"https://www.google.com/maps?q={self.latitude},{self.longitude}"
        return None
