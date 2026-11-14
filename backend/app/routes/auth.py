from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import AdminUser
from app.schemas import LoginRequest, TokenResponse, RecoverPasswordRequest, MessageResponse
from app.auth import verify_password, get_password_hash, create_access_token
from app.config import settings

router = APIRouter(prefix="/api/auth", tags=["Autenticación y Recuperación"])

@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    """
    Valida usuario y contraseña tradicional del administrador y retorna un token JWT.
    """
    admin = db.query(AdminUser).filter(AdminUser.username == payload.username.strip()).first()
    if not admin or not verify_password(payload.password, admin.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario o contraseña incorrectos.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    access_token = create_access_token(data={"sub": admin.username})
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        username=admin.username
    )

@router.post("/recover", response_model=MessageResponse)
def recover_password(payload: RecoverPasswordRequest, db: Session = Depends(get_db)):
    """
    Permite restablecer la contraseña administrativa mediante la Contraseña Maestra
    de Recuperación definida en el archivo .env (ADMIN_MASTER_RECOVERY_PASSWORD).
    """
    # 1. Validar clave maestra contra .env
    if payload.master_recovery_password.strip() != settings.ADMIN_MASTER_RECOVERY_PASSWORD.strip():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="La Contraseña Maestra de Recuperación es inválida. Verifique el archivo .env de su servidor on-premise."
        )

    # 2. Buscar o crear el usuario admin objetivo
    admin = db.query(AdminUser).filter(AdminUser.username == payload.username.strip()).first()
    if not admin:
        # Si no existe, crearlo con las credenciales nuevas
        admin = AdminUser(
            username=payload.username.strip(),
            password_hash=get_password_hash(payload.new_password)
        )
        db.add(admin)
    else:
        admin.password_hash = get_password_hash(payload.new_password)
    
    db.commit()
    return MessageResponse(
        success=True,
        message=f"Contraseña de administrador para '{payload.username}' actualizada exitosamente. Ya puede iniciar sesión."
    )
