"""Traffic location, telemetry reading, rule thresholds, and trend schemas."""

from datetime import datetime, timezone
from typing import Dict, List, Literal, Optional
import uuid

from pydantic import BaseModel, Field


CongestionLevel = Literal["Low", "Medium", "High"]
WeatherCondition = Literal["Clear", "Cloudy", "Rain", "Heavy Rain", "Fog"]


class TrafficLocationRecord(BaseModel):
    """Persisted corridor/junction location stored in traffic_locations.json."""

    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    code: str = Field(min_length=2, max_length=24, pattern=r"^[A-Z0-9-]+$")
    name: str = Field(min_length=3, max_length=140)
    zone: str = Field(min_length=2, max_length=80)
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)
    road_capacity: int = Field(gt=0, le=50000)
    speed_limit_kmh: float = Field(gt=0, le=200)
    is_active: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class TrafficLocationCreate(BaseModel):
    """Create a new traffic monitoring corridor."""

    code: str = Field(min_length=2, max_length=24, pattern=r"^[A-Z0-9-]+$")
    name: str = Field(min_length=3, max_length=140)
    zone: str = Field(min_length=2, max_length=80)
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)
    road_capacity: int = Field(gt=0, le=50000)
    speed_limit_kmh: float = Field(gt=0, le=200)


class TrafficLocationUpdate(BaseModel):
    """Partial update for a traffic monitoring corridor."""

    name: Optional[str] = Field(default=None, min_length=3, max_length=140)
    zone: Optional[str] = Field(default=None, min_length=2, max_length=80)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    road_capacity: Optional[int] = Field(default=None, gt=0, le=50000)
    speed_limit_kmh: Optional[float] = Field(default=None, gt=0, le=200)
    is_active: Optional[bool] = None


class TrafficReadingRecord(BaseModel):
    """Persisted traffic telemetry reading stored in traffic_data.json."""

    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    location_id: str
    vehicle_count: int = Field(ge=0, le=100000)
    avg_speed_kmh: float = Field(ge=0.0, le=200.0)
    congestion_pct: float = Field(ge=0.0, le=100.0)
    congestion_level: CongestionLevel
    weather_condition: WeatherCondition = "Clear"
    data_source: str = "simulated"
    recorded_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class TrafficReadingCreate(BaseModel):
    """Manual/simulated traffic reading ingestion payload."""

    location_id: str
    vehicle_count: int = Field(ge=0, le=100000)
    avg_speed_kmh: float = Field(ge=0.0, le=200.0)
    weather_condition: WeatherCondition = "Clear"
    data_source: str = "simulated"


class SimulateTrafficRequest(BaseModel):
    """Optional parameters for generating simulated corridor telemetry."""

    location_id: Optional[str] = None
    weather_condition: Optional[WeatherCondition] = None
    hour_override: Optional[int] = Field(default=None, ge=0, le=23)


class TrafficLocationStatus(BaseModel):
    """Combined location metadata, latest reading, and active incident count."""

    location: TrafficLocationRecord
    latest_reading: Optional[TrafficReadingRecord] = None
    active_incidents: int = 0


class CongestionRulesConfig(BaseModel):
    """Active rule-based congestion calculation & threshold configuration."""

    formula: str
    low_max_pct: float
    medium_max_pct: float
    labels: Dict[str, str]


class LocationCongestionStats(BaseModel):
    """Aggregated rule-based congestion statistics for one traffic corridor."""

    location_id: str
    location_code: str
    location_name: str
    zone: str
    road_capacity: int
    readings_count: int
    avg_congestion_pct: float
    min_congestion_pct: float
    max_congestion_pct: float
    avg_speed_kmh: float
    high_congestion_events: int
    latest_congestion_pct: Optional[float] = None
    latest_level: Optional[CongestionLevel] = None


class TrafficTrendPoint(BaseModel):
    """Historical traffic reading enriched with corridor info for trend charts."""

    id: str
    location_id: str
    location_code: str
    location_name: str
    vehicle_count: int
    avg_speed_kmh: float
    congestion_pct: float
    congestion_level: CongestionLevel
    weather_condition: WeatherCondition
    data_source: str
    recorded_at: datetime


class TrafficTrendsResponse(BaseModel):
    """Historical traffic readings and location-wise congestion statistics."""

    rules: CongestionRulesConfig
    location_stats: List[LocationCongestionStats]
    history: List[TrafficTrendPoint]


class DashboardSummary(BaseModel):
    """Real-time aggregated dashboard metrics computed from JSON storage."""

    total_vehicles_monitored: int
    average_congestion_pct: float
    overall_congestion_level: CongestionLevel
    active_incidents: int
    resolved_incidents: int
    total_locations: int
    data_source_label: str = "Simulated Corridor Telemetry"
    congestion_breakdown: Dict[str, int]
    rules: CongestionRulesConfig
    location_conditions: List[TrafficLocationStatus]
