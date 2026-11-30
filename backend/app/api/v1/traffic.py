"""Traffic locations CRUD and rule-based traffic monitoring endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.config import Settings, get_settings
from app.schemas import (
    CongestionRulesConfig,
    SimulateTrafficRequest,
    TrafficLocationCreate,
    TrafficLocationRecord,
    TrafficLocationStatus,
    TrafficLocationUpdate,
    TrafficReadingCreate,
    TrafficReadingRecord,
    TrafficTrendsResponse,
    UserRecord,
)
from app.security import get_current_user, require_admin
from app.services.traffic_service import (
    build_location_statuses,
    build_traffic_trends,
    get_rules_config,
    record_traffic_reading,
    simulate_corridor_readings,
)
from app.storage.repositories import StorageRegistry, get_storage_registry


router = APIRouter(prefix="/traffic", tags=["Traffic Monitoring"])


@router.get(
    "/rules",
    response_model=CongestionRulesConfig,
    summary="Get active rule-based congestion formula and thresholds",
)
def get_traffic_rules(
    _: UserRecord = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> CongestionRulesConfig:
    """Return configured Low / Medium / High congestion thresholds."""
    return get_rules_config(settings)


@router.get(
    "/trends",
    response_model=TrafficTrendsResponse,
    summary="Get historical traffic readings and location-wise congestion statistics",
)
def get_traffic_trends(
    location_id: Optional[str] = Query(default=None),
    limit: int = Query(default=80, ge=1, le=500),
    _: UserRecord = Depends(get_current_user),
    storage: StorageRegistry = Depends(get_storage_registry),
    settings: Settings = Depends(get_settings),
) -> TrafficTrendsResponse:
    """Return rule thresholds, per-location statistics, and historical readings."""
    return build_traffic_trends(
        storage,
        location_id=location_id,
        limit=limit,
        settings=settings,
    )


@router.get(
    "/locations",
    response_model=List[TrafficLocationStatus],
    summary="List traffic locations with latest simulated reading and active incident count",
)
def list_locations(
    zone: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    _: UserRecord = Depends(get_current_user),
    storage: StorageRegistry = Depends(get_storage_registry),
) -> List[TrafficLocationStatus]:
    """Return corridor statuses optionally filtered by zone or search keyword."""
    statuses = build_location_statuses(storage)
    if zone:
        zone_lower = zone.strip().lower()
        statuses = [s for s in statuses if s.location.zone.lower() == zone_lower]
    if search:
        term = search.strip().lower()
        statuses = [
            s
            for s in statuses
            if term in s.location.name.lower()
            or term in s.location.code.lower()
            or term in s.location.zone.lower()
        ]
    return statuses


@router.get(
    "/locations/{location_id}",
    response_model=TrafficLocationStatus,
    summary="Get a single traffic location and its latest status",
)
def get_location(
    location_id: str,
    _: UserRecord = Depends(get_current_user),
    storage: StorageRegistry = Depends(get_storage_registry),
) -> TrafficLocationStatus:
    """Return location details by ID or raise 404."""
    for entry in build_location_statuses(storage):
        if entry.location.id == location_id:
            return entry
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"Traffic location '{location_id}' not found.",
    )


@router.post(
    "/locations",
    response_model=TrafficLocationRecord,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new traffic monitoring location (Admin only)",
)
def create_location(
    payload: TrafficLocationCreate,
    _: UserRecord = Depends(require_admin),
    storage: StorageRegistry = Depends(get_storage_registry),
) -> TrafficLocationRecord:
    """Atomically create a new traffic corridor if `code` is unique."""
    normalized_code = payload.code.strip().upper()

    def _insert_if_unique(
        items: list[TrafficLocationRecord],
    ) -> tuple[list[TrafficLocationRecord], TrafficLocationRecord | None]:
        for existing in items:
            if existing.code.upper() == normalized_code:
                return items, None
        record = TrafficLocationRecord(
            code=normalized_code,
            name=payload.name.strip(),
            zone=payload.zone.strip(),
            latitude=payload.latitude,
            longitude=payload.longitude,
            road_capacity=payload.road_capacity,
            speed_limit_kmh=payload.speed_limit_kmh,
        )
        items.append(record)
        return items, record

    created = storage.locations.transaction(_insert_if_unique)
    if created is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Traffic location code '{normalized_code}' already exists.",
        )
    return created


@router.patch(
    "/locations/{location_id}",
    response_model=TrafficLocationRecord,
    summary="Update an existing traffic location (Admin only)",
)
def update_location(
    location_id: str,
    payload: TrafficLocationUpdate,
    _: UserRecord = Depends(require_admin),
    storage: StorageRegistry = Depends(get_storage_registry),
) -> TrafficLocationRecord:
    """Update fields of a traffic corridor."""
    updates = payload.model_dump(exclude_unset=True)
    updated = storage.locations.update_by_id(
        location_id,
        lambda existing: existing.model_copy(update=updates),
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Traffic location '{location_id}' not found.",
        )
    return updated


@router.delete(
    "/locations/{location_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a traffic location (Admin only)",
)
def delete_location(
    location_id: str,
    _: UserRecord = Depends(require_admin),
    storage: StorageRegistry = Depends(get_storage_registry),
) -> None:
    """Remove a traffic location from traffic_locations.json."""
    deleted = storage.locations.delete_by_id(location_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Traffic location '{location_id}' not found.",
        )


@router.get(
    "/readings",
    response_model=List[TrafficReadingRecord],
    summary="List traffic telemetry readings",
)
def list_readings(
    location_id: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
    _: UserRecord = Depends(get_current_user),
    storage: StorageRegistry = Depends(get_storage_registry),
) -> List[TrafficReadingRecord]:
    """Return simulated traffic readings sorted newest-first."""
    readings = storage.traffic_data.list_all()
    if location_id:
        readings = [r for r in readings if r.location_id == location_id]
    readings.sort(key=lambda r: r.recorded_at, reverse=True)
    return readings[:limit]


@router.post(
    "/readings",
    response_model=TrafficReadingRecord,
    status_code=status.HTTP_201_CREATED,
    summary="Record a traffic telemetry reading (Admin only)",
)
def create_reading(
    payload: TrafficReadingCreate,
    _: UserRecord = Depends(require_admin),
    storage: StorageRegistry = Depends(get_storage_registry),
    settings: Settings = Depends(get_settings),
) -> TrafficReadingRecord:
    """Ingest a traffic reading and classify congestion using rule thresholds."""
    location = storage.locations.get_by_id(payload.location_id)
    if location is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Traffic location '{payload.location_id}' not found.",
        )
    return record_traffic_reading(storage, location, payload, settings=settings)


@router.post(
    "/simulate",
    response_model=List[TrafficReadingRecord],
    status_code=status.HTTP_201_CREATED,
    summary="Generate simulated corridor traffic readings (Admin only)",
)
def simulate_readings(
    payload: SimulateTrafficRequest = SimulateTrafficRequest(),
    _: UserRecord = Depends(require_admin),
    storage: StorageRegistry = Depends(get_storage_registry),
    settings: Settings = Depends(get_settings),
) -> List[TrafficReadingRecord]:
    """Generate simulated traffic readings for one or all active corridors."""
    if payload.location_id and storage.locations.get_by_id(payload.location_id) is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Traffic location '{payload.location_id}' not found.",
        )
    return simulate_corridor_readings(
        storage,
        location_id=payload.location_id,
        weather_condition=payload.weather_condition,
        hour_override=payload.hour_override,
        settings=settings,
    )
