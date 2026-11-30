"""Admin & Control Room Dashboard summary endpoint."""

from fastapi import APIRouter, Depends

from app.config import Settings, get_settings
from app.schemas import DashboardSummary, UserRecord
from app.security import get_current_user
from app.services.traffic_service import build_dashboard_summary
from app.storage.repositories import StorageRegistry, get_storage_registry


router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get(
    "/summary",
    response_model=DashboardSummary,
    summary="Get aggregated traffic and incident metrics from JSON storage",
)
def get_dashboard_summary(
    _: UserRecord = Depends(get_current_user),
    storage: StorageRegistry = Depends(get_storage_registry),
    settings: Settings = Depends(get_settings),
) -> DashboardSummary:
    """Aggregate live metrics from traffic_locations, traffic_data, and incidents JSON files."""
    return build_dashboard_summary(storage, settings=settings)
