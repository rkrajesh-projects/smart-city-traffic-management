# Functional Module Documentation

## 1. Module Inventory Overview

The system comprises **8 implemented functional modules** (6 core application modules + 2 infrastructure/DevOps modules) and **4 explicitly unimplemented/planned domain modules** verified absent from the codebase.

| # | Module Name | Implementation Status | Primary Backend / DevOps Files | Primary Frontend Files |
|---|---|---|---|---|
| M1 | Authentication & RBAC | Implemented | `security.py`, `api/v1/auth.py`, `schemas/auth.py` | `AuthContext.jsx`, `ProtectedRoute.jsx`, `LoginPage.jsx`, `RegisterPage.jsx` |
| M2 | Concurrency-Safe JSON Storage | Implemented | `storage/json_store.py`, `storage/repositories.py`, `services/seed_service.py`, `seed.py` | N/A (Backend persistence layer) |
| M3 | Traffic Corridor & Telemetry Monitoring | Implemented | `api/v1/traffic.py`, `services/traffic_service.py`, `schemas/traffic.py` | `MonitoringPage.jsx`, `StatusBadge.jsx` |
| M4 | Rule-Based Congestion & Trends Engine | Implemented | `services/traffic_service.py`, `api/v1/traffic.py`, `api/v1/dashboard.py` | `DashboardPage.jsx`, `TrafficTrendsPage.jsx` |
| M5 | Interactive Geospatial Map | Implemented | `api/v1/traffic.py`, `api/v1/incidents.py` | `TrafficMapPage.jsx` |
| M6 | Incident Reporting & Workflow Management | Implemented | `api/v1/incidents.py`, `schemas/incident.py` | `IncidentsPage.jsx`, `ConfirmDialog.jsx` |
| M7 | In-App Alert & Notification Center | Implemented | `services/notification_service.py`, `api/v1/notifications.py`, `schemas/notification.py` | `NotificationsPage.jsx`, `Layout.jsx`, `ToastContext.jsx` |
| M8 | Observability, Containerization & CI/CD | Implemented | `main.py`, `health.py`, `docker/*`, `monitoring/*`, `.github/workflows/*` | `docker/frontend.Dockerfile`, `docker/nginx.conf` |
| P1 | Adaptive Traffic Signal Control | **Not Implemented** | None (only `"Traffic Signal Failure"` enum string) | None |
| P2 | Computer Vision Vehicle Detection | **Not Implemented** | None | None |
| P3 | AI/ML Congestion Forecasting | **Not Implemented** | None (`/api/v1/predictions/predict` absent) | `/predictions` redirects to `/trends` |
| P4 | Emergency Vehicle & Route Management | **Not Implemented** | None | None |

---

## 2. Detailed Module Specifications

### Module M1: Authentication & Role-Based Access Control (RBAC)
- **Purpose:** Authenticate operators and administrators, issue stateless JWT Bearer tokens, and enforce role-based authorization (`admin` vs `user`).
- **Problem Solved:** Prevents unauthorized access to control-room telemetry, restricts self-registration to standard `user` privilege, and isolates destructive or administrative mutations (`simulate`, corridor CRUD, incident status transition/deletion) to `admin` accounts.
- **Input Data:** `RegisterRequest` (`full_name`, `email`, `password` min 8 chars), `LoginRequest` (`email`, `password`), and HTTP `Authorization: Bearer <token>` headers.
- **Processing Logic:**
  1. Registration lowercases/trims email, hashes password with `bcrypt` (`rounds=12`), and executes `storage.users.transaction()` to reject duplicate emails with `HTTP 409` or append a `UserRecord(role="user")`.
  2. Login looks up user by email, checks `verify_password()` and `is_active`, and signs an HS256 JWT (`sub`, `email`, `role`, `iat`, `exp`).
  3. Protected routes inject `get_current_user` (validates JWT and active user record) or `require_admin` (`role == "admin"`).
- **Output:** `TokenResponse` (`access_token`, `token_type="bearer"`, `expires_in`, `UserPublic`) or `UserPublic` without `hashed_password`.
- **Technologies Used:** `PyJWT 2.10.1`, `bcrypt 4.2.1`, FastAPI `HTTPBearer` & `Depends`, React Context (`AuthContext`), `localStorage`.
- **Dependencies:** `config.py` (`Settings`), `storage/repositories.py` (`users`), `services/api.js`.
- **Status:** Fully Implemented.

### Module M2: Concurrency-Safe JSON File Storage & Seeding
- **Purpose:** Persist all application entities in 5 JSON files without requiring an external database server, while preventing race conditions, partial writes, and schema corruption.
- **Problem Solved:** Eliminates PostgreSQL/MongoDB setup overhead in academic and lightweight deployments while maintaining ACID-like single-collection atomicity across threads and Uvicorn worker processes.
- **Input Data:** Typed Pydantic v2 models (`TrafficLocationRecord`, `TrafficReadingRecord`, `IncidentRecord`, `UserRecord`, `NotificationRecord`) and `DATA_DIR` path.
- **Processing Logic:**
  1. `JsonStorageService._locked()` acquires an in-process per-file `threading.RLock` followed by an OS-level `filelock.FileLock` (`<file>.lock`).
  2. `_read_items_unlocked()` parses JSON, validates `_Envelope(version=1, updated_at, items)`, and validates each element against `item_model`. Raises `StorageCorruptedError` on empty/malformed/invalid data.
  3. `_write_items_unlocked()` validates items, writes to `.<name>.tmp.<uuid>`, flushes and `os.fsync()`s, then atomically swaps via `os.replace()`.
  4. `seed_initial_data()` initializes files and seeds demo data when collections are empty.
- **Output:** Validated Python lists/models returned to services; updated JSON envelope files on disk.
- **Technologies Used:** Python `json`, `threading.RLock`, `os.fsync`, `os.replace`, `filelock 3.16.1`, Pydantic v2.
- **Dependencies:** `config.py`, `schemas/*`.
- **Status:** Fully Implemented.

### Module M3: Traffic Corridor & Telemetry Monitoring
- **Purpose:** Manage monitored Chennai road corridors and ingest or simulate vehicle-count and speed telemetry readings.
- **Problem Solved:** Provides structured junction inventory (capacity, speed limit, GPS coordinates, zone) and realistic simulated traffic streams when physical roadside sensors are unavailable.
- **Input Data:** `TrafficLocationCreate` / `TrafficLocationUpdate`, `SimulateTrafficRequest` (`location_id`, `weather_condition`, `hour_override`), `TrafficReadingCreate`, and query filters (`zone`, `search`, `limit`).
- **Processing Logic:**
  1. `build_location_statuses()` joins `locations`, latest `traffic_data` entry per `location_id` (by `recorded_at`), and count of non-`Resolved` incidents per `location_id`.
  2. `simulate_corridor_readings()` determines peak hours (`8..11` or `17..21`), applies weather multipliers (`Clear: 1.0`, `Cloudy: 1.05`, `Fog: 1.15`, `Rain: 1.18`, `Heavy Rain: 1.32`), computes simulated `vehicle_count` and `avg_speed_kmh`, and calls `record_traffic_reading()`.
  3. Frontend `MonitoringPage.jsx` polls `/traffic/locations` every 10s, supports client-side search/zone/level filtering, and renders Admin actions (`Simulate Readings`, `Add Corridor`, delete).
- **Output:** `List[TrafficLocationStatus]`, `TrafficLocationRecord`, `List[TrafficReadingRecord]`.
- **Technologies Used:** FastAPI, Pydantic v2, React state/memoization, Tailwind CSS.
- **Dependencies:** M1 (Auth/RBAC), M2 (Storage), M4 (Rule Engine), M7 (Notifications).
- **Status:** Fully Implemented (telemetry is simulated/manual; no live camera/IoT ingestion).

### Module M4: Rule-Based Congestion & Trends Engine
- **Purpose:** Deterministically compute congestion percentage, classify corridor severity (`Low`/`Medium`/`High`), aggregate city-wide dashboard KPIs, and generate historical per-corridor analytics.
- **Problem Solved:** Replaces opaque black-box predictions with transparent, auditable capacity-utilization rules configurable via `.env`.
- **Input Data:** `vehicle_count`, `road_capacity`, `congestion_low_max_pct` (default `40.0`), `congestion_medium_max_pct` (default `70.0`), historical `traffic_data.json` readings.
- **Processing Logic:**
  1. `compute_congestion_pct()` calculates `min(100.0, round((vehicle_count / max(road_capacity, 1)) * 100.0, 2))`.
  2. `classify_congestion()` maps `< 40.0 -> "Low"`, `40.0..69.99 -> "Medium"`, `>= 70.0 -> "High"`.
  3. `build_dashboard_summary()` sums latest vehicle counts across corridors, averages latest congestion scores, counts active vs resolved incidents, and computes `Low`/`Medium`/`High` corridor counts.
  4. `build_traffic_trends()` computes per-location stats (`readings_count`, `avg/min/max_congestion_pct`, `avg_speed_kmh`, `high_congestion_events`, `latest_*`) and returns up to `limit` chronological `TrafficTrendPoint` items.
- **Output:** `CongestionRulesConfig`, `DashboardSummary`, `TrafficTrendsResponse`.
- **Technologies Used:** FastAPI, Recharts (`BarChart`, `PieChart`, `LineChart`), Tailwind CSS.
- **Dependencies:** M2 (Storage), M3 (Traffic Telemetry), M7 (High-congestion alerts).
- **Status:** Fully Implemented.

### Module M5: Interactive Geospatial Map
- **Purpose:** Visualize all monitored Chennai corridors and open incidents geographically on an interactive map.
- **Problem Solved:** Gives operators spatial situational awareness of congestion hotspots and active incidents across Chennai zones.
- **Input Data:** `GET /api/v1/traffic/locations` and `GET /api/v1/incidents`.
- **Processing Logic:**
  1. Centers Leaflet `MapContainer` at `[13.01, 80.21]` (zoom `11`) over OpenStreetMap tiles.
  2. Renders each corridor as a `CircleMarker` (`radius=12`) colored by `latest_reading.congestion_level` (`#10b981` Low, `#f59e0b` Medium, `#f43f5e` High).
  3. Renders each non-`Resolved` incident as a smaller `CircleMarker` (`radius=7`) colored by severity (`Low` `#38bdf8`, `Medium` `#f59e0b`, `High` `#fb923c`, `Critical` `#e11d48`) with deterministic coordinate offset `0.0025 * ((idx % 3) + 1)` so incident markers do not cover corridor markers.
  4. Clicking any marker updates the side Corridor Details panel.
- **Output:** Interactive Leaflet map + popups + side inspector panel.
- **Technologies Used:** `leaflet 1.9.4`, `react-leaflet 4.2.1`, OpenStreetMap raster tiles, CSS dark-mode tile inversion filter.
- **Dependencies:** M3 (Locations), M6 (Incidents).
- **Status:** Fully Implemented (point visualization only; no route calculation).

### Module M6: Incident Reporting & Workflow Management
- **Purpose:** Enable operators/users to report traffic incidents and administrators to triage, update workflow status, and delete records.
- **Problem Solved:** Replaces ad-hoc spreadsheets with a standardized incident lifecycle (`Reported` -> `Under Investigation` -> `In Progress` -> `Resolved`) linked to specific corridors.
- **Input Data:** `IncidentCreate` (`location_id`, `incident_type`, `severity`, `description`), `IncidentStatusUpdate` (`status`, `resolution_note`), query filters (`status`, `severity`, `location_id`, `search`).
- **Processing Logic:**
  1. `report_incident()` validates `location_id` exists, generates a code `INC-CHN-<6_HEX_CHARS>`, saves `IncidentRecord(status="Reported")`, and triggers a notification (`critical_incident` if `Critical`, else `incident_reported`).
  2. `update_incident_status()` (Admin-only) updates `status`, optional `resolution_note`, `updated_at`, and sets `resolved_at = now` if `status == "Resolved"` (else `None`), emitting an `incident_updated` notification.
  3. `delete_incident()` (Admin-only) removes the record atomically from `incidents.json`.
- **Output:** `IncidentRecord` / `List[IncidentRecord]`, HTTP `204` on delete.
- **Technologies Used:** FastAPI, Pydantic v2, React modals (`IncidentsPage.jsx`), `ConfirmDialog.jsx`.
- **Dependencies:** M1 (Auth/RBAC), M2 (Storage), M3 (Location lookup), M7 (Notifications).
- **Status:** Fully Implemented.

### Module M7: In-App Alert & Notification Center
- **Purpose:** Deliver persistent control-room alerts for high congestion and incident lifecycle events with per-user read-state tracking.
- **Problem Solved:** Ensures operators notice critical events without polling raw telemetry tables manually.
- **Input Data:** Internal `create_notification()` calls from M3/M6, `unread_only` query flag, `notification_id`.
- **Processing Logic:**
  1. Broadcast alerts store `user_id = None`; targeted alerts store `user_id`.
  2. `list_user_notifications()` filters `user_id is None or user_id == current_user.id`, computes `is_read = current_user.id in note.read_by`, and sorts newest-first.
  3. `mark_notification_read()` and `mark_all_notifications_read()` append `current_user.id` to `read_by` inside `storage.notifications.transaction()`.
  4. Frontend `Layout.jsx` polls unread count every 30s and refreshes immediately on `sctm:notifications-updated` window events.
- **Output:** `List[NotificationPublic]`, `{"marked_read": int}`.
- **Technologies Used:** FastAPI, `JsonStorageService.transaction()`, React `ToastContext`, custom DOM `Event`.
- **Dependencies:** M1 (Auth), M2 (Storage).
- **Status:** Fully Implemented.

### Module M8: Observability, Containerization & CI/CD
- **Purpose:** Package, test, deploy, and monitor the application in production-like environments.
- **Problem Solved:** Provides reproducible multi-container runtime, automated linting/testing/building, zero-manual-SSH EC2 deployment, and real-time HTTP/container telemetry.
- **Input Data:** HTTP request timings/statuses (`/metrics`), container cgroups (`cAdvisor`), GitHub push/PR events, GitHub Secrets.
- **Processing Logic:**
  1. `metrics_middleware` increments `smart_traffic_http_requests_total` and observes `smart_traffic_http_request_duration_seconds`.
  2. Prometheus scrapes `backend:8000/metrics` and `cadvisor:8080` every `15s`, evaluating 3 alert rules (`BackendApiDown`, `HighHttpErrorRate`, `HighApiLatencyP95`).
  3. Grafana auto-provisions Prometheus datasource (`uid: prometheus-smart-traffic`) and 8-panel dashboard (`smart-traffic-overview.json`).
  4. `ci.yml` runs Ruff + Pytest + Vitest + Vite build + Docker builds; `deploy.yml` deploys to AWS EC2 over SSH upon `CI Pipeline` success on `main`.
- **Output:** Prometheus metrics, Grafana dashboards, Docker images, live EC2 deployment.
- **Technologies Used:** Docker, Docker Compose, Nginx `1.27`, Prometheus `v2.55.1`, cAdvisor `v0.49.1`, Grafana `11.3.0`, GitHub Actions.
- **Dependencies:** FastAPI app (`main.py`, `health.py`), `docker/*`, `monitoring/*`, `.github/workflows/*`.
- **Status:** Fully Implemented (CI/CD and runtime observability are configured; live execution depends on Docker/AWS EC2 infrastructure).

---

## 3. Inter-Module Communication & End-to-End Workflow

1. **Client -> Reverse Proxy / Direct HTTP:** Browser loads React SPA (port `80` via Nginx in Docker, or `5173` via Vite locally). API calls include `Authorization: Bearer <JWT>`.
2. **API Layer (`api/v1/*`) -> Security (`security.py`):** Every protected endpoint resolves `get_current_user` (or `require_admin`), reading `users.json` via `StorageRegistry`.
3. **API Layer -> Services (`traffic_service.py`, `notification_service.py`):**
   - Telemetry simulation/ingestion (`M3`) invokes the Rule-Based Engine (`M4`), writes to `traffic_data.json` (`M2`), and conditionally emits `high_congestion` alerts (`M7`) to `notifications.json`.
   - Incident creation/status update (`M6`) validates location existence (`M3`), writes to `incidents.json` (`M2`), and emits incident notifications (`M7`).
4. **Services -> Storage (`JsonStorageService`):** All reads/writes pass through `RLock` + `FileLock` + Pydantic validation + atomic `os.replace()`.
5. **Frontend Aggregation & Polling:** `DashboardPage`, `MonitoringPage`, `TrafficTrendsPage`, `TrafficMapPage`, `IncidentsPage`, and `Layout` consume JSON responses via `api.js` and synchronize notification badges via `sctm:notifications-updated` and polling timers.
6. **Observability Loop:** FastAPI `metrics_middleware` records request metrics served on `/metrics`, scraped by Prometheus, and visualized in Grafana.
