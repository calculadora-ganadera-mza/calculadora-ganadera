import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import violated_constraint
from app.core.jwt import create_access_token
from app.core.password import hash_password, verify_password
from app.exceptions.auth import (
    EmailAlreadyRegisteredError,
    ExpiredOrRevokedRefreshTokenError,
    InvalidCredentialsError,
    InvalidRefreshTokenError,
)
from app.models.refresh_session import RefreshSession
from app.models.user import User
from app.schemas.user import UserCreate


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


class AuthService:
    def __init__(self, session: Session):
        self.session = session

    def issue(
        self,
        user: User,
        family_id: str | None = None,
        expires_at: datetime | None = None,
    ) -> tuple[str, str]:
        access = create_access_token({"sub": str(user.id)})
        refresh = secrets.token_urlsafe(48)
        self.session.add(
            RefreshSession(
                user_id=user.id,
                token_hash=token_hash(refresh),
                family_id=family_id or str(uuid4()),
                expires_at=expires_at
                or datetime.now(UTC) + timedelta(days=settings.refresh_token_days),
                revoked=False,
            )
        )
        return access, refresh

    def login(self, email: str, password: str) -> tuple[str, str]:
        user = self.session.scalar(select(User).where(User.email == email.lower()))
        if not user or not verify_password(password, user.password_hash):
            raise InvalidCredentialsError("Credenciales inválidas")
        return self.issue(user)

    def register(self, data: UserCreate) -> tuple[User, tuple[str, str]]:
        user = User(
            name=data.name,
            email=str(data.email).lower(),
            password_hash=hash_password(data.password),
        )
        try:
            with self.session.begin_nested():
                self.session.add(user)
                self.session.flush()
        except IntegrityError as err:
            if violated_constraint(err) != "uq_app_user_email":
                raise
            raise EmailAlreadyRegisteredError("El correo ya está registrado") from err
        tokens = self.issue(user)
        return user, tokens

    def find_locked(self, token: str) -> RefreshSession | None:
        record = self.session.scalar(
            select(RefreshSession).where(RefreshSession.token_hash == token_hash(token))
        )
        if record:
            # Bloquea primero el usuario para serializar la rotación
            # y la revocación de la familia.
            self.session.scalar(
                select(User).where(User.id == record.user_id).with_for_update()
            )
            self.session.refresh(record)
        return record

    def revoke_family(self, family_id: str) -> None:
        self.session.execute(
            update(RefreshSession)
            .where(RefreshSession.family_id == family_id)
            .values(revoked=True)
        )

    def revoke_all_for_user(self, user_id: int) -> None:
        """Revoca todas las sesiones de renovación abiertas del usuario."""
        self.session.execute(
            update(RefreshSession)
            .where(RefreshSession.user_id == user_id)
            .values(revoked=True)
        )

    def refresh(self, token: str) -> tuple[str, str]:
        record = self.find_locked(token)
        if record is None:
            raise InvalidRefreshTokenError("Token de renovación inválido")
        user = self.session.get(User, record.user_id)
        expiry = record.expires_at
        if expiry.tzinfo is None:
            expiry = expiry.replace(tzinfo=UTC)
        if record.revoked or expiry <= datetime.now(UTC) or not user:
            self.revoke_family(record.family_id)
            raise ExpiredOrRevokedRefreshTokenError(
                "La sesión de renovación venció o fue revocada"
            )
        record.revoked = True
        return self.issue(user, record.family_id, record.expires_at)

    def logout(self, token: str) -> None:
        record = self.find_locked(token)
        if record:
            self.revoke_family(record.family_id)
