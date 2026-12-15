import logging

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import User, UserRole
from app.schemas.user import (
    PasswordChangeRequest,
    TokenResponse,
    UserCreate,
    UserResponse,
    UserUpdate,
)
from app.services.exceptions import ConflictError, DomainValidationError, NotFoundError, ServiceError

logger = logging.getLogger(__name__)


class AuthenticationError(ServiceError):
    def __init__(self, detail: str = "Incorrect username or password"):
        super().__init__(status_code=401, detail=detail)


def issue_token(user: User) -> TokenResponse:
    return TokenResponse(
        access_token=create_access_token(
            user_id=user.id, role=user.role, token_version=user.token_version
        ),
        expires_in=settings.JWT_EXPIRE_MINUTES * 60,
        user=UserResponse.model_validate(user),
    )


def authenticate(db: Session, username: str, password: str) -> TokenResponse:
    user = db.query(User).filter(User.username == username.strip().lower()).first()
    # verify_password runs even for unknown users so response time doesn't reveal them.
    password_ok = verify_password(password, user.password_hash if user else None)
    if not user or not password_ok or not user.is_active:
        raise AuthenticationError()
    return issue_token(user)


def list_users(db: Session) -> list[User]:
    return db.query(User).order_by(User.id).all()


def get_user(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if not user:
        raise NotFoundError(f"User {user_id} not found")
    return user


def create_user(db: Session, data: UserCreate) -> User:
    if db.query(User.id).filter(User.username == data.username).first():
        raise ConflictError(f"Username '{data.username}' is already taken")
    user = User(
        username=data.username,
        full_name=data.full_name,
        password_hash=hash_password(data.password),
        role=data.role.value,
        is_active=True,
        token_version=0,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(f"Username '{data.username}' is already taken") from exc
    db.refresh(user)
    return user


def _active_owner_count(db: Session, exclude_user_id: int | None = None) -> int:
    query = db.query(User.id).filter(
        User.role == UserRole.OWNER.value, User.is_active.is_(True)
    )
    if exclude_user_id is not None:
        query = query.filter(User.id != exclude_user_id)
    return query.count()


def update_user(db: Session, user_id: int, data: UserUpdate) -> User:
    user = get_user(db, user_id)
    update_data = data.model_dump(exclude_unset=True)

    loses_owner_access = (
        user.role == UserRole.OWNER.value
        and user.is_active
        and (
            update_data.get("is_active") is False
            or update_data.get("role") == UserRole.STAFF
        )
    )
    if loses_owner_access and _active_owner_count(db, exclude_user_id=user.id) == 0:
        raise DomainValidationError(
            "This is the only active owner. Add another owner before demoting or deactivating it."
        )

    invalidate_tokens = False
    if "full_name" in update_data:
        user.full_name = update_data["full_name"]
    if update_data.get("role") is not None:
        new_role = update_data["role"].value
        invalidate_tokens = invalidate_tokens or new_role != user.role
        user.role = new_role
    if update_data.get("is_active") is not None:
        invalidate_tokens = invalidate_tokens or update_data["is_active"] is False
        user.is_active = update_data["is_active"]
    if update_data.get("password"):
        user.password_hash = hash_password(update_data["password"])
        invalidate_tokens = True

    if invalidate_tokens:
        user.token_version = (user.token_version or 0) + 1

    db.commit()
    db.refresh(user)
    return user


def change_own_password(db: Session, user: User, data: PasswordChangeRequest) -> TokenResponse:
    if not verify_password(data.current_password, user.password_hash):
        raise DomainValidationError("Current password is incorrect")
    user.password_hash = hash_password(data.new_password)
    user.token_version = (user.token_version or 0) + 1
    db.commit()
    db.refresh(user)
    return issue_token(user)


def ensure_initial_owner(db: Session) -> bool:
    """Create the first owner from INITIAL_OWNER_* settings when no users exist."""
    username = settings.INITIAL_OWNER_USERNAME
    password = settings.INITIAL_OWNER_PASSWORD
    if not username or not password:
        return False
    if db.query(User.id).first() is not None:
        return False
    create_user(
        db,
        UserCreate(username=username, password=password, role=UserRole.OWNER),
    )
    logger.warning("Created initial owner account '%s'. Change its password after first login.", username)
    return True
