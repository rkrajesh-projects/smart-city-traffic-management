"""Health check endpoint verifying JSON storage availability."""

from datetime import datetime, timezone
from typing import Dict

from fastapi import APIRouter, Depends, HTTPException, status

from app.config import Settings, get_settings
from app.storage.json_store import StorageError
from app.storage.repositories import StorageRegistry, get_storage_registry


router = APIRouter(tags=["Health"])


@router.get(
    "/health",
    summary="Verify API and JSON storage health",
)
def health_check(
    storage: StorageRegistry = Depends(get_storage_registry),
    settings: Settings = Depends(get_settings),
) -> Dict[str, object]:
    """Validate that all six JSON storage files are accessible and schema-valid."""
    try:
        collections = {
            "traffic_locations": storage.locations.count(),
            "traffic_data": storage.traffic_data.count(),
            "incidents": storage.incidents.count(),
            "users": storage.users.count(),
            "notifications": storage.notifications.count(),
            "prediction_history": storage.prediction_history.count(),
        }
    except StorageError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Storage health check failed: {exc}",
        ) from exc

    return {
        "status": "healthy",
        "service": settings.app_name,
        "version": settings.app_version,
        "storage_backend": "json_files",
        "collections": collections,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
