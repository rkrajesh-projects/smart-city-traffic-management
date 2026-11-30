"""Authentication and user schemas."""

from datetime import datetime, timezone
from typing import Literal
import uuid

from pydantic import BaseModel, EmailStr, Field


UserRole = Literal["admin", "user"]


class UserRecord(BaseModel):
    """Persisted user entity stored in users.json."""

    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    hashed_password: str = Field(min_length=10)
    role: UserRole = "user"
    is_active: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class UserPublic(BaseModel):
    """Safe user projection returned by APIs (excludes password hash)."""

    id: str
    full_name: str
    email: EmailStr
    role: UserRole
    is_active: bool
    created_at: datetime


class RegisterRequest(BaseModel):
    """Self-registration request payload (always assigns 'user' role)."""

    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    """Email + password login request payload."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(BaseModel):
    """JWT access token response."""

    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserPublic
