import secrets
import string
from datetime import datetime, timedelta
from typing import Optional
from jose import JWTError, jwt
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from app.config import settings
from app.database import get_db
from app.models import AdminUser

# Encriptación de contraseñas con bcrypt
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def generate_temporary_password(length: int = 12) -> str:
    """Genera una contraseña temporal criptográficamente segura (mín. 12 caracteres)."""
    length = max(12, length)
    upper = string.ascii_uppercase
    lower = string.ascii_lowercase
    digits = string.digits
    symbols = "!@#$%&*-_"
    alphabet = upper + lower + digits + symbols
    chars = [
        secrets.choice(upper),
        secrets.choice(lower),
        secrets.choice(digits),
        secrets.choice(symbols),
    ] + [secrets.choice(alphabet) for _ in range(length - 4)]
    secrets.SystemRandom().shuffle(chars)
    return "".join(chars)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifica si la contraseña en texto plano coincide con el hash almacenado."""
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    """Genera hash seguro bcrypt."""
    return pwd_context.hash(password)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Crea token JWT firmado con expiración."""
    to_encode = data.copy()
    expire = datetime.utcnow() + (expires_delta or timedelta(minutes=settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return encoded_jwt


def get_tenant_empresa_id(request: Request) -> int:
    """Obtiene el empresa_id inyectado por el middleware de Tenant."""
    mode = getattr(request.state, "tenant_mode", None)
    empresa_id = getattr(request.state, "empresa_id", None)
    if mode == "SUPERADMIN" or empresa_id is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Esta operación solo está disponible dentro del subdominio de una empresa activa.",
        )
    return int(empresa_id)


def _resolve_admin_from_token(
    request: Request,
    token: str,
    db: Session,
    allow_password_change_scope: bool = False,
) -> AdminUser:
    """Valida JWT de Tenant, empresa_id, alcance (scope) y token_version contra PostgreSQL."""
    empresa_id = get_tenant_empresa_id(request)
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Credenciales de sesión inválidas o expiradas.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        username: Optional[str] = payload.get("sub")
        role: Optional[str] = payload.get("role")
        token_empresa_id = payload.get("empresa_id")
        token_scope = payload.get("scope", "full")
        token_version = payload.get("token_version")
        admin_id = payload.get("admin_id")

        if username is None or role == "SUPERADMIN":
            raise credentials_exception
        if token_empresa_id is None or int(token_empresa_id) != int(empresa_id):
            raise credentials_exception
        if token_scope == "password_change" and not allow_password_change_scope:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Debes cambiar tu contraseña temporal antes de acceder al panel.",
            )
    except JWTError:
        raise credentials_exception

    user = None
    if admin_id is not None:
        user = (
            db.query(AdminUser)
            .filter(AdminUser.id == int(admin_id), AdminUser.empresa_id == empresa_id)
            .first()
        )
    if user is None:
        user = (
            db.query(AdminUser)
            .filter(AdminUser.empresa_id == empresa_id, AdminUser.username == username)
            .first()
        )
    if user is None:
        raise credentials_exception

    if token_version is None or int(token_version) != int(user.token_version or 1):
        raise credentials_exception

    if not allow_password_change_scope and user.must_change_password:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Debes cambiar tu contraseña temporal antes de acceder al panel.",
        )

    return user


def get_current_admin(
    request: Request,
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> AdminUser:
    """Dependencia para validar token JWT de un administrador de empresa (Tenant)."""
    return _resolve_admin_from_token(request, token, db, allow_password_change_scope=False)


def get_password_change_admin(
    request: Request,
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> AdminUser:
    """Dependencia exclusiva para /api/auth/change-password (acepta token temporal de cambio obligatorio)."""
    return _resolve_admin_from_token(request, token, db, allow_password_change_scope=True)


def require_superadmin(
    request: Request,
    token: str = Depends(oauth2_scheme),
) -> dict:
    """Dependencia que protege rutas /api/superadmin/* exclusivamente desde admin.* con rol SUPERADMIN."""
    if getattr(request.state, "tenant_mode", None) != "SUPERADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acceso denegado: este módulo solo es accesible desde el subdominio administrativo (adminchecador.*).",
        )

    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Sesión de SuperAdmin inválida o expirada.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        username: Optional[str] = payload.get("sub")
        role: Optional[str] = payload.get("role")
        if not username or role != "SUPERADMIN":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="No cuentas con privilegios de SUPERADMIN.",
            )
        return {"username": username, "role": role}
    except JWTError:
        raise credentials_exception
