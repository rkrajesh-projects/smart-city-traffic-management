"""Rule-based traffic congestion calculations, simulated telemetry, and trend statistics."""

from __future__ import annotations

from datetime import datetime, timezone
import random
from typing import Dict, List, Optional

from app.config import Settings, get_settings
from app.schemas import (
    CongestionLevel,
    CongestionRulesConfig,
    DashboardSummary,
    LocationCongestionStats,
    TrafficLocationRecord,
    TrafficLocationStatus,
    TrafficReadingCreate,
    TrafficReadingRecord,
    TrafficTrendPoint,
    TrafficTrendsResponse,
    WeatherCondition,
)
from app.services.notification_service import create_notification
from app.storage.repositories import StorageRegistry


def get_rules_config(settings: Optional[Settings] = None) -> CongestionRulesConfig:
    """Return active rule-based congestion formula and configurable thresholds."""
    cfg = settings or get_settings()
    low_max = cfg.congestion_low_max_pct
    med_max = cfg.congestion_medium_max_pct
    return CongestionRulesConfig(
        formula="congestion_pct = min(100, round((vehicle_count / road_capacity) * 100, 2))",
        low_max_pct=low_max,
        medium_max_pct=med_max,
        labels={
            "Low": f"< {low_max:.0f}%",
            "Medium": f"{low_max:.0f}% - {med_max - 0.1:.1f}%",
            "High": f">= {med_max:.0f}%",
        },
    )


def classify_congestion(
    congestion_pct: float,
    low_max_pct: float = 40.0,
    medium_max_pct: float = 70.0,
) -> CongestionLevel:
    """Classify congestion percentage into Low, Medium, or High using configurable thresholds."""
    if congestion_pct < low_max_pct:
        return "Low"
    if congestion_pct < medium_max_pct:
        return "Medium"
    return "High"


def compute_congestion_pct(vehicle_count: int, road_capacity: int) -> float:
    """Calculate congestion percentage directly from vehicle count and road capacity."""
    ratio = (vehicle_count / max(road_capacity, 1)) * 100.0
    return round(max(0.0, min(100.0, ratio)), 2)


def record_traffic_reading(
    storage: StorageRegistry,
    location: TrafficLocationRecord,
    payload: TrafficReadingCreate,
    settings: Optional[Settings] = None,
) -> TrafficReadingRecord:
    """Calculate rule-based congestion, persist reading, and emit alert when High."""
    cfg = settings or get_settings()
    congestion_pct = compute_congestion_pct(
        vehicle_count=payload.vehicle_count,
        road_capacity=location.road_capacity,
    )
    level = classify_congestion(
        congestion_pct,
        low_max_pct=cfg.congestion_low_max_pct,
        medium_max_pct=cfg.congestion_medium_max_pct,
    )
    reading = TrafficReadingRecord(
        location_id=location.id,
        vehicle_count=payload.vehicle_count,
        avg_speed_kmh=round(payload.avg_speed_kmh, 2),
        congestion_pct=congestion_pct,
        congestion_level=level,
        weather_condition=payload.weather_condition,
        data_source=payload.data_source,
    )
    saved = storage.traffic_data.append(reading)
    if level == "High":
        create_notification(
            storage,
            category="high_congestion",
            severity="warning",
            title=f"High Congestion: {location.name}",
            message=(
                f"Simulated telemetry shows {congestion_pct:.1f}% congestion "
                f"({payload.vehicle_count}/{location.road_capacity} capacity, "
                f"avg {payload.avg_speed_kmh:.1f} km/h)."
            ),
        )
    return saved


def simulate_corridor_readings(
    storage: StorageRegistry,
    *,
    location_id: Optional[str] = None,
    weather_condition: Optional[WeatherCondition] = None,
    hour_override: Optional[int] = None,
    settings: Optional[Settings] = None,
) -> List[TrafficReadingRecord]:
    """Generate realistic simulated corridor readings for one or all active locations."""
    locations = storage.locations.list_all()
    if location_id:
        targets = [loc for loc in locations if loc.id == location_id and loc.is_active]
    else:
        targets = [loc for loc in locations if loc.is_active]

    if not targets:
        return []

    hour = (
        hour_override
        if hour_override is not None
        else datetime.now(timezone.utc).astimezone().hour
    )
    is_peak = (8 <= hour <= 11) or (17 <= hour <= 21)
    weather = weather_condition or random.choice(
        ["Clear", "Clear", "Cloudy", "Rain", "Heavy Rain"]
    )
    weather_penalty = {
        "Clear": 1.0,
        "Cloudy": 1.05,
        "Rain": 1.18,
        "Heavy Rain": 1.32,
        "Fog": 1.15,
    }[weather]

    created: List[TrafficReadingRecord] = []
    for loc in targets:
        base_load = random.uniform(0.55, 0.92) if is_peak else random.uniform(0.22, 0.58)
        load_factor = min(1.05, base_load * weather_penalty)
        vehicle_count = int(loc.road_capacity * load_factor)
        speed_factor = max(0.22, 1.05 - load_factor * 0.78)
        avg_speed = round(max(8.0, loc.speed_limit_kmh * speed_factor), 2)

        reading = record_traffic_reading(
            storage,
            loc,
            TrafficReadingCreate(
                location_id=loc.id,
                vehicle_count=vehicle_count,
                avg_speed_kmh=avg_speed,
                weather_condition=weather,
                data_source="simulated",
            ),
            settings=settings,
        )
        created.append(reading)
    return created


def build_location_statuses(storage: StorageRegistry) -> List[TrafficLocationStatus]:
    """Return all locations paired with their latest reading and active incident count."""
    locations = storage.locations.list_all()
    readings = storage.traffic_data.list_all()
    incidents = storage.incidents.list_all()

    latest_by_loc: Dict[str, TrafficReadingRecord] = {}
    for reading in readings:
        current = latest_by_loc.get(reading.location_id)
        if current is None or reading.recorded_at >= current.recorded_at:
            latest_by_loc[reading.location_id] = reading

    active_inc_counts: Dict[str, int] = {}
    for inc in incidents:
        if inc.status != "Resolved":
            active_inc_counts[inc.location_id] = active_inc_counts.get(inc.location_id, 0) + 1

    return [
        TrafficLocationStatus(
            location=loc,
            latest_reading=latest_by_loc.get(loc.id),
            active_incidents=active_inc_counts.get(loc.id, 0),
        )
        for loc in locations
    ]


def build_dashboard_summary(
    storage: StorageRegistry,
    settings: Optional[Settings] = None,
) -> DashboardSummary:
    """Compute real-time dashboard KPIs directly from JSON storage."""
    cfg = settings or get_settings()
    statuses = build_location_statuses(storage)
    incidents = storage.incidents.list_all()

    total_vehicles = 0
    congestion_scores: List[float] = []
    breakdown = {"Low": 0, "Medium": 0, "High": 0}

    for entry in statuses:
        if entry.latest_reading is not None:
            total_vehicles += entry.latest_reading.vehicle_count
            congestion_scores.append(entry.latest_reading.congestion_pct)
            breakdown[entry.latest_reading.congestion_level] += 1

    avg_congestion = (
        round(sum(congestion_scores) / len(congestion_scores), 2)
        if congestion_scores
        else 0.0
    )
    active_incidents = sum(1 for inc in incidents if inc.status != "Resolved")
    resolved_incidents = sum(1 for inc in incidents if inc.status == "Resolved")

    return DashboardSummary(
        total_vehicles_monitored=total_vehicles,
        average_congestion_pct=avg_congestion,
        overall_congestion_level=classify_congestion(
            avg_congestion,
            low_max_pct=cfg.congestion_low_max_pct,
            medium_max_pct=cfg.congestion_medium_max_pct,
        ),
        active_incidents=active_incidents,
        resolved_incidents=resolved_incidents,
        total_locations=len(statuses),
        data_source_label="Simulated Corridor Telemetry",
        congestion_breakdown=breakdown,
        rules=get_rules_config(cfg),
        location_conditions=statuses,
    )


def build_traffic_trends(
    storage: StorageRegistry,
    *,
    location_id: Optional[str] = None,
    limit: int = 80,
    settings: Optional[Settings] = None,
) -> TrafficTrendsResponse:
    """Aggregate historical traffic readings and location-wise congestion statistics."""
    cfg = settings or get_settings()
    locations = storage.locations.list_all()
    loc_by_id = {loc.id: loc for loc in locations}
    readings = storage.traffic_data.list_all()

    grouped: Dict[str, List[TrafficReadingRecord]] = {loc.id: [] for loc in locations}
    for r in readings:
        if r.location_id in grouped:
            grouped[r.location_id].append(r)

    location_stats: List[LocationCongestionStats] = []
    for loc in locations:
        loc_readings = sorted(grouped.get(loc.id, []), key=lambda item: item.recorded_at)
        if loc_readings:
            pcts = [r.congestion_pct for r in loc_readings]
            speeds = [r.avg_speed_kmh for r in loc_readings]
            latest = loc_readings[-1]
            location_stats.append(
                LocationCongestionStats(
                    location_id=loc.id,
                    location_code=loc.code,
                    location_name=loc.name,
                    zone=loc.zone,
                    road_capacity=loc.road_capacity,
                    readings_count=len(loc_readings),
                    avg_congestion_pct=round(sum(pcts) / len(pcts), 2),
                    min_congestion_pct=round(min(pcts), 2),
                    max_congestion_pct=round(max(pcts), 2),
                    avg_speed_kmh=round(sum(speeds) / len(speeds), 2),
                    high_congestion_events=sum(
                        1 for r in loc_readings if r.congestion_level == "High"
                    ),
                    latest_congestion_pct=latest.congestion_pct,
                    latest_level=latest.congestion_level,
                )
            )
        else:
            location_stats.append(
                LocationCongestionStats(
                    location_id=loc.id,
                    location_code=loc.code,
                    location_name=loc.name,
                    zone=loc.zone,
                    road_capacity=loc.road_capacity,
                    readings_count=0,
                    avg_congestion_pct=0.0,
                    min_congestion_pct=0.0,
                    max_congestion_pct=0.0,
                    avg_speed_kmh=0.0,
                    high_congestion_events=0,
                    latest_congestion_pct=None,
                    latest_level=None,
                )
            )

    filtered_readings = [
        r
        for r in readings
        if r.location_id in loc_by_id and (not location_id or r.location_id == location_id)
    ]
    filtered_readings.sort(key=lambda r: r.recorded_at, reverse=True)
    selected = list(reversed(filtered_readings[:limit]))

    history = [
        TrafficTrendPoint(
            id=r.id,
            location_id=r.location_id,
            location_code=loc_by_id[r.location_id].code,
            location_name=loc_by_id[r.location_id].name,
            vehicle_count=r.vehicle_count,
            avg_speed_kmh=r.avg_speed_kmh,
            congestion_pct=r.congestion_pct,
            congestion_level=r.congestion_level,
            weather_condition=r.weather_condition,
            data_source=r.data_source,
            recorded_at=r.recorded_at,
        )
        for r in selected
    ]

    return TrafficTrendsResponse(
        rules=get_rules_config(cfg),
        location_stats=location_stats,
        history=history,
    )
