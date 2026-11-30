"""Notification service helpers for alerts and user read-state tracking."""

from __future__ import annotations

from typing import List, Optional

from app.schemas import (
    NotificationCategory,
    NotificationPublic,
    NotificationRecord,
    NotificationSeverity,
)
from app.storage.repositories import StorageRegistry


def create_notification(
    storage: StorageRegistry,
    *,
    category: NotificationCategory,
    severity: NotificationSeverity,
    title: str,
    message: str,
    user_id: Optional[str] = None,
) -> NotificationRecord:
    """Persist a new notification entry atomically."""
    record = NotificationRecord(
        user_id=user_id,
        category=category,
        severity=severity,
        title=title,
        message=message,
    )
    return storage.notifications.append(record)


def list_user_notifications(
    storage: StorageRegistry, user_id: str, unread_only: bool = False
) -> List[NotificationPublic]:
    """Return notifications visible to `user_id` sorted newest-first."""
    all_notes = storage.notifications.list_all()
    visible: List[NotificationPublic] = []
    for note in sorted(all_notes, key=lambda n: n.created_at, reverse=True):
        if note.user_id is not None and note.user_id != user_id:
            continue
        is_read = user_id in note.read_by
        if unread_only and is_read:
            continue
        visible.append(
            NotificationPublic(
                id=note.id,
                category=note.category,
                severity=note.severity,
                title=note.title,
                message=note.message,
                is_read=is_read,
                created_at=note.created_at,
            )
        )
    return visible


def mark_notification_read(
    storage: StorageRegistry, notification_id: str, user_id: str
) -> Optional[NotificationPublic]:
    """Mark a single notification as read for `user_id`."""

    def _mutator(
        items: List[NotificationRecord],
    ) -> tuple[List[NotificationRecord], Optional[NotificationPublic]]:
        for idx, note in enumerate(items):
            if note.id == notification_id and (
                note.user_id is None or note.user_id == user_id
            ):
                if user_id not in note.read_by:
                    updated_read_by = [*note.read_by, user_id]
                    note = note.model_copy(update={"read_by": updated_read_by})
                    items[idx] = note
                return items, NotificationPublic(
                    id=note.id,
                    category=note.category,
                    severity=note.severity,
                    title=note.title,
                    message=note.message,
                    is_read=True,
                    created_at=note.created_at,
                )
        return items, None

    return storage.notifications.transaction(_mutator)


def mark_all_notifications_read(storage: StorageRegistry, user_id: str) -> int:
    """Mark all visible notifications as read for `user_id` and return count updated."""

    def _mutator(items: List[NotificationRecord]) -> tuple[List[NotificationRecord], int]:
        updated_count = 0
        for idx, note in enumerate(items):
            if (note.user_id is None or note.user_id == user_id) and (
                user_id not in note.read_by
            ):
                items[idx] = note.model_copy(
                    update={"read_by": [*note.read_by, user_id]}
                )
                updated_count += 1
        return items, updated_count

    return storage.notifications.transaction(_mutator)
