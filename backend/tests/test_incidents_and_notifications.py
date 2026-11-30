"""Incident workflow CRUD and automatic notification tests."""

from fastapi.testclient import TestClient


def test_incident_report_status_workflow_and_notifications(
    client: TestClient, admin_headers: dict[str, str], user_headers: dict[str, str]
) -> None:
    locations = client.get("/api/v1/traffic/locations", headers=user_headers).json()
    target_loc_id = locations[0]["location"]["id"]

    # Regular user reports a critical incident
    create_resp = client.post(
        "/api/v1/incidents",
        json={
            "location_id": target_loc_id,
            "incident_type": "Roadblock",
            "severity": "Critical",
            "description": "Fallen tree blocking two lanes after heavy gust.",
        },
        headers=user_headers,
    )
    assert create_resp.status_code == 201
    inc = create_resp.json()
    assert inc["status"] == "Reported"
    inc_id = inc["id"]

    # Fetch single incident and filtered list
    single = client.get(f"/api/v1/incidents/{inc_id}", headers=user_headers)
    assert single.status_code == 200
    assert single.json()["incident_type"] == "Roadblock"

    filtered = client.get(
        "/api/v1/incidents",
        params={"severity": "Critical", "search": "tree"},
        headers=user_headers,
    )
    assert filtered.status_code == 200
    assert any(item["id"] == inc_id for item in filtered.json())

    # Regular user cannot change incident status
    forbidden = client.patch(
        f"/api/v1/incidents/{inc_id}/status",
        json={"status": "Resolved"},
        headers=user_headers,
    )
    assert forbidden.status_code == 403

    # Admin updates status to Resolved
    resolved = client.patch(
        f"/api/v1/incidents/{inc_id}/status",
        json={"status": "Resolved", "resolution_note": "Cleared by corporation crew."},
        headers=admin_headers,
    )
    assert resolved.status_code == 200
    assert resolved.json()["status"] == "Resolved"
    assert resolved.json()["resolved_at"] is not None

    # Notifications contain both critical_incident and incident_updated
    notes_resp = client.get("/api/v1/notifications", headers=user_headers)
    assert notes_resp.status_code == 200
    notes = notes_resp.json()
    categories = {n["category"] for n in notes}
    assert "critical_incident" in categories
    assert "incident_updated" in categories

    # Mark one read, then mark all read
    first_id = notes[0]["id"]
    mark_one = client.patch(
        f"/api/v1/notifications/{first_id}/read", headers=user_headers
    )
    assert mark_one.status_code == 200
    assert mark_one.json()["is_read"] is True

    mark_all = client.post("/api/v1/notifications/read-all", headers=user_headers)
    assert mark_all.status_code == 200

    unread = client.get(
        "/api/v1/notifications",
        params={"unread_only": True},
        headers=user_headers,
    )
    assert unread.status_code == 200
    assert unread.json() == []

    # Admin deletes test incident
    deleted = client.delete(f"/api/v1/incidents/{inc_id}", headers=admin_headers)
    assert deleted.status_code == 204
