-- =============================================================================
-- Inicialización de Base de Datos PostgreSQL 16 - Sistema Biométrico On-Premise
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

CREATE TABLE IF NOT EXISTS empleados (
    id SERIAL PRIMARY KEY,
    employee_code VARCHAR(50) UNIQUE NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    face_image_path VARCHAR(300) NOT NULL,
    face_embedding JSON NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    dismissal_reason TEXT,
    dismissed_at TIMESTAMP WITHOUT TIME ZONE,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (NOW() AT TIME ZONE 'utc')
);
CREATE INDEX IF NOT EXISTS ix_empleados_id ON empleados (id);
CREATE INDEX IF NOT EXISTS ix_empleados_employee_code ON empleados (employee_code);
CREATE INDEX IF NOT EXISTS ix_empleados_is_active ON empleados (is_active);

CREATE TABLE IF NOT EXISTS asistencias (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER NOT NULL REFERENCES empleados(id) ON DELETE RESTRICT,
    timestamp TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT (NOW() AT TIME ZONE 'utc'),
    status VARCHAR(20) NOT NULL DEFAULT 'IN',
    source VARCHAR(50) NOT NULL DEFAULT 'web_mobile',
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    location_address VARCHAR(300) NOT NULL DEFAULT 'Sede Principal On-Premise (Sin señal GPS)',
    similarity_score DOUBLE PRECISION
);
CREATE INDEX IF NOT EXISTS ix_asistencias_id ON asistencias (id);
CREATE INDEX IF NOT EXISTS ix_asistencias_employee_id ON asistencias (employee_id);
CREATE INDEX IF NOT EXISTS ix_asistencias_timestamp ON asistencias (timestamp);

-- 2. Capa 2: Trigger de Inmutabilidad Estricta para Auditoría
CREATE OR REPLACE FUNCTION prevent_asistencias_mutation()
RETURNS TRIGGER AS $$
BEGIN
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

-- Permisos operativos estándar en tablas administrativas y catálogo de empleados
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE admin_users, configuracion_tenant, empleados TO biometric_app;

-- Blindaje de asistencias: revocar permisos de mutación/borrado y otorgar únicamente SELECT e INSERT
REVOKE ALL ON TABLE asistencias FROM PUBLIC;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE asistencias FROM biometric_app;
GRANT SELECT, INSERT ON TABLE asistencias TO biometric_app;

-- Permisos sobre secuencias (necesario para SERIAL/nextval en INSERT)
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO biometric_app;
