"""Incident reporting and management schemas."""

from datetime import datetime, timezone
from typing import Literal, Optional
import uuid

from pydantic import BaseModel, Field


IncidentType = Literal[
    "Road Accident",
    "Vehicle Breakdown",
    "Road Construction",
    "Traffic Signal Failure",
    "Roadblock",
    "Other",
]
IncidentSeverity = Literal["Low", "Medium", "High", "Critical"]
IncidentStatus = Literal["Reported", "Under Investigation", "In Progress", "Resolved"]


class IncidentRecord(BaseModel):
    """Persisted incident entity stored in incidents.json."""

    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    incident_code: str = Field(min_length=4, max_length=32)
    location_id: str
    location_name: str
    reported_by_id: str
    reported_by_name: str
    incident_type: IncidentType
    severity: IncidentSeverity
    status: IncidentStatus = "Reported"
    description: str = Field(min_length=5, max_length=1000)
    resolution_note: Optional[str] = Field(default=None, max_length=500)
    reported_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    resolved_at: Optional[datetime] = None


class IncidentCreate(BaseModel):
    """Request payload for reporting a new traffic incident."""

    location_id: str
    incident_type: IncidentType
    severity: IncidentSeverity
    description: str = Field(min_length=5, max_length=1000)


class IncidentStatusUpdate(BaseModel):
    """Admin status update payload for an existing incident."""

    status: IncidentStatus
    resolution_note: Optional[str] = Field(default=None, max_length=500)
