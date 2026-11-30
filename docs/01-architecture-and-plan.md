# Phase 1 & 4: System Architecture & Rule-Based Monitoring Plan

## 1. High-Level System Architecture

```mermaid
flowchart LR
    U["Users & Traffic Admins\n(Browser / Control Room UI)"] --> FE["React + Vite + Tailwind\nRecharts + Leaflet OSM"]
    FE -->|REST API / JSON + JWT| BE["FastAPI Backend\nPydantic Validation + RBAC\nRule-Based Congestion Engine"]
    BE -->|Locked Atomic Read/Write| STORE["Reusable JsonStorageService\n(Thread Lock + File Lock + os.replace)"]
    STORE --> JSONFILES[("backend/data/*.json\ntraffic_locations, traffic_data,\nincidents, users, notifications")]
    BE -->|"/metrics"| PROM["Prometheus\nScrape & Alert Rules"]
    CONT["cAdvisor / Node Exporter"] --> PROM
    PROM --> GRAF["Grafana Dashboards\nAPI, Latency, Errors, CPU/RAM"]
```

---

## 2. JSON File-Based Storage Design (`backend/data/`)

All persistence is handled through five dedicated JSON files inside `DATA_DIR` (default `./backend/data`):

| File Name | Primary Purpose | Top-Level Structure |
|---|---|---|
| `traffic_locations.json` | Chennai road corridors, coordinates, capacity, speed limit | `{"version": 1, "updated_at": "...", "items": [...]}` |
| `traffic_data.json` | Simulated vehicle counts, average speeds, rule-based congestion %, weather, timestamps | `{"version": 1, "updated_at": "...", "items": [...]}` |
| `incidents.json` | Reported incidents, severity, status workflow, reporter & resolution timestamps | `{"version": 1, "updated_at": "...", "items": [...]}` |
| `users.json` | Registered users & admins, bcrypt hashed passwords, roles, active flag | `{"version": 1, "updated_at": "...", "items": [...]}` |
| `notifications.json` | In-app alerts for high congestion, critical incidents, and status updates | `{"version": 1, "updated_at": "...", "items": [...]}` |

---

## 3. Rule-Based Congestion Monitoring Engine

No ML/AI models are used. Traffic congestion is computed deterministically and transparently:

$$\text{congestion\_pct} = \min\left(100,\; \text{round}\left(\frac{\text{vehicle\_count}}{\text{road\_capacity}} \times 100,\; 2\right)\right)$$

Thresholds are configurable via environment variables (`CONGESTION_LOW_MAX_PCT` and `CONGESTION_MEDIUM_MAX_PCT`):
- **Low:** `< 40.0%`
- **Medium:** `40.0% – 69.9%`
- **High:** `>= 70.0%` (automatically creates a `high_congestion` alert in `notifications.json`)

---

## 4. API Endpoints (`/api/v1`)

| Domain | Endpoints | Access |
|---|---|---|
| **Health & Metrics** | `GET /health`, `GET /api/v1/health`, `GET /metrics` | Public |
| **Auth** | `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me` | Public / Auth |
| **Dashboard** | `GET /api/v1/dashboard/summary` | Authenticated |
| **Traffic Monitoring** | `GET /api/v1/traffic/locations`, `GET /api/v1/traffic/readings`, `GET /api/v1/traffic/rules`, `GET /api/v1/traffic/trends`, `POST /api/v1/traffic/simulate` | Auth (Write/Simulate: Admin) |
| **Incidents** | `GET /api/v1/incidents`, `POST /api/v1/incidents`, `PATCH /api/v1/incidents/{id}/status`, `DELETE /api/v1/incidents/{id}` | Auth (Status/Delete: Admin) |
| **Notifications** | `GET /api/v1/notifications`, `PATCH /api/v1/notifications/{id}/read`, `POST /api/v1/notifications/read-all` | Authenticated |
