# Smart City Traffic Congestion Monitoring and Incident Management System — Project Overview

## 1. Executive Summary

The **Smart City Traffic Congestion Monitoring and Incident Management System** (UI branding: **Chennai Smart Traffic Control Room**, repository: `smart-city-traffic-management`) is a full-stack web application and containerized DevOps platform originally built as a **Naan Mudhalvan – DevOps Academic Project** targeting **Chennai, Tamil Nadu, India**.

The system integrates:
- A **React 18 + Vite + Tailwind CSS** Control Room Single-Page Application (SPA) with **Recharts** analytics and **Leaflet / OpenStreetMap** geospatial visualization.
- A **Python 3.11 + FastAPI + Pydantic v2** REST API backend implementing JWT authentication, Role-Based Access Control (`admin` vs `user`), incident lifecycle management, in-app alert notifications, and a **deterministic rule-based congestion monitoring engine** operating on simulated corridor telemetry.
- A **zero-external-database JSON file persistence layer** (`JsonStorageService`) enforcing thread-safety (`threading.RLock`), cross-process safety (`filelock.FileLock`), schema validation (Pydantic v2), and atomic file replacement (`os.replace`).
- A complete **DevOps & Observability toolchain**: multi-stage Docker images, Nginx reverse proxy, Docker Compose orchestration, GitHub Actions CI/CD pipelines, AWS EC2 bootstrap/deployment automation, Prometheus metrics & alert rules, cAdvisor container telemetry, and a provisioned Grafana dashboard.

---

## 2. Verified Implementation Status Matrix

To preserve strict technical accuracy for academic reporting, every feature domain is categorized by its verified implementation state in the source code:

| Feature / Domain | Status | Verified Reality in Codebase |
|---|---|---|
| **Control Room Dashboard & KPIs** | Implemented | Aggregates live totals, congestion breakdown, and Recharts bar/donut charts from JSON storage (`DashboardPage.jsx`, `/api/v1/dashboard/summary`). |
| **Rule-Based Congestion Engine** | Implemented | Deterministic calculation `min(100, round((vehicle_count / road_capacity) * 100, 2))` with configurable `Low` / `Medium` / `High` thresholds (`traffic_service.py`). |
| **Simulated Corridor Telemetry** | Implemented | Generates peak-hour & weather-weighted vehicle counts and speeds across 8 Chennai corridors (`simulate_corridor_readings`). Explicitly labeled `"Simulated Corridor Telemetry"`. |
| **Geospatial Map Visualization** | Implemented | Interactive Leaflet + OpenStreetMap view (`TrafficMapPage.jsx`) plotting corridor congestion markers and open incident severity markers. |
| **Incident Reporting & Workflow** | Implemented | Users report incidents (`Reported`); Admins advance status (`Under Investigation`, `In Progress`, `Resolved`) or delete (`incidents.py`, `IncidentsPage.jsx`). |
| **In-App Notifications** | Implemented | Auto-created on high congestion (`>= 70%`), critical/new incidents, and status updates; per-user `read_by` tracking (`notification_service.py`). |
| **JWT Auth & RBAC (`admin`/`user`)** | Implemented | Salted `bcrypt` (12 rounds) password hashing, HS256 JWT tokens, `get_current_user` & `require_admin` dependencies (`security.py`). |
| **Concurrency-Safe JSON Storage** | Implemented | 5 JSON collection files (`traffic_locations.json`, `traffic_data.json`, `incidents.json`, `users.json`, `notifications.json`) with `RLock` + `FileLock` + `os.replace`. |
| **Historical Trends & Rules View** | Implemented | Displays active formula/thresholds, Recharts line chart, and per-corridor min/max/avg statistics (`TrafficTrendsPage.jsx`, `/api/v1/traffic/trends`). |
| **DevOps, CI/CD & Observability** | Implemented | Dockerfiles, `docker-compose.yml`, `.github/workflows/ci.yml` & `deploy.yml`, `prometheus.yml`, `alert_rules.yml`, `smart-traffic-overview.json`. |
| **Traffic Signal Control / Adaptive Timing** | **Not Implemented** | No signal controller hardware/API integration exists. `"Traffic Signal Failure"` is only an incident category enum value. |
| **Computer Vision / Vehicle Detection** | **Not Implemented** | No camera feeds, YOLO/OpenCV models, or ML pipelines exist (`Simulated Telemetry (No Live Cameras)` badge in UI). |
| **AI/ML Traffic Forecasting** | **Not Implemented** | Removed/replaced by deterministic rule-based trends (`test_monitoring_rules_and_trends.py` asserts `/api/v1/predictions/predict` is absent; `/predictions` redirects to `/trends`). |
| **Emergency Vehicle Prioritization** | **Not Implemented** | No green-corridor preemption or emergency vehicle tracking exists in backend or frontend. |
| **Route Optimization / Navigation** | **Not Implemented** | Map displays point markers (`CircleMarker`) and popups only; no routing engine or turn-by-turn paths. |
| **WebSockets / Push Streaming** | **Not Implemented** | Real-time updates use periodic HTTP polling (`10s` / `15s` / `30s` intervals) rather than WebSockets or SSE. |
| **External Relational/NoSQL DB** | **Not Implemented** | Intentionally omitted in favor of JSON file storage (documented in commit `ca169bc`). |

---

## 3. Technology Stack Summary

| Layer | Technologies & Verified Versions |
|---|---|
| **Frontend Core** | React `18.3.1`, React DOM `18.3.1`, React Router DOM `6.28.0`, Vite `5.4.11` |
| **Styling & Icons** | Tailwind CSS `3.4.15`, PostCSS `8.4.49`, Autoprefixer `10.4.20`, Lucide React `0.460.0` |
| **Charts & Mapping** | Recharts `2.13.3`, Leaflet `1.9.4`, React-Leaflet `4.2.1`, OpenStreetMap tiles |
| **Backend Web Framework** | Python `3.11` (Docker/CI target), FastAPI `0.115.6`, Uvicorn `0.32.1` |
| **Validation & Settings** | Pydantic `2.10.3`, Pydantic Settings `2.6.1`, `email-validator 2.2.0`, `python-dotenv 1.0.1` |
| **Security** | PyJWT `2.10.1` (HS256), `bcrypt 4.2.1` |
| **Storage & Concurrency** | `JsonStorageService` (custom), `filelock 3.16.1`, `threading.RLock`, `os.fsync` + `os.replace` |
| **Monitoring & Observability** | `prometheus-client 0.21.1`, Prometheus `v2.55.1`, cAdvisor `v0.49.1`, Grafana `11.3.0` |
| **Containerization & Reverse Proxy** | Docker, Docker Compose, Nginx `1.27-alpine`, Node `22-alpine`, Python `3.11-slim` |
| **CI/CD & Cloud** | GitHub Actions, `appleboy/ssh-action@v1.2.0`, AWS EC2 (Ubuntu 22.04/24.04) |
| **Testing & Linting** | Pytest `8.3.4`, `httpx 0.28.1`, Ruff `0.8.3`, Vitest `2.1.8`, React Testing Library `16.1.0`, `jsdom 25.0.1` |

---

## 4. Complete Repository Structure

Verified non-generated project files (excluding `node_modules/`, `.git/`, `.venv/`, `__pycache__/`, `.pytest_cache/`, `.ruff_cache/`, `frontend/dist/`):

```text
smart-city-traffic-management/
├── .dockerignore
├── .env.example
├── .gitignore
├── README.md
├── docker-compose.yml
├── .github/
│   └── workflows/
│       ├── ci.yml
│       └── deploy.yml
├── backend/
│   ├── requirements.txt
│   ├── app/
│   │   ├── __init__.py
│   │   ├── config.py
│   │   ├── main.py
│   │   ├── security.py
│   │   ├── seed.py
│   │   ├── api/
│   │   │   ├── __init__.py
│   │   │   └── v1/
│   │   │       ├── __init__.py
│   │   │       ├── auth.py
│   │   │       ├── dashboard.py
│   │   │       ├── health.py
│   │   │       ├── incidents.py
│   │   │       ├── notifications.py
│   │   │       ├── router.py
│   │   │       └── traffic.py
│   │   ├── schemas/
│   │   │   ├── __init__.py
│   │   │   ├── auth.py
│   │   │   ├── incident.py
│   │   │   ├── notification.py
│   │   │   └── traffic.py
│   │   ├── services/
│   │   │   ├── __init__.py
│   │   │   ├── notification_service.py
│   │   │   ├── seed_service.py
│   │   │   └── traffic_service.py
│   │   └── storage/
│   │       ├── __init__.py
│   │       ├── json_store.py
│   │       └── repositories.py
│   ├── data/
│   │   ├── incidents.json
│   │   ├── notifications.json
│   │   ├── traffic_data.json
│   │   ├── traffic_locations.json
│   │   └── users.json
│   └── tests/
│       ├── conftest.py
│       ├── test_auth_and_rbac.py
│       ├── test_incidents_and_notifications.py
│       ├── test_json_storage.py
│       ├── test_monitoring_rules_and_trends.py
│       └── test_traffic_and_dashboard.py
├── docker/
│   ├── backend.Dockerfile
│   ├── ec2-setup.sh
│   ├── frontend.Dockerfile
│   └── nginx.conf
├── docs/
│   ├── 01-architecture-and-plan.md
│   ├── 02-project-report.md
│   ├── 03-devops-ci-cd-and-aws-guide.md
│   ├── 04-installation-testing-and-user-manual.md
│   └── project-report/              # Documentation extraction package
├── frontend/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── index.css
│       ├── main.jsx
│       ├── components/
│       │   ├── ConfirmDialog.jsx
│       │   ├── Layout.jsx
│       │   ├── ProtectedRoute.jsx
│       │   ├── StateViews.jsx
│       │   └── StatusBadge.jsx
│       ├── context/
│       │   ├── AuthContext.jsx
│       │   ├── ThemeContext.jsx
│       │   └── ToastContext.jsx
│       ├── pages/
│       │   ├── DashboardPage.jsx
│       │   ├── IncidentsPage.jsx
│       │   ├── LoginPage.jsx
│       │   ├── MonitoringPage.jsx
│       │   ├── NotificationsPage.jsx
│       │   ├── RegisterPage.jsx
│       │   ├── TrafficMapPage.jsx
│       │   └── TrafficTrendsPage.jsx
│       ├── services/
│       │   └── api.js
│       └── test/
│           ├── AuthPages.test.jsx
│           ├── DashboardAndMonitoring.test.jsx
│           ├── IncidentsAndTrends.test.jsx
│           └── setup.js
├── monitoring/
│   ├── grafana/
│   │   ├── dashboards/
│   │   │   └── smart-traffic-overview.json
│   │   └── provisioning/
│   │       ├── dashboards/dashboards.yml
│   │       └── datasources/prometheus.yml
│   └── prometheus/
│       ├── alert_rules.yml
│       └── prometheus.yml
└── tests/
    └── test_devops_configs.py
```

---

## 5. Git Development History Summary

Verified via `git log`:
1. `98213bc` — `chore(phase-1): initialize project structure, architecture plan, and config templates`
2. `ca169bc` — `docs(phase-1): revise architecture to JSON file-based storage without PostgreSQL`
3. `911e0bb` — `feat(phase-2): implement FastAPI backend, concurrency-safe JsonStorageService, 6 JSON collections, and Pytest suite` *(Note: 5 JSON collections remain in the final codebase)*
4. `cc84cf9` — `feat(phase-3): build React + Vite + Tailwind control room UI with Leaflet map, Recharts, and RTL tests`
5. `d8385a3` — `feat(phase-4-to-11): implement rule-based congestion monitoring, Docker/Compose, GitHub Actions CI/CD, Prometheus/Grafana, AWS guide, and full documentation`
6. `505b5cb` — `chore(pre-push): add .dockerignore, harden deploy workflow/cAdvisor, and apply black UI theme`
