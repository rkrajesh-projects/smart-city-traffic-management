# Phase 1: System Architecture & Engineering Plan

## 1. Environment Assessment Summary

During Phase 1 environment inspection on Windows, the following local tooling was verified:

| Tool / Runtime | Status | Observed Details |
|---|---|---|
| **Git** | Installed | `git version 2.53.0.windows.2` (`credential.helper=manager`, `user.name=Ramesh M`) |
| **GitHub Remote** | Verified | `https://github.com/ramesh304mit-afk/smart-city-traffic-management.git` exists & accessible |
| **Python** | Installed | `Python 3.11.9` + `pip 26.1.1` |
| **Node.js / npm** | Installed | `Node v22.18.0` + `npm 11.13.0` |
| **PostgreSQL** | Installed & Running | `postgresql-x64-18` service running (`C:\Program Files\PostgreSQL\18`) |
| **Docker / Compose** | Not installed locally | Docker Desktop is not currently installed on Windows; Dockerfiles & Compose will be built & validated in Phase 7 (with CI validation in GitHub Actions) |
| **GitHub CLI (`gh`)** | Not installed | Not required since target repo already exists and Git Credential Manager is configured |

---

## 2. High-Level System Architecture

```mermaid
flowchart LR
    U["Users & Traffic Admins\n(Browser / Control Room UI)"] --> FE["React + Vite + Tailwind\nRecharts + Leaflet OSM"]
    FE -->|REST API / JSON + JWT| BE["FastAPI Backend\nSQLAlchemy + Pydantic"]
    BE -->|SQL Queries| DB[("PostgreSQL Database\nLocations, Telemetry,\nIncidents, Predictions,\nUsers, Notifications")]
    BE -->|Inference| ML["Scikit-learn Pipeline\nRandom Forest Classifier\n& Horizon Regressors"]
    BE -->|"/metrics"| PROM["Prometheus\nScrape & Alert Rules"]
    CONT["cAdvisor / Host Exporter"] --> PROM
    PROM --> GRAF["Grafana Dashboards\nAPI, Latency, Errors, CPU/RAM"]
```

---

## 3. Database Schema Blueprint (PostgreSQL)

We will design six core normalized tables in PostgreSQL (implemented with SQLAlchemy ORM in Phase 2):

```mermaid
erDiagram
    USERS ||--o{ INCIDENTS : reports
    USERS ||--o{ NOTIFICATIONS : receives
    TRAFFIC_LOCATIONS ||--o{ TRAFFIC_READINGS : records
    TRAFFIC_LOCATIONS ||--o{ INCIDENTS : occurs_at
    TRAFFIC_LOCATIONS ||--o{ CONGESTION_PREDICTIONS : forecasts

    USERS {
        int id PK
        string full_name
        string email UK
        string hashed_password
        string role "admin | user"
        bool is_active
        datetime created_at
    }

    TRAFFIC_LOCATIONS {
        int id PK
        string code UK
        string name
        string zone
        float latitude
        float longitude
        int road_capacity
        float speed_limit_kmh
        bool is_active
    }

    TRAFFIC_READINGS {
        int id PK
        int location_id FK
        int vehicle_count
        float avg_speed_kmh
        float congestion_pct
        string congestion_level "Low | Medium | High"
        string weather_condition
        string data_source "simulated"
        datetime recorded_at
    }

    INCIDENTS {
        int id PK
        string incident_code UK
        int location_id FK
        int reported_by_id FK
        string incident_type
        string severity "Low | Medium | High | Critical"
        string status "Reported | Under Investigation | In Progress | Resolved"
        text description
        datetime reported_at
        datetime updated_at
        datetime resolved_at
    }

    CONGESTION_PREDICTIONS {
        int id PK
        int location_id FK
        int horizon_minutes "15 | 30 | 60"
        string predicted_level "Low | Medium | High"
        float predicted_congestion_pct
        float confidence_score
        json input_features
        string model_version
        datetime created_at
    }

    NOTIFICATIONS {
        int id PK
        int user_id FK
        string category "high_congestion | critical_incident | incident_reported | incident_updated"
        string severity "info | warning | critical"
        string title
        text message
        bool is_read
        datetime created_at
    }
```

---

## 4. Initial Demonstration Geography (Chennai Corridors)

All traffic readings are **explicitly marked as simulated telemetry** (`data_source = "simulated"`) unless a real external sensor feed is integrated.

| Code | Corridor / Junction Name | Zone | Lat | Lng | Road Capacity (veh/hr) |
|---|---|---|---|---|---|
| `CHN-ANNA` | Anna Salai – Guindy Flyover | South-Central | 13.0067 | 80.2206 | 2400 |
| `CHN-OMR` | OMR – Tidel Park / Taramani | IT Corridor | 12.9896 | 80.2496 | 2200 |
| `CHN-KOY` | Koyambedu CMBT Junction | West | 13.0694 | 80.1948 | 2600 |
| `CHN-VEL` | Velachery Vijayanagar Junction | South | 12.9756 | 80.2207 | 1800 |
| `CHN-ADY` | Adyar Madhya Kailash | South-East | 13.0063 | 80.2465 | 2000 |
| `CHN-POR` | Porur Toll & Mount-Poonamallee Rd | South-West | 13.0382 | 80.1565 | 2100 |
| `CHN-PAR` | Parrys Corner / Broadway | North-Central | 13.0902 | 80.2865 | 1700 |
| `CHN-TAM` | Tambaram Sanatorium – GST Road | Outer South | 12.9367 | 80.1286 | 2300 |

---

## 5. Planned API Contract (`/api/v1`)

| Domain | Endpoints | Access |
|---|---|---|
| **Health & Metrics** | `GET /health`, `GET /api/v1/health`, `GET /metrics` | Public |
| **Auth** | `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me` | Public / Auth |
| **Dashboard** | `GET /api/v1/dashboard/summary` | Authenticated |
| **Traffic Monitoring** | `GET /api/v1/traffic/locations`, `GET /api/v1/traffic/readings`, `POST /api/v1/traffic/simulate` | Auth (Simulate: Admin) |
| **ML Predictions** | `POST /api/v1/predictions/predict`, `GET /api/v1/predictions/history`, `GET /api/v1/predictions/metrics` | Authenticated |
| **Incidents** | `GET /api/v1/incidents`, `POST /api/v1/incidents`, `PATCH /api/v1/incidents/{id}/status` | Auth (Status Update: Admin) |
| **Notifications** | `GET /api/v1/notifications`, `PATCH /api/v1/notifications/{id}/read`, `POST /api/v1/notifications/read-all` | Authenticated |

---

## 6. Machine Learning Strategy (Phase 4)

- **Dataset**: Realistic multi-corridor Chennai hourly/sub-hourly traffic dataset (`dataset/chennai_traffic_dataset.csv`) generated with deterministic temporal patterns (morning/evening peak hours, weekday vs weekend, weather conditions, corridor capacity, historical lag congestion).
- **Models**:
  - **RandomForestClassifier** for congestion class (`Low`, `Medium`, `High`).
  - **RandomForestRegressor** (multi-horizon 15m, 30m, 60m) for numeric congestion percentage forecasts.
- **Evaluation**: Actual 80/20 stratified train/test split reporting real Accuracy, Precision, Recall, Macro F1-Score, Confusion Matrix, and MAE/RMSE/R² saved to `ml-model/artifacts/model_metrics.json` and exposed via API + UI.

---

## 7. DevOps, CI/CD & Monitoring Blueprint (Phases 7–10)

- **Docker**: Multi-stage Node -> Nginx Dockerfile for React frontend; Python 3.11-slim Dockerfile for FastAPI backend; `docker-compose.yml` orchestrating `postgres`, `backend`, `frontend`, `prometheus`, `grafana` (plus optional exporters) with named volumes and `depends_on: condition: service_healthy`.
- **GitHub Actions**:
  - `ci.yml`: Runs on push/PR — Python lint (`ruff`), Pytest suite (with PostgreSQL service), Frontend lint/build + Vitest (React Testing Library), Docker build verification.
  - `deploy.yml`: Runs after CI succeeds on `main` (or manual dispatch) — SSH deploy to AWS EC2 using GitHub Secrets (`EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`, runtime `.env` secrets).
- **Monitoring**: Prometheus scrapes FastAPI `/metrics` (`http_requests_total`, `http_request_duration_seconds`, error rates, process CPU/memory) + system/container exporters, visualized in provisioned Grafana dashboards.
