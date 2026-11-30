"""Pydantic v2 schemas for all backend API domains and JSON collections."""

from app.schemas.auth import (
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserPublic,
    UserRecord,
    UserRole,
)
from app.schemas.incident import (
    IncidentCreate,
    IncidentRecord,
    IncidentSeverity,
    IncidentStatus,
    IncidentStatusUpdate,
    IncidentType,
)
from app.schemas.notification import (
    NotificationCategory,
    NotificationCreate,
    NotificationPublic,
    NotificationRecord,
    NotificationSeverity,
)
from app.schemas.prediction import (
    ModelMetricsResponse,
    PredictionBundleResponse,
    PredictionFeatures,
    PredictionRecord,
)
from app.schemas.traffic import (
    CongestionLevel,
    DashboardSummary,
    SimulateTrafficRequest,
    TrafficLocationCreate,
    TrafficLocationRecord,
    TrafficLocationStatus,
    TrafficLocationUpdate,
    TrafficReadingCreate,
    TrafficReadingRecord,
    WeatherCondition,
)

__all__ = [
    "CongestionLevel",
    "DashboardSummary",
    "IncidentCreate",
    "IncidentRecord",
    "IncidentSeverity",
    "IncidentStatus",
    "IncidentStatusUpdate",
    "IncidentType",
    "LoginRequest",
    "ModelMetricsResponse",
    "NotificationCategory",
    "NotificationCreate",
    "NotificationPublic",
    "NotificationRecord",
    "NotificationSeverity",
    "PredictionBundleResponse",
    "PredictionFeatures",
    "PredictionRecord",
    "RegisterRequest",
    "SimulateTrafficRequest",
    "TokenResponse",
    "TrafficLocationCreate",
    "TrafficLocationRecord",
    "TrafficLocationStatus",
    "TrafficLocationUpdate",
    "TrafficReadingCreate",
    "TrafficReadingRecord",
    "UserPublic",
    "UserRecord",
    "UserRole",
    "WeatherCondition",
]
