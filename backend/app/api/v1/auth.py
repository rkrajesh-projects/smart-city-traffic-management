"""Authentication endpoints: register, login, and profile inspection."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.config import Settings, get_settings
from app.schemas import LoginRequest, RegisterRequest, TokenResponse, UserPublic, UserRecord
from app.security import (
    create_access_token,
    get_current_user,
    hash_password,
    to_public_user,
    verify_password,
)
from app.storage.repositories import StorageRegistry, get_storage_registry


router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new user account",
)
def register_user(
    payload: RegisterRequest,
    storage: StorageRegistry = Depends(get_storage_registry),
    settings: Settings = Depends(get_settings),
) -> TokenResponse:
    """Create a new 'user' account atomically and return a signed JWT."""
    normalized_email = payload.email.lower().strip()
    hashed = hash_password(payload.password)

    def _create_if_unique(items: list[UserRecord]) -> tuple[list[UserRecord], UserRecord | None]:
        for existing in items:
            if str(existing.email).lower() == normalized_email:
                return items, None
        new_user = UserRecord(
            full_name=payload.full_name.strip(),
            email=normalized_email,
            hashed_password=hashed,
            role="user",
        )
        items.append(new_user)
        return items, new_user

    created = storage.users.transaction(_create_if_unique)
    if created is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    token, expires_in = create_access_token(created, settings=settings)
    return TokenResponse(
        access_token=token,
        expires_in=expires_in,
        user=to_public_user(created),
    )


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Authenticate user and issue JWT token",
)
def login_user(
    payload: LoginRequest,
    storage: StorageRegistry = Depends(get_storage_registry),
    settings: Settings = Depends(get_settings),
) -> TokenResponse:
    """Verify email and password against users.json and return a JWT."""
    normalized_email = payload.email.lower().strip()
    user = storage.users.find_one(
        lambda u: str(u.email).lower() == normalized_email
    )
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is disabled.",
        )
    token, expires_in = create_access_token(user, settings=settings)
    return TokenResponse(
        access_token=token,
        expires_in=expires_in,
        user=to_public_user(user),
    )


@router.get(
    "/me",
    response_model=UserPublic,
    summary="Get current authenticated user profile",
)
def get_me(current_user: UserRecord = Depends(get_current_user)) -> UserPublic:
    """Return the authenticated user's public profile."""
    return to_public_user(current_user)
