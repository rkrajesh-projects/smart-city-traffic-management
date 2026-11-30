"""Congestion prediction and model metrics schemas."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional
import uuid

from pydantic import BaseModel, Field

from app.schemas.traffic import CongestionLevel, WeatherCondition


HorizonMinutes = Literal[15, 30, 60]


class PredictionFeatures(BaseModel):
    """Input features for congestion prediction."""

    location_id: str
    hour: int = Field(ge=0, le=23)
    day_of_week: int = Field(ge=0, le=6, description="0=Monday .. 6=Sunday")
    vehicle_count: int = Field(ge=0, le=100000)
    avg_speed_kmh: float = Field(ge=0.0, le=200.0)
    historical_congestion: float = Field(ge=0.0, le=100.0)
    weather_condition: WeatherCondition = "Clear"


class PredictionRecord(BaseModel):
    """Persisted prediction entry stored in prediction_history.json."""

    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    location_id: str
    location_name: str
    horizon_minutes: HorizonMinutes
    predicted_level: CongestionLevel
    predicted_congestion_pct: float = Field(ge=0.0, le=100.0)
    confidence_score: float = Field(ge=0.0, le=1.0)
    input_features: Dict[str, Any]
    model_version: str
    is_baseline_fallback: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class PredictionBundleResponse(BaseModel):
    """Multi-horizon (15, 30, 60 min) prediction response."""

    location_id: str
    location_name: str
    model_version: str
    is_baseline_fallback: bool
    note: str
    forecasts: List[PredictionRecord]


class ModelMetricsResponse(BaseModel):
    """Model evaluation metadata returned honestly from trained artifact or baseline status."""

    model_trained: bool
    model_version: str
    note: str
    metrics: Optional[Dict[str, Any]] = None
