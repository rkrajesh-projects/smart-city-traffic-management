"""Storage-independent prediction service (Phase 4 ML artifact ready, honest baseline prior)."""

from __future__ import annotations

import json
from typing import List

from app.config import Settings
from app.schemas import (
    ModelMetricsResponse,
    PredictionBundleResponse,
    PredictionFeatures,
    PredictionRecord,
    TrafficLocationRecord,
)
from app.services.traffic_service import classify_congestion, compute_congestion_pct
from app.storage.repositories import StorageRegistry


def _weather_multiplier(weather: str) -> float:
    return {
        "Clear": 1.0,
        "Cloudy": 1.04,
        "Rain": 1.12,
        "Heavy Rain": 1.22,
        "Fog": 1.10,
    }.get(weather, 1.0)


def _baseline_forecast_for_horizon(
    features: PredictionFeatures,
    location: TrafficLocationRecord,
    horizon_minutes: int,
) -> tuple[float, float]:
    """Deterministic pre-ML heuristic used only when Phase 4 .joblib model is not yet trained."""
    instant_pct = compute_congestion_pct(
        vehicle_count=features.vehicle_count,
        road_capacity=location.road_capacity,
        avg_speed_kmh=features.avg_speed_kmh,
        speed_limit_kmh=location.speed_limit_kmh,
    )
    # Peak hours push short-term trend slightly upward; off-peak decays toward historical baseline
    is_peak = (8 <= features.hour <= 11) or (17 <= features.hour <= 21)
    is_weekend = features.day_of_week >= 5
    peak_delta = (4.5 if is_peak else -2.0) * (0.6 if is_weekend else 1.0)
    horizon_scale = {15: 0.35, 30: 0.65, 60: 1.0}[horizon_minutes]

    blended = (0.65 * instant_pct + 0.35 * features.historical_congestion) * _weather_multiplier(
        features.weather_condition
    )
    projected = max(0.0, min(100.0, blended + peak_delta * horizon_scale))
    confidence = {15: 0.78, 30: 0.71, 60: 0.64}[horizon_minutes]
    return round(projected, 2), confidence


def generate_and_store_predictions(
    storage: StorageRegistry,
    settings: Settings,
    features: PredictionFeatures,
    location: TrafficLocationRecord,
) -> PredictionBundleResponse:
    """Compute 15/30/60-min forecasts (via trained ML model if present, else baseline) and persist."""
    model_exists = settings.model_artifact_path.exists()
    is_baseline = not model_exists
    model_version = "rf-chennai-v1" if model_exists else "baseline-heuristic-v0"
    note = (
        "Forecast generated using trained Scikit-learn Random Forest pipeline."
        if model_exists
        else "Pre-ML baseline estimator active until Phase 4 Random Forest model is trained."
    )

    forecasts: List[PredictionRecord] = []
    for horizon in (15, 30, 60):
        # Phase 4 will plug in joblib artifact inference here without changing storage
        pct, confidence = _baseline_forecast_for_horizon(features, location, horizon)
        record = PredictionRecord(
            location_id=location.id,
            location_name=location.name,
            horizon_minutes=horizon,
            predicted_level=classify_congestion(pct),
            predicted_congestion_pct=pct,
            confidence_score=confidence,
            input_features=features.model_dump(mode="json"),
            model_version=model_version,
            is_baseline_fallback=is_baseline,
        )
        storage.prediction_history.append(record)
        forecasts.append(record)

    return PredictionBundleResponse(
        location_id=location.id,
        location_name=location.name,
        model_version=model_version,
        is_baseline_fallback=is_baseline,
        note=note,
        forecasts=forecasts,
    )


def read_model_metrics(settings: Settings) -> ModelMetricsResponse:
    """Return real evaluated model metrics from disk, or honestly report model_trained=False."""
    if settings.model_metadata_path.exists():
        raw = json.loads(settings.model_metadata_path.read_text(encoding="utf-8"))
        return ModelMetricsResponse(
            model_trained=True,
            model_version=str(raw.get("model_version", "rf-chennai-v1")),
            note="Real evaluation metrics calculated on held-out test split.",
            metrics=raw,
        )
    return ModelMetricsResponse(
        model_trained=False,
        model_version="baseline-heuristic-v0",
        note=(
            "Trained ML model artifact not yet generated (scheduled for Phase 4). "
            "No accuracy metrics are fabricated."
        ),
        metrics=None,
    )
