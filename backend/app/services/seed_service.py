"""Idempotent Chennai demo dataset seeding for JSON storage."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.config import Settings
from app.schemas import (
    IncidentRecord,
    NotificationRecord,
    PredictionRecord,
    TrafficLocationRecord,
    TrafficReadingRecord,
    UserRecord,
)
from app.security import hash_password
from app.services.traffic_service import classify_congestion, compute_congestion_pct
from app.storage.repositories import StorageRegistry


CHENNAI_LOCATIONS = [
    {
        "code": "CHN-ANNA",
        "name": "Anna Salai - Guindy Flyover",
        "zone": "South-Central",
        "latitude": 13.0067,
        "longitude": 80.2206,
        "road_capacity": 2400,
        "speed_limit_kmh": 60.0,
    },
    {
        "code": "CHN-OMR",
        "name": "OMR - Tidel Park / Taramani",
        "zone": "IT Corridor",
        "latitude": 12.9896,
        "longitude": 80.2496,
        "road_capacity": 2200,
        "speed_limit_kmh": 60.0,
    },
    {
        "code": "CHN-KOY",
        "name": "Koyambedu CMBT Junction",
        "zone": "West",
        "latitude": 13.0694,
        "longitude": 80.1948,
        "road_capacity": 2600,
        "speed_limit_kmh": 50.0,
    },
    {
        "code": "CHN-VEL",
        "name": "Velachery Vijayanagar Junction",
        "zone": "South",
        "latitude": 12.9756,
        "longitude": 80.2207,
        "road_capacity": 1800,
        "speed_limit_kmh": 50.0,
    },
    {
        "code": "CHN-ADY",
        "name": "Adyar Madhya Kailash",
        "zone": "South-East",
        "latitude": 13.0063,
        "longitude": 80.2465,
        "road_capacity": 2000,
        "speed_limit_kmh": 50.0,
    },
    {
        "code": "CHN-POR",
        "name": "Porur Toll & Mount-Poonamallee Rd",
        "zone": "South-West",
        "latitude": 13.0382,
        "longitude": 80.1565,
        "road_capacity": 2100,
        "speed_limit_kmh": 60.0,
    },
    {
        "code": "CHN-PAR",
        "name": "Parrys Corner / Broadway",
        "zone": "North-Central",
        "latitude": 13.0902,
        "longitude": 80.2865,
        "road_capacity": 1700,
        "speed_limit_kmh": 40.0,
    },
    {
        "code": "CHN-TAM",
        "name": "Tambaram Sanatorium - GST Road",
        "zone": "Outer South",
        "latitude": 12.9367,
        "longitude": 80.1286,
        "road_capacity": 2300,
        "speed_limit_kmh": 65.0,
    },
]

# Sample simulated readings indexed by corridor code: (vehicle_count, avg_speed_kmh, weather)
_INITIAL_READINGS = {
    "CHN-ANNA": (2050, 21.5, "Clear"),
    "CHN-OMR": (1720, 28.0, "Cloudy"),
    "CHN-KOY": (2350, 16.0, "Clear"),
    "CHN-VEL": (1320, 26.5, "Rain"),
    "CHN-ADY": (1080, 36.0, "Clear"),
    "CHN-POR": (1590, 31.0, "Cloudy"),
    "CHN-PAR": (1490, 14.5, "Clear"),
    "CHN-TAM": (1150, 46.0, "Clear"),
}


def seed_initial_data(storage: StorageRegistry, settings: Settings) -> None:
    """Populate initial Chennai demonstration records into JSON files if empty."""
    storage.ensure_all_files()
    now = datetime.now(timezone.utc)

    # 1. Seed bootstrap accounts only when explicitly configured via env vars
    if storage.users.count() == 0:
        seed_users = []
        if settings.initial_admin_password and not settings.initial_admin_password.startswith(
            "CHANGE_ME"
        ):
            seed_users.append(
                UserRecord(
                    full_name="Chennai Traffic Admin",
                    email=settings.initial_admin_email,
                    hashed_password=hash_password(settings.initial_admin_password),
                    role="admin",
                )
            )
        if settings.initial_operator_password and not settings.initial_operator_password.startswith(
            "CHANGE_ME"
        ):
            seed_users.append(
                UserRecord(
                    full_name="Chennai Traffic Operator",
                    email=settings.initial_operator_email,
                    hashed_password=hash_password(settings.initial_operator_password),
                    role="user",
                )
            )
        if seed_users:
            storage.users.replace_all(seed_users)

    # 2. Seed Chennai traffic locations
    if storage.locations.count() == 0:
        locations = [TrafficLocationRecord(**item) for item in CHENNAI_LOCATIONS]
        storage.locations.replace_all(locations)
    else:
        locations = storage.locations.list_all()

    loc_by_code = {loc.code: loc for loc in locations}

    # 3. Seed initial simulated traffic readings
    if storage.traffic_data.count() == 0 and loc_by_code:
        readings = []
        for idx, (code, (vehicles, speed, weather)) in enumerate(_INITIAL_READINGS.items()):
            loc = loc_by_code.get(code)
            if not loc:
                continue
            pct = compute_congestion_pct(
                vehicle_count=vehicles,
                road_capacity=loc.road_capacity,
                avg_speed_kmh=speed,
                speed_limit_kmh=loc.speed_limit_kmh,
            )
            readings.append(
                TrafficReadingRecord(
                    location_id=loc.id,
                    vehicle_count=vehicles,
                    avg_speed_kmh=speed,
                    congestion_pct=pct,
                    congestion_level=classify_congestion(pct),
                    weather_condition=weather,
                    data_source="simulated",
                    recorded_at=now - timedelta(minutes=5 * (len(_INITIAL_READINGS) - idx)),
                )
            )
        storage.traffic_data.replace_all(readings)

    # 4. Seed sample Chennai incidents
    if storage.incidents.count() == 0 and loc_by_code:
        sample_incidents = [
            (
                "INC-CHN-1001",
                "CHN-KOY",
                "Road Accident",
                "Critical",
                "In Progress",
                "Multi-vehicle minor collision near Koyambedu flyover ramp slowing inbound buses.",
                None,
                now - timedelta(hours=2),
                None,
            ),
            (
                "INC-CHN-1002",
                "CHN-OMR",
                "Traffic Signal Failure",
                "High",
                "Under Investigation",
                "Adaptive traffic controller offline at Tidel Park signal; manual traffic police deployed.",
                None,
                now - timedelta(hours=1, minutes=15),
                None,
            ),
            (
                "INC-CHN-1003",
                "CHN-VEL",
                "Road Construction",
                "Medium",
                "Reported",
                "Stormwater drain utility repair occupying one southbound lane near Vijayanagar.",
                None,
                now - timedelta(minutes=35),
                None,
            ),
            (
                "INC-CHN-1004",
                "CHN-ADY",
                "Vehicle Breakdown",
                "Low",
                "Resolved",
                "Stalled goods carrier near Madhya Kailash cleared by recovery crane.",
                "Vehicle towed to service bay; all lanes reopened.",
                now - timedelta(hours=5),
                now - timedelta(hours=3, minutes=40),
            ),
        ]
        incident_records = []
        for (
            code,
            loc_code,
            inc_type,
            severity,
            inc_status,
            desc,
            res_note,
            reported_at,
            resolved_at,
        ) in sample_incidents:
            loc = loc_by_code.get(loc_code)
            if not loc:
                continue
            incident_records.append(
                IncidentRecord(
                    incident_code=code,
                    location_id=loc.id,
                    location_name=loc.name,
                    reported_by_id="system-seed",
                    reported_by_name="Traffic Control Demo Seed",
                    incident_type=inc_type,
                    severity=severity,
                    status=inc_status,
                    description=desc,
                    resolution_note=res_note,
                    reported_at=reported_at,
                    updated_at=resolved_at or reported_at,
                    resolved_at=resolved_at,
                )
            )
        storage.incidents.replace_all(incident_records)

    # 5. Seed initial notifications
    if storage.notifications.count() == 0:
        storage.notifications.replace_all(
            [
                NotificationRecord(
                    user_id=None,
                    category="critical_incident",
                    severity="critical",
                    title="Critical Incident: Koyambedu CMBT Junction",
                    message="INC-CHN-1001 (Road Accident) is In Progress near Koyambedu flyover ramp.",
                    created_at=now - timedelta(hours=2),
                ),
                NotificationRecord(
                    user_id=None,
                    category="high_congestion",
                    severity="warning",
                    title="High Congestion: Anna Salai - Guindy Flyover",
                    message="Simulated telemetry indicates peak-hour congestion above 75%.",
                    created_at=now - timedelta(minutes=25),
                ),
            ]
        )

    # 6. Seed initial prediction history records
    if storage.prediction_history.count() == 0 and loc_by_code:
        guindy = loc_by_code.get("CHN-ANNA")
        if guindy:
            storage.prediction_history.replace_all(
                [
                    PredictionRecord(
                        location_id=guindy.id,
                        location_name=guindy.name,
                        horizon_minutes=horizon,
                        predicted_level="High",
                        predicted_congestion_pct=pct,
                        confidence_score=conf,
                        input_features={
                            "location_id": guindy.id,
                            "hour": 18,
                            "day_of_week": 0,
                            "vehicle_count": 2050,
                            "avg_speed_kmh": 21.5,
                            "historical_congestion": 74.0,
                            "weather_condition": "Clear",
                        },
                        model_version="baseline-heuristic-v0",
                        is_baseline_fallback=True,
                        created_at=now - timedelta(minutes=10),
                    )
                    for horizon, pct, conf in ((15, 76.4, 0.78), (30, 77.9, 0.71), (60, 79.5, 0.64))
                ]
            )
