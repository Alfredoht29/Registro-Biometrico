import logging
import re
from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker
from app.config import settings

logger = logging.getLogger("database")


def _normalize_db_url(url: str) -> str:
    """Garantiza compatibilidad con SQLAlchemy 2.1+ cuando DATABASE_URL usa el esquema estándar postgresql://."""
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql+psycopg2://", 1)
    if url.startswith("postgresql://"):
        return url.replace("postgresql://", "postgresql+psycopg2://", 1)
    return url


runtime_db_url = _normalize_db_url(settings.DATABASE_URL)
is_sqlite = runtime_db_url.startswith("sqlite")

engine_kwargs = (
    {"connect_args": {"check_same_thread": False}}
    if is_sqlite
    else {
        "pool_pre_ping": True,
        "pool_size": 10,
        "max_overflow": 20,
    }
)

# Runtime Engine (usa POSTGRES_APP_USER con privilegios restringidos sobre asistencias)
engine = create_engine(runtime_db_url, **engine_kwargs)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_database_and_audit(seed_callback=None):
    """
    Inicializa el esquema multi-tenant, aplica migraciones incrementales idempotentes
    y configura el blindaje de auditoría en PostgreSQL 16 usando las credenciales
    administrativas (POSTGRES_USER), coordinando múltiples workers Uvicorn mediante pg_advisory_lock.
    """
    admin_url = _normalize_db_url(settings.effective_admin_db_url)
    admin_is_sqlite = admin_url.startswith("sqlite")

    admin_engine = create_engine(
        admin_url,
        connect_args={"check_same_thread": False} if admin_is_sqlite else {},
        pool_pre_ping=not admin_is_sqlite,
    )

    try:
        with admin_engine.connect() as conn:
            if not admin_is_sqlite:
                conn.execute(text("SELECT pg_advisory_lock(88442211)"))
            try:
                Base.metadata.create_all(bind=conn)

                if not admin_is_sqlite:
                    app_user = settings.POSTGRES_APP_USER.strip()
                    if not re.match(r"^[A-Za-z_][A-Za-z0-9_]*$", app_user):
                        raise ValueError(f"Nombre de POSTGRES_APP_USER inválido: {app_user}")

                    escaped_pass = settings.POSTGRES_APP_PASSWORD.replace("'", "''")
                    default_sub = re.sub(r"[^a-z0-9-]", "", (settings.DEFAULT_TENANT_SUBDOMAIN or "principal").lower()) or "principal"
                    default_name = (settings.COMPANY_NAME or "Grupo Corporativo On-Premise").replace("'", "''")
                    default_logo = (settings.COMPANY_LOGO_URL or "").replace("'", "''")

                    # 0. Desactivar temporalmente trigger sobre asistencias para permitir migración de esquema en bases existentes
                    conn.exec_driver_sql("DROP TRIGGER IF EXISTS trg_asistencias_immutable ON asistencias;")

                    # Asegurar empresa base si venimos de esquema single-tenant con registros previos
                    conn.exec_driver_sql(
                        f"""
                        DO $$
                        DECLARE
                            v_emp_id INTEGER;
                            v_name VARCHAR(150);
                            v_logo VARCHAR(500);
                            v_color VARCHAR(30);
                        BEGIN
                            SELECT id INTO v_emp_id FROM empresas ORDER BY id ASC LIMIT 1;
                            IF v_emp_id IS NULL THEN
                                SELECT company_name, logo_url, primary_color
                                  INTO v_name, v_logo, v_color
                                  FROM configuracion_tenant
                                 ORDER BY id ASC LIMIT 1;

                                INSERT INTO empresas (name, subdomain, logo_url, primary_color, is_active, created_at)
                                VALUES (
                                    COALESCE(NULLIF(v_name, ''), '{default_name}'),
                                    '{default_sub}',
                                    COALESCE(v_logo, '{default_logo}'),
                                    COALESCE(NULLIF(v_color, ''), '#2563eb'),
                                    TRUE,
                                    (NOW() AT TIME ZONE 'utc')
                                )
                                RETURNING id INTO v_emp_id;
                            END IF;
                        END
                        $$;
                        """
                    )

                    # Migración incremental idempotente de admin_users (multi-tenant dinámico con token_version y must_change_password)
                    conn.exec_driver_sql(
                        "ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id) ON DELETE CASCADE;"
                    )
                    conn.exec_driver_sql(
                        "ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT TRUE;"
                    )
                    conn.exec_driver_sql(
                        "ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1;"
                    )
                    conn.exec_driver_sql(
                        "ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT (NOW() AT TIME ZONE 'utc');"
                    )
                    conn.exec_driver_sql(
                        """
                        UPDATE admin_users
                           SET empresa_id = (SELECT id FROM empresas ORDER BY id ASC LIMIT 1)
                         WHERE empresa_id IS NULL;
                        """
                    )
                    conn.exec_driver_sql("ALTER TABLE admin_users ALTER COLUMN empresa_id SET NOT NULL;")
                    conn.exec_driver_sql("ALTER TABLE admin_users DROP CONSTRAINT IF EXISTS admin_users_username_key;")
                    conn.exec_driver_sql("DROP INDEX IF EXISTS ix_admin_users_username;")
                    conn.exec_driver_sql("CREATE INDEX IF NOT EXISTS ix_admin_users_username ON admin_users (username);")
                    conn.exec_driver_sql("CREATE INDEX IF NOT EXISTS ix_admin_users_empresa_id ON admin_users (empresa_id);")
                    conn.exec_driver_sql(
                        """
                        DO $$
                        BEGIN
                            IF NOT EXISTS (
                                SELECT 1 FROM pg_constraint WHERE conname = 'uq_admin_users_empresa_username'
                            ) THEN
                                ALTER TABLE admin_users ADD CONSTRAINT uq_admin_users_empresa_username UNIQUE (empresa_id, username);
                            END IF;
                        END
                        $$;
                        """
                    )

                    # Migración incremental idempotente de empleados
                    conn.exec_driver_sql(
                        "ALTER TABLE empleados ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id) ON DELETE RESTRICT;"
                    )
                    conn.exec_driver_sql(
                        "ALTER TABLE empleados ADD COLUMN IF NOT EXISTS horario_id INTEGER REFERENCES horarios(id) ON DELETE SET NULL;"
                    )
                    conn.exec_driver_sql(
                        "UPDATE empleados SET empresa_id = (SELECT id FROM empresas ORDER BY id ASC LIMIT 1) WHERE empresa_id IS NULL;"
                    )
                    conn.exec_driver_sql("ALTER TABLE empleados ALTER COLUMN empresa_id SET NOT NULL;")
                    conn.exec_driver_sql("ALTER TABLE empleados DROP CONSTRAINT IF EXISTS empleados_employee_code_key;")
                    conn.exec_driver_sql("DROP INDEX IF EXISTS ix_empleados_employee_code;")
                    conn.exec_driver_sql("CREATE INDEX IF NOT EXISTS ix_empleados_employee_code ON empleados (employee_code);")
                    conn.exec_driver_sql("CREATE INDEX IF NOT EXISTS ix_empleados_empresa_id ON empleados (empresa_id);")
                    conn.exec_driver_sql("CREATE INDEX IF NOT EXISTS ix_empleados_horario_id ON empleados (horario_id);")
                    conn.exec_driver_sql(
                        """
                        DO $$
                        BEGIN
                            IF NOT EXISTS (
                                SELECT 1 FROM pg_constraint WHERE conname = 'uq_empleados_empresa_code'
                            ) THEN
                                ALTER TABLE empleados ADD CONSTRAINT uq_empleados_empresa_code UNIQUE (empresa_id, employee_code);
                            END IF;
                        END
                        $$;
                        """
                    )

                    # Migración incremental idempotente de asistencias (eliminar similarity_score, agregar empresa_id, is_late, justificacion_retraso)
                    conn.exec_driver_sql(
                        "ALTER TABLE asistencias ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id) ON DELETE RESTRICT;"
                    )
                    conn.exec_driver_sql(
                        "ALTER TABLE asistencias ADD COLUMN IF NOT EXISTS is_late BOOLEAN NOT NULL DEFAULT FALSE;"
                    )
                    conn.exec_driver_sql(
                        "ALTER TABLE asistencias ADD COLUMN IF NOT EXISTS justificacion_retraso TEXT;"
                    )
                    conn.exec_driver_sql(
                        "ALTER TABLE asistencias DROP COLUMN IF EXISTS similarity_score;"
                    )
                    conn.exec_driver_sql(
                        """
                        UPDATE asistencias a
                           SET empresa_id = e.empresa_id
                          FROM empleados e
                         WHERE a.employee_id = e.id
                           AND a.empresa_id IS NULL;
                        """
                    )
                    conn.exec_driver_sql(
                        "UPDATE asistencias SET empresa_id = (SELECT id FROM empresas ORDER BY id ASC LIMIT 1) WHERE empresa_id IS NULL;"
                    )
                    conn.exec_driver_sql("ALTER TABLE asistencias ALTER COLUMN empresa_id SET NOT NULL;")
                    conn.exec_driver_sql("CREATE INDEX IF NOT EXISTS ix_asistencias_empresa_id ON asistencias (empresa_id);")

                    # 1. Asegurar rol restringido de aplicación con su contraseña actual
                    conn.exec_driver_sql(
                        f"""
                        DO $$
                        BEGIN
                            IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{app_user}') THEN
                                CREATE ROLE "{app_user}" WITH LOGIN PASSWORD '{escaped_pass}';
                            ELSE
                                ALTER ROLE "{app_user}" WITH LOGIN PASSWORD '{escaped_pass}';
                            END IF;
                        END
                        $$;
                        """
                    )

                    # 2. Capa 2: Función y Trigger de Inmutabilidad sobre asistencias
                    # Permite únicamente llenar justificacion_retraso cuando está en NULL manteniendo intactas todas las demás columnas
                    conn.exec_driver_sql(
                        """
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
                        """
                    )
                    conn.exec_driver_sql("DROP TRIGGER IF EXISTS trg_asistencias_immutable ON asistencias;")
                    conn.exec_driver_sql(
                        """
                        CREATE TRIGGER trg_asistencias_immutable
                        BEFORE UPDATE OR DELETE ON asistencias
                        FOR EACH ROW
                        EXECUTE FUNCTION prevent_asistencias_mutation();
                        """
                    )
                    conn.exec_driver_sql("DROP TRIGGER IF EXISTS trg_asistencias_no_truncate ON asistencias;")
                    conn.exec_driver_sql(
                        """
                        CREATE TRIGGER trg_asistencias_no_truncate
                        BEFORE TRUNCATE ON asistencias
                        FOR EACH STATEMENT
                        EXECUTE FUNCTION prevent_asistencias_mutation();
                        """
                    )

                    # 3. Capa 1: Separación estricta de privilegios
                    conn.exec_driver_sql(f'GRANT USAGE ON SCHEMA public TO "{app_user}";')
                    conn.exec_driver_sql(
                        f'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE admin_users, configuracion_tenant, empresas, planes, suscripciones, horarios, empleados TO "{app_user}";'
                    )
                    conn.exec_driver_sql("REVOKE ALL ON TABLE asistencias FROM PUBLIC;")
                    conn.exec_driver_sql(
                        f'REVOKE UPDATE, DELETE, TRUNCATE ON TABLE asistencias FROM "{app_user}";'
                    )
                    conn.exec_driver_sql(f'GRANT SELECT, INSERT ON TABLE asistencias TO "{app_user}";')
                    conn.exec_driver_sql(
                        f'GRANT UPDATE (justificacion_retraso) ON TABLE asistencias TO "{app_user}";'
                    )
                    conn.exec_driver_sql(
                        f'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "{app_user}";'
                    )

                conn.commit()

                if seed_callback is not None:
                    AdminSession = sessionmaker(autocommit=False, autoflush=False, bind=admin_engine)
                    with AdminSession() as seed_db:
                        seed_callback(seed_db)
            finally:
                if not admin_is_sqlite:
                    conn.execute(text("SELECT pg_advisory_unlock(88442211)"))
                    conn.commit()
    finally:
        admin_engine.dispose()
