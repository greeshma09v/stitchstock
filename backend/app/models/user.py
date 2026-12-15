from enum import Enum

from sqlalchemy import Boolean, CheckConstraint, Column, DateTime, Integer, String
from sqlalchemy.sql import func

from app.db.base import Base


class UserRole(str, Enum):
    OWNER = "owner"
    STAFF = "staff"


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('owner', 'staff')", name="ck_users_role"),
    )

    id = Column(Integer, primary_key=True, index=True)

    username = Column(String(50), unique=True, nullable=False, index=True)

    full_name = Column(String(150), nullable=True)

    password_hash = Column(String(255), nullable=False)

    role = Column(String(20), nullable=False, default=UserRole.STAFF.value)

    is_active = Column(Boolean, default=True, nullable=False)

    # Bumped on password change / deactivation so older login tokens stop working.
    token_version = Column(Integer, default=0, nullable=False, server_default="0")

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    @property
    def display_name(self) -> str:
        return self.full_name or self.username
