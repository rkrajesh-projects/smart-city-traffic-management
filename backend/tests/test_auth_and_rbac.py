"""Authentication, JWT, and Role-Based Access Control (RBAC) tests."""

from fastapi.testclient import TestClient


def test_register_login_and_me_flow(client: TestClient) -> None:
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Ramesh Student",
            "email": "ramesh.student@example.com",
            "password": "StrongPassword!1",
        },
    )
    assert reg.status_code == 201
    body = reg.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["role"] == "user"
    assert "hashed_password" not in body["user"]

    # Duplicate email rejected
    dup = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Duplicate",
            "email": "ramesh.student@example.com",
            "password": "StrongPassword!1",
        },
    )
    assert dup.status_code == 409

    # Login succeeds
    login = client.post(
        "/api/v1/auth/login",
        json={
            "email": "ramesh.student@example.com",
            "password": "StrongPassword!1",
        },
    )
    assert login.status_code == 200
    token = login.json()["access_token"]

    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "ramesh.student@example.com"


def test_invalid_credentials_and_missing_token_rejected(client: TestClient) -> None:
    no_auth = client.get("/api/v1/auth/me")
    assert no_auth.status_code == 401

    bad_token = client.get(
        "/api/v1/auth/me", headers={"Authorization": "Bearer invalid.jwt.token"}
    )
    assert bad_token.status_code == 401

    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "wrong"},
    )
    assert bad_login.status_code == 401


def test_rbac_blocks_regular_user_from_admin_endpoints(
    client: TestClient, user_headers: dict[str, str], admin_headers: dict[str, str]
) -> None:
    payload = {
        "code": "CHN-TEST",
        "name": "Test Corridor",
        "zone": "Central",
        "latitude": 13.05,
        "longitude": 80.25,
        "road_capacity": 1500,
        "speed_limit_kmh": 50.0,
    }
    forbidden = client.post("/api/v1/traffic/locations", json=payload, headers=user_headers)
    assert forbidden.status_code == 403

    sim_forbidden = client.post("/api/v1/traffic/simulate", json={}, headers=user_headers)
    assert sim_forbidden.status_code == 403

    allowed = client.post("/api/v1/traffic/locations", json=payload, headers=admin_headers)
    assert allowed.status_code == 201
