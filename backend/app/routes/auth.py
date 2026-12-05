import hmac
from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import AdminUser
from app.schemas import (
    LoginRequest,
    TokenResponse,
    ChangePasswordRequest,
    RecoverPasswordRequest,
    MessageResponse,
)
from app.auth import (
    verify_password,
    get_password_hash,
    create_access_token,
    get_tenant_empresa_id,
    get_password_change_admin,
)
from app.config import settings

router = APIRouter(prefix="/api/auth", tags=["Autenticación y Recuperación"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    """
    Valida credenciales:
    - Si el host es admin.* -> valida credenciales de SUPERADMIN desde .env.
    - Si el host es un subdominio de empresa -> valida administrador del Tenant y emite JWT con empresa_id.
    """
    clean_user = payload.username.strip()

    if getattr(request.state, "tenant_mode", None) == "SUPERADMIN":
        expected_user = (settings.SUPERADMIN_USER or "").strip()
        expected_pass = settings.SUPERADMIN_PASS or ""
        user_ok = hmac.compare_digest(clean_user.encode("utf-8"), expected_user.encode("utf-8"))
        pass_ok = hmac.compare_digest(payload.password.encode("utf-8"), expected_pass.encode("utf-8"))
        if not (user_ok and pass_ok):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Credenciales de SuperAdmin incorrectas.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        access_token = create_access_token(data={"sub": expected_user, "role": "SUPERADMIN"})
        return TokenResponse(
            access_token=access_token,
            token_type="bearer",
            username=expected_user,
            role="SUPERADMIN",
        )

    empresa_id = get_tenant_empresa_id(request)
    admin = (
        db.query(AdminUser)
        .filter(AdminUser.empresa_id == empresa_id, AdminUser.username == clean_user)
        .first()
    )

    if not admin or not verify_password(payload.password, admin.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario o contraseña incorrectos.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if admin.must_change_password:
        temp_token = create_access_token(
            data={
                "sub": admin.username,
                "admin_id": admin.id,
                "role": "ADMIN",
                "empresa_id": empresa_id,
                "token_version": admin.token_version or 1,
                "scope": "password_change",
            },
            expires_delta=timedelta(minutes=15),
        )
        return TokenResponse(
            access_token=temp_token,
            token_type="bearer",
            username=admin.username,
            role="ADMIN",
            require_password_change=True,
        )

    access_token = create_access_token(
        data={
            "sub": admin.username,
            "admin_id": admin.id,
            "role": "ADMIN",
            "empresa_id": empresa_id,
            "token_version": admin.token_version or 1,
            "scope": "full",
        }
    )
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        username=admin.username,
        role="ADMIN",
        require_password_change=False,
    )


@router.post("/change-password", response_model=TokenResponse)
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_password_change_admin),
):
    """
    Actualiza la contraseña del administrador del Tenant (flujo obligatorio de primer login o cambio voluntario),
    desactiva must_change_password, incrementa token_version y emite un JWT de acceso completo.
    """
    empresa_id = get_tenant_empresa_id(request)
    current_admin.password_hash = get_password_hash(payload.new_password)
    current_admin.must_change_password = False
    current_admin.token_version = (current_admin.token_version or 1) + 1
    db.commit()
    db.refresh(current_admin)

    access_token = create_access_token(
        data={
            "sub": current_admin.username,
            "admin_id": current_admin.id,
            "role": "ADMIN",
            "empresa_id": empresa_id,
            "token_version": current_admin.token_version,
            "scope": "full",
        }
    )
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        username=current_admin.username,
        role="ADMIN",
        require_password_change=False,
    )


@router.post("/recover", response_model=MessageResponse)
def recover_password(payload: RecoverPasswordRequest, request: Request, db: Session = Depends(get_db)):
    """
    Permite restablecer la contraseña administrativa del Tenant mediante la Contraseña Maestra
    de Recuperación definida en el archivo .env (ADMIN_MASTER_RECOVERY_PASSWORD).
    """
    if getattr(request.state, "tenant_mode", None) == "SUPERADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Las credenciales de SuperAdmin están definidas directamente en el archivo .env del servidor.",
        )

    empresa_id = get_tenant_empresa_id(request)

    if payload.master_recovery_password.strip() != settings.ADMIN_MASTER_RECOVERY_PASSWORD.strip():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="La Contraseña Maestra de Recuperación es inválida. Verifique el archivo .env de su servidor.",
        )

    clean_user = payload.username.strip()

    admin = (
        db.query(AdminUser)
        .filter(AdminUser.empresa_id == empresa_id, AdminUser.username == clean_user)
        .first()
    )
    if not admin:
        admin = AdminUser(
            empresa_id=empresa_id,
            username=clean_user,
            password_hash=get_password_hash(payload.new_password),
            must_change_password=False,
            token_version=1,
        )
        db.add(admin)
    else:
        admin.password_hash = get_password_hash(payload.new_password)
        admin.must_change_password = False
        admin.token_version = (admin.token_version or 1) + 1

    db.commit()
    return MessageResponse(
        success=True,
        message=f"Contraseña de administrador para '{clean_user}' actualizada exitosamente. Ya puede iniciar sesión.",
    )
