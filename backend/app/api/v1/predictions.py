"""Traffic congestion prediction, history, and honest model metrics endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.config import Settings, get_settings
from app.schemas import (
    ModelMetricsResponse,
    PredictionBundleResponse,
    PredictionFeatures,
    PredictionRecord,
    UserRecord,
)
from app.security import get_current_user
from app.services.prediction_service import (
    generate_and_store_predictions,
    read_model_metrics,
)
from app.storage.repositories import StorageRegistry, get_storage_registry


router = APIRouter(prefix="/predictions", tags=["Congestion Predictions"])


@router.post(
    "/predict",
    response_model=PredictionBundleResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Generate 15, 30, and 60-minute congestion forecasts",
)
def predict_congestion(
    payload: PredictionFeatures,
    _: UserRecord = Depends(get_current_user),
    storage: StorageRegistry = Depends(get_storage_registry),
    settings: Settings = Depends(get_settings),
) -> PredictionBundleResponse:
    """Compute forecasts and persist results to prediction_history.json."""
    location = storage.locations.get_by_id(payload.location_id)
    if location is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Traffic location '{payload.location_id}' not found.",
        )
    return generate_and_store_predictions(storage, settings, payload, location)


@router.get(
    "/history",
    response_model=List[PredictionRecord],
    summary="List stored prediction history",
)
def get_prediction_history(
    location_id: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
    _: UserRecord = Depends(get_current_user),
    storage: StorageRegistry = Depends(get_storage_registry),
) -> List[PredictionRecord]:
    """Return past predictions sorted newest-first."""
    history = storage.prediction_history.list_all()
    if location_id:
        history = [item for item in history if item.location_id == location_id]
    history.sort(key=lambda item: item.created_at, reverse=True)
    return history[:limit]


@router.get(
    "/metrics",
    response_model=ModelMetricsResponse,
    summary="Get real evaluated ML model metrics (never fabricated)",
)
def get_model_metrics(
    _: UserRecord = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> ModelMetricsResponse:
    """Return real evaluation metrics from trained artifact or report model_trained=False."""
    return read_model_metrics(settings)
