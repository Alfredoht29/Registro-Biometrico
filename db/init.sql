-- =============================================================================
-- Inicialización de Base de Datos PostgreSQL 16 - Sistema Biométrico Multi-Tenant
-- Blindaje de Auditoría e Inmutabilidad sobre Registros de Asistencia
-- =============================================================================

-- 1. Creación de Tablas del Esquema Principal
CREATE TABLE IF NOT EXISTS admin_users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(80) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc')
);
CREATE INDEX IF NOT EXISTS ix_admin_users_id ON admin_users (id);
CREATE INDEX IF NOT EXISTS ix_admin_users_username ON admin_users (username);

CREATE TABLE IF NOT EXISTS configuracion_tenant (
    id SERIAL PRIMARY KEY,
    company_name VARCHAR(120) NOT NULL DEFAULT 'Grupo Corporativo On-Premise',
    logo_url VARCHAR(500) DEFAULT '',
    primary_color VARCHAR(30) DEFAULT '#2563eb',
    updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc')
);
CREATE INDEX IF NOT EXISTS ix_configuracion_tenant_id ON configuracion_tenant (id);

CREATE TABLE IF NOT EXISTS empresas (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    subdomain VARCHAR(80) UNIQUE NOT NULL,
    logo_url VARCHAR(500),
    primary_color VARCHAR(30) DEFAULT '#2563eb',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (NOW() AT TIME ZONE 'utc')
);
CREATE INDEX IF NOT EXISTS ix_empresas_id ON empresas (id);
CREATE INDEX IF NOT EXISTS ix_empresas_subdomain ON empresas (subdomain);
CREATE INDEX IF NOT EXISTS ix_empresas_is_active ON empresas (is_active);

CREATE TABLE IF NOT EXISTS planes (
    id SERIAL PRIMARY KEY,
    name VARCHAR(80) UNIQUE NOT NULL,
    employee_limit INTEGER,
    price_mxn DOUBLE PRECISION
);
CREATE INDEX IF NOT EXISTS ix_planes_id ON planes (id);

CREATE TABLE IF NOT EXISTS suscripciones (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER UNIQUE NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    plan_id INTEGER NOT NULL REFERENCES planes(id) ON DELETE RESTRICT,
    custom_employee_limit INTEGER,
    custom_price_mxn DOUBLE PRECISION,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    starts_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (NOW() AT TIME ZONE 'utc'),
    ends_at TIMESTAMP WITHOUT TIME ZONE
);
CREATE INDEX IF NOT EXISTS ix_suscripciones_id ON suscripciones (id);
CREATE INDEX IF NOT EXISTS ix_suscripciones_empresa_id ON suscripciones (empresa_id);

CREATE TABLE IF NOT EXISTS horarios (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    entry_time TIME WITHOUT TIME ZONE NOT NULL,
    tolerance_minutes INTEGER NOT NULL DEFAULT 10,
    is_default BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS ix_horarios_id ON horarios (id);
CREATE INDEX IF NOT EXISTS ix_horarios_empresa_id ON horarios (empresa_id);

CREATE TABLE IF NOT EXISTS empleados (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
    horario_id INTEGER REFERENCES horarios(id) ON DELETE SET NULL,
    employee_code VARCHAR(50) NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    face_image_path VARCHAR(300) NOT NULL,
    face_embedding JSON NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    dismissal_reason TEXT,
    dismissed_at TIMESTAMP WITHOUT TIME ZONE,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (NOW() AT TIME ZONE 'utc'),
    CONSTRAINT uq_empleados_empresa_code UNIQUE (empresa_id, employee_code)
);
CREATE INDEX IF NOT EXISTS ix_empleados_id ON empleados (id);
CREATE INDEX IF NOT EXISTS ix_empleados_empresa_id ON empleados (empresa_id);
CREATE INDEX IF NOT EXISTS ix_empleados_horario_id ON empleados (horario_id);
CREATE INDEX IF NOT EXISTS ix_empleados_employee_code ON empleados (employee_code);
CREATE INDEX IF NOT EXISTS ix_empleados_is_active ON empleados (is_active);

CREATE TABLE IF NOT EXISTS asistencias (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
    employee_id INTEGER NOT NULL REFERENCES empleados(id) ON DELETE RESTRICT,
    timestamp TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (NOW() AT TIME ZONE 'utc'),
    status VARCHAR(20) NOT NULL DEFAULT 'IN',
    source VARCHAR(50) NOT NULL DEFAULT 'web_mobile',
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    location_address VARCHAR(300) NOT NULL DEFAULT 'Sede Principal On-Premise (Sin señal GPS)',
    is_late BOOLEAN NOT NULL DEFAULT FALSE,
    justificacion_retraso TEXT
);
CREATE INDEX IF NOT EXISTS ix_asistencias_id ON asistencias (id);
CREATE INDEX IF NOT EXISTS ix_asistencias_empresa_id ON asistencias (empresa_id);
CREATE INDEX IF NOT EXISTS ix_asistencias_employee_id ON asistencias (employee_id);
CREATE INDEX IF NOT EXISTS ix_asistencias_timestamp ON asistencias (timestamp);

-- 2. Capa 2: Trigger de Inmutabilidad Estricta para Auditoría
-- Permite únicamente llenar justificacion_retraso una sola vez cuando está en NULL
CREATE OR REPLACE FUNCTION prevent_asistencias_mutation()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF OLD.justificacion_retraso IS NULL
           AND NEW.justificacion_retraso IS NOT NULL
           AND NEW.id IS NOT DISTINCT FROM OLD.id
           AND NEW.empresa_id IS NOT DISTINCT FROM OLD.empresa_id
           AND NEW.employee_id IS NOT DISTINCT FROM OLD.employee_id
           AND NEW.timestamp IS NOT DISTINCT FROM OLD.timestamp
           AND NEW.status IS NOT DISTINCT FROM OLD.status
           AND NEW.source IS NOT DISTINCT FROM OLD.source
           AND NEW.latitude IS NOT DISTINCT FROM OLD.latitude
           AND NEW.longitude IS NOT DISTINCT FROM OLD.longitude
           AND NEW.location_address IS NOT DISTINCT FROM OLD.location_address
           AND NEW.is_late IS NOT DISTINCT FROM OLD.is_late
        THEN
            RETURN NEW;
        END IF;
    END IF;
    RAISE EXCEPTION 'AUDITORIA: Los registros de asistencia son inmutables y no pueden ser modificados ni eliminados.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_asistencias_immutable ON asistencias;
CREATE TRIGGER trg_asistencias_immutable
BEFORE UPDATE OR DELETE ON asistencias
FOR EACH ROW
EXECUTE FUNCTION prevent_asistencias_mutation();

DROP TRIGGER IF EXISTS trg_asistencias_no_truncate ON asistencias;
CREATE TRIGGER trg_asistencias_no_truncate
BEFORE TRUNCATE ON asistencias
FOR EACH STATEMENT
EXECUTE FUNCTION prevent_asistencias_mutation();

-- 3. Capa 1: Separación de Privilegios para el Usuario de Runtime (biometric_app)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'biometric_app') THEN
        CREATE ROLE biometric_app WITH LOGIN PASSWORD 'BiometricApp2026!';
    END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO biometric_app;

-- Permisos operativos estándar en tablas administrativas, catálogos multi-tenant y empleados
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE admin_users, configuracion_tenant, empresas, planes, suscripciones, horarios, empleados TO biometric_app;

-- Blindaje de asistencias: solo SELECT, INSERT y llenado único de justificacion_retraso
REVOKE ALL ON TABLE asistencias FROM PUBLIC;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE asistencias FROM biometric_app;
GRANT SELECT, INSERT ON TABLE asistencias TO biometric_app;
GRANT UPDATE (justificacion_retraso) ON TABLE asistencias TO biometric_app;

-- Permisos sobre secuencias (necesario para SERIAL/nextval en INSERT)
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO biometric_app;
