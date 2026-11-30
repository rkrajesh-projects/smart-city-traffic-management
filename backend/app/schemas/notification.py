"""In-app notification schemas."""

from datetime import datetime, timezone
from typing import List, Literal, Optional
import uuid

from pydantic import BaseModel, Field


NotificationCategory = Literal[
    "high_congestion",
    "critical_incident",
    "incident_reported",
    "incident_updated",
]
NotificationSeverity = Literal["info", "warning", "critical"]


class NotificationRecord(BaseModel):
    """Persisted notification stored in notifications.json."""

    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: Optional[str] = Field(
        default=None, description="Null indicates broadcast notification for all users"
    )
    category: NotificationCategory
    severity: NotificationSeverity = "info"
    title: str = Field(min_length=3, max_length=140)
    message: str = Field(min_length=3, max_length=500)
    read_by: List[str] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class NotificationCreate(BaseModel):
    """Internal notification creation payload."""

    user_id: Optional[str] = None
    category: NotificationCategory
    severity: NotificationSeverity = "info"
    title: str = Field(min_length=3, max_length=140)
    message: str = Field(min_length=3, max_length=500)


class NotificationPublic(BaseModel):
    """User-scoped notification projection with computed `is_read` boolean."""

    id: str
    category: NotificationCategory
    severity: NotificationSeverity
    title: str
    message: str
    is_read: bool
    created_at: datetime
