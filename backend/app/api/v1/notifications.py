"""In-app notifications endpoints."""

from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.schemas import NotificationPublic, UserRecord
from app.security import get_current_user
from app.services.notification_service import (
    list_user_notifications,
    mark_all_notifications_read,
    mark_notification_read,
)
from app.storage.repositories import StorageRegistry, get_storage_registry


router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get(
    "",
    response_model=List[NotificationPublic],
    summary="List in-app notifications for the current user",
)
def get_notifications(
    unread_only: bool = Query(default=False),
    current_user: UserRecord = Depends(get_current_user),
    storage: StorageRegistry = Depends(get_storage_registry),
) -> List[NotificationPublic]:
    """Return notifications visible to the current user."""
    return list_user_notifications(
        storage, user_id=current_user.id, unread_only=unread_only
    )


@router.patch(
    "/{notification_id}/read",
    response_model=NotificationPublic,
    summary="Mark a notification as read",
)
def read_notification(
    notification_id: str,
    current_user: UserRecord = Depends(get_current_user),
    storage: StorageRegistry = Depends(get_storage_registry),
) -> NotificationPublic:
    """Mark one notification as read for the authenticated user."""
    updated = mark_notification_read(
        storage, notification_id=notification_id, user_id=current_user.id
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Notification '{notification_id}' not found.",
        )
    return updated


@router.post(
    "/read-all",
    summary="Mark all visible notifications as read",
)
def read_all_notifications(
    current_user: UserRecord = Depends(get_current_user),
    storage: StorageRegistry = Depends(get_storage_registry),
) -> Dict[str, int]:
    """Mark all visible notifications as read for the authenticated user."""
    count = mark_all_notifications_read(storage, user_id=current_user.id)
    return {"marked_read": count}
