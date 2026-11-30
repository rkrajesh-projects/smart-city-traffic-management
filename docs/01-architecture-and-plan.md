# Phase 1: System Architecture & Engineering Plan (JSON Storage Edition)

## 1. Environment Assessment Summary

During Phase 1 environment inspection on Windows, the local development toolchain was verified:

| Tool / Runtime | Status | Observed Details |
|---|---|---|
| **Git** | Installed | `git version 2.53.0.windows.2` (`credential.helper=manager`, `user.name=Ramesh M`) |
| **GitHub Remote** | Verified | `https://github.com/ramesh304mit-afk/smart-city-traffic-management.git` exists & accessible |
| **Python** | Installed | `Python 3.11.9` + `pip 26.1.1` |
| **Node.js / npm** | Installed | `Node v22.18.0` + `npm 11.13.0` |
| **External Database** | Not Required | Removed PostgreSQL as a runtime dependency; using concurrency-safe JSON file storage |
| **Docker / Compose** | Not installed locally | Dockerfiles & Compose will be built in Phase 7 and validated in CI (install Docker Desktop for local container runs) |

---

## 2. High-Level System Architecture

```mermaid
flowchart LR
    U["Users & Traffic Admins\n(Browser / Control Room UI)"] --> FE["React + Vite + Tailwind\nRecharts + Leaflet OSM"]
    FE -->|REST API / JSON + JWT| BE["FastAPI Backend\nPydantic Validation + RBAC"]
    BE -->|Locked Atomic Read/Write| STORE["Reusable JsonStorageService\n(Thread Lock + File Lock + os.replace)"]
    STORE --> JSONFILES[("backend/data/*.json\ntraffic_locations, traffic_data,\nincidents, users, notifications,\nprediction_history")]
    BE -->|Feature Payload Inference| ML["Standalone ML Predictor\nScikit-learn Random Forest\n(Storage-Independent)"]
    BE -->|"/metrics"| PROM["Prometheus\nScrape & Alert Rules"]
    CONT["cAdvisor / Host Exporter"] --> PROM
    PROM --> GRAF["Grafana Dashboards\nAPI, Latency, Errors, CPU/RAM"]
```

---

## 3. JSON File-Based Storage Design (`backend/data/`)

All persistence is handled through six dedicated JSON files inside `DATA_DIR` (default `./backend/data`):

| File Name | Primary Purpose | Top-Level Structure |
|---|---|---|
| `traffic_locations.json` | Chennai road corridors, coordinates, capacity, speed limit | `{"version": 1, "updated_at": "...", "items": [...]}` |
| `traffic_data.json` | Simulated vehicle counts, average speeds, congestion %, weather, timestamps | `{"version": 1, "updated_at": "...", "items": [...]}` |
| `incidents.json` | Reported incidents, severity, status workflow, reporter & resolution timestamps | `{"version": 1, "updated_at": "...", "items": [...]}` |
| `users.json` | Registered users & admins, hashed passwords (`bcrypt`/`pbkdf2`), roles, active flag | `{"version": 1, "updated_at": "...", "items": [...]}` |
| `notifications.json` | In-app alerts for high congestion, critical incidents, and status updates | `{"version": 1, "updated_at": "...", "items": [...]}` |
| `prediction_history.json` | Historical ML congestion predictions across 15 / 30 / 60-minute horizons | `{"version": 1, "updated_at": "...", "items": [...]}` |

### Entity Relationships (Logical Referential Integrity)

```mermaid
erDiagram
    USERS ||--o{ INCIDENTS : "reported_by_id -> id"
    USERS ||--o{ NOTIFICATIONS : "user_id -> id"
    TRAFFIC_LOCATIONS ||--o{ TRAFFIC_DATA : "location_id -> id"
    TRAFFIC_LOCATIONS ||--o{ INCIDENTS : "location_id -> id"
    TRAFFIC_LOCATIONS ||--o{ PREDICTION_HISTORY : "location_id -> id"

    USERS {
        string id PK
        string full_name
        string email UK
        string hashed_password
        string role "admin | user"
        bool is_active
        datetime created_at
    }

    TRAFFIC_LOCATIONS {
        string id PK
        string code UK
        string name
        string zone
        float latitude
        float longitude
        int road_capacity
        float speed_limit_kmh
        bool is_active
    }

    TRAFFIC_DATA {
        string id PK
        string location_id FK
        int vehicle_count
        float avg_speed_kmh
        float congestion_pct
        string congestion_level "Low | Medium | High"
        string weather_condition
        string data_source "simulated"
        datetime recorded_at
    }

    INCIDENTS {
        string id PK
        string incident_code UK
        string location_id FK
        string reported_by_id FK
        string incident_type
        string severity "Low | Medium | High | Critical"
        string status "Reported | Under Investigation | In Progress | Resolved"
        string description
        datetime reported_at
        datetime updated_at
        datetime resolved_at
    }

    PREDICTION_HISTORY {
        string id PK
        string location_id FK
        int horizon_minutes "15 | 30 | 60"
        string predicted_level "Low | Medium | High"
        float predicted_congestion_pct
        float confidence_score
        object input_features
        string model_version
        datetime created_at
    }

    NOTIFICATIONS {
        string id PK
        string user_id FK
        string category "high_congestion | critical_incident | incident_reported | incident_updated"
        string severity "info | warning | critical"
        string title
        string message
        bool is_read
        datetime created_at
    }
```

### Reusable Storage Service Guarantees (Concurrency & Data Safety)

In Phase 2, we will implement a generic `JsonStorageService[T]` in `backend/app/storage/json_store.py` with the following safeguards:

1. **Schema Validation Before Read & Write:** Every record is validated through Pydantic v2 models (`model_validate`) before returning or persisting to disk—invalid records never corrupt the JSON files.
2. **Thread-Safe & Process-Safe Locking (No Lost Updates):**
   - Each JSON file has an associated in-process `threading.RLock()` to serialize concurrent FastAPI worker threads.
   - Each JSON file also acquires an OS-level lock file (`<name>.json.lock`) using `filelock` (cross-platform on both Windows and Linux/Docker) with configurable `STORAGE_LOCK_TIMEOUT_SECONDS` so multiple worker processes cannot overwrite each other's read-modify-write cycle.
3. **Atomic Write Pattern (Crash-Safe):**
   - Never truncate the live JSON file in place.
   - Serialize JSON (`json.dumps(..., indent=2)`) to a temporary file in the same directory (`<name>.json.tmp.<uuid>`), flush and `os.fsync()`, then atomically swap using `os.replace(tmp_path, target_path)`.
4. **Safe Initialization & Corrupt-File Protection:**
   - Missing files are safely initialized under lock with an empty `items` envelope; if unexpected JSON corruption is detected, an error is raised explicitly rather than silently overwriting existing data.
5. **Logical Referential Validation:** Service/repository methods verify foreign references (`location_id`, `user_id`) and uniqueness (`email`, `code`, `incident_code`) under lock before committing updates.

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

## 6. Storage-Independent Machine Learning Strategy (Phase 4)

- **Complete Decoupling:** `ml-model/` has **zero imports or dependencies** on `backend/app/storage` or the JSON files.
- **Dataset & Training:** `ml-model/train.py` reads `dataset/chennai_traffic_dataset.csv`, trains:
  - `RandomForestClassifier` for congestion classes (`Low`, `Medium`, `High`).
  - `RandomForestRegressor` models for 15-, 30-, and 60-minute congestion % horizons.
- **Pure Inference Interface:** `ml-model/predictor.py` (or backend wrapper) loads the saved `.joblib` artifact and accepts plain Python feature dictionaries (`location_code`, `hour`, `day_of_week`, `vehicle_count`, `avg_speed_kmh`, `historical_congestion`, `weather_condition`). FastAPI then persists prediction records into `prediction_history.json` via `JsonStorageService`.
- **Honest Metrics:** Actual 80/20 held-out test metrics (Accuracy, Macro F1, Precision, Recall, Confusion Matrix, MAE, RMSE, R²) are written to `ml-model/artifacts/model_metrics.json`.

---

## 7. DevOps, CI/CD & Monitoring Blueprint (Phases 7–10)

- **Docker & Compose (No External DB Container Needed):**
  - Multi-stage Node → Nginx Dockerfile for React frontend.
  - Python 3.11-slim Dockerfile for FastAPI backend.
  - `docker-compose.yml` orchestrates `backend`, `frontend`, `prometheus`, and `grafana` (plus optional container/host exporters), using a **named Docker volume** (`traffic_json_data:/app/data`) so all 6 JSON files persist across container restarts and deployments.
- **GitHub Actions CI/CD:**
  - `ci.yml`: Runs on push/PR — Python lint (`ruff`), Pytest suite (using isolated temporary JSON directories), Frontend lint/build + Vitest (React Testing Library), Docker image build verification.
  - `deploy.yml`: Runs on `main` after CI passes — SSH deployment to AWS EC2 using GitHub Secrets (`EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`, runtime `.env` secrets).
- **Monitoring:** Prometheus scrapes FastAPI `/metrics` (`http_requests_total`, `http_request_duration_seconds`, error rates, CPU/memory) + exporters, visualized in provisioned Grafana dashboards.
