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
    Inicializa el esquema y aplica el blindaje de auditoría en PostgreSQL 16 usando
    las credenciales administrativas (POSTGRES_USER), coordinando múltiples workers
    Uvicorn mediante pg_advisory_lock.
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
                    conn.exec_driver_sql(
                        """
                        CREATE OR REPLACE FUNCTION prevent_asistencias_mutation()
                        RETURNS TRIGGER AS $$
                        BEGIN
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
                        f'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE admin_users, configuracion_tenant, empleados TO "{app_user}";'
                    )
                    conn.exec_driver_sql("REVOKE ALL ON TABLE asistencias FROM PUBLIC;")
                    conn.exec_driver_sql(
                        f'REVOKE UPDATE, DELETE, TRUNCATE ON TABLE asistencias FROM "{app_user}";'
                    )
                    conn.exec_driver_sql(f'GRANT SELECT, INSERT ON TABLE asistencias TO "{app_user}";')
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
