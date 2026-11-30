"""Traffic calculations, simulated telemetry generation, and dashboard aggregation."""

from __future__ import annotations

from datetime import datetime, timezone
import random
from typing import Dict, List, Optional

from app.schemas import (
    CongestionLevel,
    DashboardSummary,
    TrafficLocationRecord,
    TrafficLocationStatus,
    TrafficReadingCreate,
    TrafficReadingRecord,
    WeatherCondition,
)
from app.services.notification_service import create_notification
from app.storage.repositories import StorageRegistry


def classify_congestion(congestion_pct: float) -> CongestionLevel:
    """Map congestion percentage (0-100) to Low / Medium / High."""
    if congestion_pct < 40.0:
        return "Low"
    if congestion_pct < 70.0:
        return "Medium"
    return "High"


def compute_congestion_pct(
    vehicle_count: int,
    road_capacity: int,
    avg_speed_kmh: float,
    speed_limit_kmh: float,
) -> float:
    """Compute congestion percentage combining volume-to-capacity and speed drop."""
    volume_ratio = min(vehicle_count / max(road_capacity, 1), 1.25)
    speed_drop_ratio = max(0.0, 1.0 - (avg_speed_kmh / max(speed_limit_kmh, 1.0)))
    score = (0.65 * min(volume_ratio, 1.0) + 0.35 * min(speed_drop_ratio, 1.0)) * 100.0
    return round(max(0.0, min(100.0, score)), 2)


def record_traffic_reading(
    storage: StorageRegistry,
    location: TrafficLocationRecord,
    payload: TrafficReadingCreate,
) -> TrafficReadingRecord:
    """Validate, compute congestion metrics, persist reading, and emit alert if High."""
    congestion_pct = compute_congestion_pct(
        vehicle_count=payload.vehicle_count,
        road_capacity=location.road_capacity,
        avg_speed_kmh=payload.avg_speed_kmh,
        speed_limit_kmh=location.speed_limit_kmh,
    )
    level = classify_congestion(congestion_pct)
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
                f"({payload.vehicle_count} vehicles, avg {payload.avg_speed_kmh:.1f} km/h)."
            ),
        )
    return saved


def simulate_corridor_readings(
    storage: StorageRegistry,
    *,
    location_id: Optional[str] = None,
    weather_condition: Optional[WeatherCondition] = None,
    hour_override: Optional[int] = None,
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
    weather_penalty = {"Clear": 1.0, "Cloudy": 1.05, "Rain": 1.18, "Heavy Rain": 1.32, "Fog": 1.15}[weather]

    created: List[TrafficReadingRecord] = []
    for loc in targets:
        base_load = random.uniform(0.62, 0.96) if is_peak else random.uniform(0.22, 0.60)
        load_factor = min(1.08, base_load * weather_penalty)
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


def build_dashboard_summary(storage: StorageRegistry) -> DashboardSummary:
    """Compute real-time dashboard KPIs directly from JSON storage."""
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
        overall_congestion_level=classify_congestion(avg_congestion),
        active_incidents=active_incidents,
        resolved_incidents=resolved_incidents,
        total_locations=len(statuses),
        data_source_label="Simulated Corridor Telemetry",
        congestion_breakdown=breakdown,
        location_conditions=statuses,
    )
