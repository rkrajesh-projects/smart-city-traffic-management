"""Incident reporting, workflow management, and CRUD endpoints."""

from datetime import datetime, timezone
from typing import List, Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.schemas import (
    IncidentCreate,
    IncidentRecord,
    IncidentSeverity,
    IncidentStatus,
    IncidentStatusUpdate,
    UserRecord,
)
from app.security import get_current_user, require_admin
from app.services.notification_service import create_notification
from app.storage.repositories import StorageRegistry, get_storage_registry


router = APIRouter(prefix="/incidents", tags=["Incidents"])


@router.get(
    "",
    response_model=List[IncidentRecord],
    summary="List traffic incidents with optional filters",
)
def list_incidents(
    status_filter: Optional[IncidentStatus] = Query(default=None, alias="status"),
    severity: Optional[IncidentSeverity] = Query(default=None),
    location_id: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    _: UserRecord = Depends(get_current_user),
    storage: StorageRegistry = Depends(get_storage_registry),
) -> List[IncidentRecord]:
    """Return incidents sorted newest-first with filtering support."""
    incidents = storage.incidents.list_all()
    if status_filter:
        incidents = [i for i in incidents if i.status == status_filter]
    if severity:
        incidents = [i for i in incidents if i.severity == severity]
    if location_id:
        incidents = [i for i in incidents if i.location_id == location_id]
    if search:
        term = search.strip().lower()
        incidents = [
            i
            for i in incidents
            if term in i.incident_code.lower()
            or term in i.location_name.lower()
            or term in i.incident_type.lower()
            or term in i.description.lower()
        ]
    incidents.sort(key=lambda i: i.reported_at, reverse=True)
    return incidents


@router.get(
    "/{incident_id}",
    response_model=IncidentRecord,
    summary="Get details of a single incident",
)
def get_incident(
    incident_id: str,
    _: UserRecord = Depends(get_current_user),
    storage: StorageRegistry = Depends(get_storage_registry),
) -> IncidentRecord:
    """Return an incident by ID or raise 404."""
    incident = storage.incidents.get_by_id(incident_id)
    if incident is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident '{incident_id}' not found.",
        )
    return incident


@router.post(
    "",
    response_model=IncidentRecord,
    status_code=status.HTTP_201_CREATED,
    summary="Report a new traffic incident",
)
def report_incident(
    payload: IncidentCreate,
    current_user: UserRecord = Depends(get_current_user),
    storage: StorageRegistry = Depends(get_storage_registry),
) -> IncidentRecord:
    """Create a new incident record and emit an in-app notification."""
    location = storage.locations.get_by_id(payload.location_id)
    if location is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Traffic location '{payload.location_id}' not found.",
        )

    short_suffix = uuid.uuid4().hex[:6].upper()
    incident = IncidentRecord(
        incident_code=f"INC-CHN-{short_suffix}",
        location_id=location.id,
        location_name=location.name,
        reported_by_id=current_user.id,
        reported_by_name=current_user.full_name,
        incident_type=payload.incident_type,
        severity=payload.severity,
        status="Reported",
        description=payload.description.strip(),
    )
    saved = storage.incidents.append(incident)

    is_critical = payload.severity == "Critical"
    create_notification(
        storage,
        category="critical_incident" if is_critical else "incident_reported",
        severity="critical" if is_critical else "warning",
        title=(
            f"{'Critical Incident' if is_critical else 'New Incident'}: {location.name}"
        ),
        message=(
            f"{saved.incident_code} ({saved.incident_type}, {saved.severity}) "
            f"reported by {current_user.full_name}."
        ),
    )
    return saved


@router.patch(
    "/{incident_id}/status",
    response_model=IncidentRecord,
    summary="Update incident status (Admin only)",
)
def update_incident_status(
    incident_id: str,
    payload: IncidentStatusUpdate,
    _: UserRecord = Depends(require_admin),
    storage: StorageRegistry = Depends(get_storage_registry),
) -> IncidentRecord:
    """Update incident workflow status and emit an in-app status notification."""
    now = datetime.now(timezone.utc)

    def _apply_status(existing: IncidentRecord) -> IncidentRecord:
        resolved_at = (
            now
            if payload.status == "Resolved"
            else None
        )
        return existing.model_copy(
            update={
                "status": payload.status,
                "resolution_note": (
                    payload.resolution_note.strip()
                    if payload.resolution_note is not None
                    else existing.resolution_note
                ),
                "updated_at": now,
                "resolved_at": resolved_at,
            }
        )

    updated = storage.incidents.update_by_id(incident_id, _apply_status)
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident '{incident_id}' not found.",
        )

    create_notification(
        storage,
        category="incident_updated",
        severity="info" if payload.status == "Resolved" else "warning",
        title=f"Incident {updated.incident_code} -> {updated.status}",
        message=f"Incident at {updated.location_name} is now '{updated.status}'.",
    )
    return updated


@router.delete(
    "/{incident_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete an incident record (Admin only)",
)
def delete_incident(
    incident_id: str,
    _: UserRecord = Depends(require_admin),
    storage: StorageRegistry = Depends(get_storage_registry),
) -> None:
    """Delete an incident from incidents.json."""
    deleted = storage.incidents.delete_by_id(incident_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident '{incident_id}' not found.",
        )
