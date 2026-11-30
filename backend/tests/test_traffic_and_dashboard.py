"""Traffic locations CRUD, monitoring, simulation, and dashboard summary tests."""

from fastapi.testclient import TestClient


def test_seeded_chennai_locations_and_filters(
    client: TestClient, user_headers: dict[str, str]
) -> None:
    resp = client.get("/api/v1/traffic/locations", headers=user_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 8
    assert all(entry["latest_reading"]["data_source"] == "simulated" for entry in data)

    filtered = client.get(
        "/api/v1/traffic/locations",
        params={"search": "Guindy"},
        headers=user_headers,
    )
    assert filtered.status_code == 200
    assert len(filtered.json()) == 1
    assert filtered.json()[0]["location"]["code"] == "CHN-ANNA"


def test_traffic_location_crud_lifecycle(
    client: TestClient, admin_headers: dict[str, str], user_headers: dict[str, str]
) -> None:
    create_resp = client.post(
        "/api/v1/traffic/locations",
        json={
            "code": "CHN-SHOL",
            "name": "Sholinganallur OMR Junction",
            "zone": "IT Corridor",
            "latitude": 12.901,
            "longitude": 80.2279,
            "road_capacity": 2500,
            "speed_limit_kmh": 60.0,
        },
        headers=admin_headers,
    )
    assert create_resp.status_code == 201
    loc_id = create_resp.json()["id"]

    # Duplicate code -> 409
    dup_resp = client.post(
        "/api/v1/traffic/locations",
        json={
            "code": "CHN-SHOL",
            "name": "Duplicate",
            "zone": "IT Corridor",
            "latitude": 12.901,
            "longitude": 80.2279,
            "road_capacity": 2500,
            "speed_limit_kmh": 60.0,
        },
        headers=admin_headers,
    )
    assert dup_resp.status_code == 409

    # Get single
    get_resp = client.get(f"/api/v1/traffic/locations/{loc_id}", headers=user_headers)
    assert get_resp.status_code == 200
    assert get_resp.json()["location"]["code"] == "CHN-SHOL"

    # Update
    patch_resp = client.patch(
        f"/api/v1/traffic/locations/{loc_id}",
        json={"road_capacity": 2800},
        headers=admin_headers,
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["road_capacity"] == 2800

    # Delete
    del_resp = client.delete(f"/api/v1/traffic/locations/{loc_id}", headers=admin_headers)
    assert del_resp.status_code == 204

    missing = client.get(f"/api/v1/traffic/locations/{loc_id}", headers=user_headers)
    assert missing.status_code == 404


def test_simulate_readings_and_dashboard_updates_from_storage(
    client: TestClient, admin_headers: dict[str, str], user_headers: dict[str, str]
) -> None:
    dash_before = client.get("/api/v1/dashboard/summary", headers=user_headers)
    assert dash_before.status_code == 200
    before = dash_before.json()
    assert before["total_locations"] == 8
    assert before["data_source_label"] == "Simulated Corridor Telemetry"
    assert before["total_vehicles_monitored"] > 0

    # Simulate peak hour Heavy Rain readings for all corridors
    sim = client.post(
        "/api/v1/traffic/simulate",
        json={"weather_condition": "Heavy Rain", "hour_override": 18},
        headers=admin_headers,
    )
    assert sim.status_code == 201
    assert len(sim.json()) == 8

    readings = client.get("/api/v1/traffic/readings", params={"limit": 10}, headers=user_headers)
    assert readings.status_code == 200
    assert len(readings.json()) == 10

    # Admin ingests an explicit high-congestion reading -> emits high_congestion notification
    locations = client.get("/api/v1/traffic/locations", headers=user_headers).json()
    loc_id = locations[0]["location"]["id"]
    capacity = locations[0]["location"]["road_capacity"]
    high_reading = client.post(
        "/api/v1/traffic/readings",
        json={
            "location_id": loc_id,
            "vehicle_count": int(capacity * 1.1),
            "avg_speed_kmh": 10.0,
            "weather_condition": "Heavy Rain",
            "data_source": "simulated",
        },
        headers=admin_headers,
    )
    assert high_reading.status_code == 201
    assert high_reading.json()["congestion_level"] == "High"

    notes = client.get("/api/v1/notifications", headers=user_headers).json()
    assert any(n["category"] == "high_congestion" for n in notes)
