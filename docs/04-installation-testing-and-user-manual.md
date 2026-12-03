# Testing Documentation, Installation Guide & User Manual

## 14. Testing Documentation

### Automated Backend Tests (`backend/tests/`)
Run with `pytest -v` inside `backend/`:
- **`test_json_storage.py` (6 tests):** File initialization, CRUD, Pydantic validation blocking bad data, explicit `StorageCorruptedError`, atomic temp-file cleanup, **10-thread × 20-write** concurrency, and **4-process × 15-write** multiprocessing concurrency.
- **`test_auth_and_rbac.py` (3 tests):** User registration, duplicate email `409`, login JWT issuance, invalid credentials/token `401`, and RBAC `403` enforcement for non-admin users.
- **`test_traffic_and_dashboard.py` (3 tests):** 8 Chennai corridors & search filtering, corridor CRUD (`201`/`409`/`404`/`204`), telemetry simulation, high-congestion alert creation, and dashboard aggregation.
- **`test_incidents_and_notifications.py` (2 tests):** Incident reporting, admin workflow progression (`Reported` -> `Resolved`), automatic notifications, and mark-read / mark-all-read operations.
- **`test_monitoring_rules_and_trends.py` (3 tests):** Rule-based formula (`vehicle_count / road_capacity * 100`), configurable thresholds, `/api/v1/traffic/rules`, `/api/v1/traffic/trends`, `/health`, Swagger `/docs`, and Prometheus `/metrics`.

### Automated Frontend Tests (`frontend/src/test/`)
Run with `npm test` inside `frontend/`:
- **`AuthPages.test.jsx`:** Login form validation + API call; registration password mismatch validation.
- **`DashboardAndMonitoring.test.jsx`:** Live dashboard summary rendering; corridor search filtering and admin controls.
- **`IncidentsAndTrends.test.jsx`:** Incident reporting modal submission; rule-based threshold & trend rendering; notification mark-read action.

### DevOps Configuration Tests (`tests/test_devops_configs.py`)
Validates YAML and JSON structure of `docker-compose.yml`, `prometheus.yml`, `alert_rules.yml`, Grafana dashboard JSON, and GitHub Actions workflows.

---

## 15. Installation Guide

### Option A: Local Development on Windows 10/11 (PowerShell)

1. **Create `.env` from template (from the repository root):**
   ```powershell
   cd <path-to-repo>\smart-city-traffic-management
   Copy-Item .env.example .env
   Copy-Item frontend\.env.example frontend\.env
   # Edit .env to set JWT_SECRET_KEY and INITIAL_ADMIN_PASSWORD if needed
   ```
2. **Start Backend (Terminal 1):**
   ```powershell
   cd <path-to-repo>\smart-city-traffic-management\backend
   py -3.11 -m venv venv
   .\venv\Scripts\python.exe -m pip install -r requirements.txt
   .\venv\Scripts\python.exe -m app.seed
   .\venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
   ```
3. **Start Frontend (Terminal 2):**
   ```powershell
   cd <path-to-repo>\smart-city-traffic-management\frontend
   npm ci
   npm run dev
   ```
4. **Access:**
   - Control Room UI: `http://127.0.0.1:5173`
   - Swagger API Docs: `http://127.0.0.1:8000/docs`

### Option B: Full Docker Compose Stack (Local Docker Desktop or Linux/EC2)

```bash
cd smart-city-traffic-management
cp .env.example .env
# Set strong JWT_SECRET_KEY and GF_SECURITY_ADMIN_PASSWORD in .env
docker compose up -d --build
```
- **Control Room UI:** `http://localhost` (port `80`)
- **Backend API & Swagger:** `http://localhost:8000/docs`
- **Prometheus:** `http://localhost:9090`
- **Grafana:** `http://localhost:3001`

---

## 16. User Manual

1. **Sign In / Register:** Open `/register` to create an operator (`user`) account, or sign in with your configured Admin credentials on `/login`.
2. **Control Dashboard (`/`):** View active Chennai corridors, simulated vehicle counts, city-wide average congestion %, open/resolved incidents, Recharts visualizations, and location-wise status.
3. **Traffic Monitoring (`/monitoring`):** Filter corridors by name, zone, or congestion level; toggle 10-second live polling; Admins can trigger `Simulate Readings` or add/delete corridors.
4. **Interactive Map (`/map`):** Inspect color-coded corridor and incident markers across Chennai on OpenStreetMap; click any marker to view live telemetry and corridor incidents.
5. **Incident Management (`/incidents`):** Report accidents, breakdowns, construction, signal failures, or roadblocks; Admins can progress statuses (`Reported` → `Under Investigation` → `In Progress` → `Resolved`) and delete records.
6. **Congestion Trends (`/trends`):** Inspect the active rule-based formula, configurable thresholds, historical congestion line chart, and location-wise min/max/avg statistics.
7. **Notifications (`/notifications`):** Review high-congestion and incident alerts; mark individual or all alerts as read.
