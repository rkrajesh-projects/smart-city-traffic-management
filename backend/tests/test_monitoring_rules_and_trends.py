"""Rule-based congestion calculation, trends, health, Swagger, and Prometheus tests."""

from pathlib import Path

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.schemas import UserRecord
from app.security import create_access_token, hash_password
from app.services.traffic_service import classify_congestion, compute_congestion_pct
from app.storage.repositories import get_storage_registry


def test_rule_based_formula_and_configurable_thresholds() -> None:
    assert compute_congestion_pct(vehicle_count=500, road_capacity=2000) == 25.0
    assert compute_congestion_pct(vehicle_count=1500, road_capacity=2000) == 75.0
    assert compute_congestion_pct(vehicle_count=2500, road_capacity=2000) == 100.0

    # Default thresholds (<40 Low, 40-69.9 Medium, >=70 High)
    assert classify_congestion(39.9) == "Low"
    assert classify_congestion(40.0) == "Medium"
    assert classify_congestion(69.9) == "Medium"
    assert classify_congestion(70.0) == "High"

    # Custom configurable thresholds (<30 Low, 30-59.9 Medium, >=60 High)
    assert classify_congestion(35.0, low_max_pct=30.0, medium_max_pct=60.0) == "Medium"
    assert classify_congestion(62.0, low_max_pct=30.0, medium_max_pct=60.0) == "High"


def test_rules_and_trends_endpoints_with_custom_thresholds(tmp_path: Path) -> None:
    custom_settings = Settings(
        app_env="testing",
        data_dir=tmp_path / "custom_data",
        jwt_secret_key="test-only-jwt-secret-key-at-least-32-chars",
        congestion_low_max_pct=35.0,
        congestion_medium_max_pct=65.0,
    )
    app = create_app(settings_override=custom_settings)
    with TestClient(app) as client:
        storage = get_storage_registry(custom_settings.data_dir)
        user = storage.users.append(
            UserRecord(
                full_name="Rules Tester",
                email="rules.tester@example.com",
                hashed_password=hash_password("Pass!1234"),
                role="user",
            )
        )
        token, _ = create_access_token(user, settings=custom_settings)
        headers = {"Authorization": f"Bearer {token}"}

        rules_resp = client.get("/api/v1/traffic/rules", headers=headers)
        assert rules_resp.status_code == 200
        rules = rules_resp.json()
        assert rules["low_max_pct"] == 35.0
        assert rules["medium_max_pct"] == 65.0

        trends_resp = client.get("/api/v1/traffic/trends", headers=headers)
        assert trends_resp.status_code == 200
        trends = trends_resp.json()
        assert len(trends["location_stats"]) == 8
        assert len(trends["history"]) == 24
        assert all(stat["readings_count"] == 3 for stat in trends["location_stats"])


def test_health_swagger_and_prometheus_metrics(client: TestClient) -> None:
    root_health = client.get("/health")
    assert root_health.status_code == 200
    assert root_health.json()["status"] == "healthy"
    assert root_health.json()["storage_backend"] == "json_files"
    assert len(root_health.json()["collections"]) == 5

    v1_health = client.get("/api/v1/health")
    assert v1_health.status_code == 200
    assert v1_health.json()["collections"]["traffic_locations"] == 8

    swagger = client.get("/docs")
    assert swagger.status_code == 200

    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    paths = openapi.json()["paths"]
    assert "/api/v1/traffic/rules" in paths
    assert "/api/v1/traffic/trends" in paths
    assert "/api/v1/predictions/predict" not in paths

    prom = client.get("/metrics")
    assert prom.status_code == 200
    assert "smart_traffic_http_requests_total" in prom.text
