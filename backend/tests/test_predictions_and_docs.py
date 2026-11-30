"""Prediction endpoints, honest model metrics, health, Prometheus, and Swagger tests."""

from fastapi.testclient import TestClient


def test_prediction_horizons_history_and_honest_metrics(
    client: TestClient, user_headers: dict[str, str]
) -> None:
    locations = client.get("/api/v1/traffic/locations", headers=user_headers).json()
    loc_id = locations[0]["location"]["id"]

    pred = client.post(
        "/api/v1/predictions/predict",
        json={
            "location_id": loc_id,
            "hour": 18,
            "day_of_week": 2,
            "vehicle_count": 2100,
            "avg_speed_kmh": 19.5,
            "historical_congestion": 75.0,
            "weather_condition": "Rain",
        },
        headers=user_headers,
    )
    assert pred.status_code == 201
    bundle = pred.json()
    assert bundle["is_baseline_fallback"] is True
    assert [f["horizon_minutes"] for f in bundle["forecasts"]] == [15, 30, 60]

    history = client.get(
        "/api/v1/predictions/history",
        params={"location_id": loc_id, "limit": 10},
        headers=user_headers,
    )
    assert history.status_code == 200
    assert len(history.json()) >= 3

    metrics = client.get("/api/v1/predictions/metrics", headers=user_headers)
    assert metrics.status_code == 200
    assert metrics.json()["model_trained"] is False
    assert metrics.json()["metrics"] is None


def test_health_swagger_and_prometheus_metrics(client: TestClient) -> None:
    root_health = client.get("/health")
    assert root_health.status_code == 200
    assert root_health.json()["status"] == "healthy"
    assert root_health.json()["storage_backend"] == "json_files"
    assert len(root_health.json()["collections"]) == 6

    v1_health = client.get("/api/v1/health")
    assert v1_health.status_code == 200
    assert v1_health.json()["collections"]["traffic_locations"] == 8

    swagger = client.get("/docs")
    assert swagger.status_code == 200

    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    assert "/api/v1/incidents" in openapi.json()["paths"]

    prom = client.get("/metrics")
    assert prom.status_code == 200
    assert "smart_traffic_http_requests_total" in prom.text
