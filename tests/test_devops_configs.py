"""Structural validation tests for Docker, Prometheus, Grafana, and CI/CD configs."""

import json
from pathlib import Path

import yaml


ROOT = Path(__file__).resolve().parent.parent


def test_docker_compose_structure() -> None:
    compose = yaml.safe_load((ROOT / "docker-compose.yml").read_text(encoding="utf-8"))
    services = compose["services"]
    for name in ("backend", "frontend", "prometheus", "grafana", "cadvisor"):
        assert name in services
    assert "traffic_json_data" in compose["volumes"]
    assert services["frontend"]["depends_on"]["backend"]["condition"] == "service_healthy"
    assert services["prometheus"]["depends_on"]["backend"]["condition"] == "service_healthy"
    assert services["grafana"]["depends_on"]["prometheus"]["condition"] == "service_healthy"


def test_prometheus_and_grafana_configs_valid() -> None:
    prom = yaml.safe_load(
        (ROOT / "monitoring" / "prometheus" / "prometheus.yml").read_text(encoding="utf-8")
    )
    job_names = {job["job_name"] for job in prom["scrape_configs"]}
    assert {"prometheus", "smart-traffic-backend", "cadvisor"}.issubset(job_names)

    alerts = yaml.safe_load(
        (ROOT / "monitoring" / "prometheus" / "alert_rules.yml").read_text(encoding="utf-8")
    )
    assert len(alerts["groups"][0]["rules"]) >= 3

    dashboard = json.loads(
        (
            ROOT / "monitoring" / "grafana" / "dashboards" / "smart-traffic-overview.json"
        ).read_text(encoding="utf-8")
    )
    assert len(dashboard["panels"]) >= 8


def test_github_actions_workflows_valid() -> None:
    ci = yaml.safe_load(
        (ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
    )
    assert {"backend-ci", "frontend-ci", "docker-build"}.issubset(ci["jobs"].keys())

    deploy = yaml.safe_load(
        (ROOT / ".github" / "workflows" / "deploy.yml").read_text(encoding="utf-8")
    )
    assert "deploy" in deploy["jobs"]
