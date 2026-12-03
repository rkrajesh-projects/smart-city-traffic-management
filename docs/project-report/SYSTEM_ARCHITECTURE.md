# System Architecture Documentation

## 1. Architectural Style & Layers

The system follows a **layered, containerized client-server architecture** paired with an **observability & CI/CD plane**:

1. **Presentation Layer (React SPA + Nginx):**
   - Built with React 18, Vite 5, Tailwind CSS, Recharts, and React-Leaflet (OpenStreetMap).
   - In local development, Vite serves on port `5173` and connects directly to FastAPI on port `8000` via CORS.
   - In Docker production, `docker/frontend.Dockerfile` builds static assets into `nginx:1.27-alpine` listening on port `80`. `docker/nginx.conf` serves the SPA (`try_files $uri $uri/ /index.html`) and reverse-proxies `/api/`, `/docs`, `/openapi.json`, and `/metrics` to `http://backend:8000`.
2. **Application & API Layer (FastAPI + Uvicorn):**
   - Modular router architecture under `/api/v1` (`auth`, `health`, `dashboard`, `traffic`, `incidents`, `notifications`) plus root `/health` and `/metrics`.
   - Enforces Pydantic v2 schema validation, HS256 JWT authentication, `admin`/`user` RBAC, and Prometheus request instrumentation middleware.
3. **Domain Service Layer (`backend/app/services/`):**
   - `traffic_service.py`: Deterministic rule-based congestion computation, threshold classification, simulated corridor telemetry, location-status joins, KPI summary, and trend analytics.
   - `notification_service.py`: Alert creation and per-user `read_by` state management.
   - `seed_service.py`: Idempotent Chennai baseline dataset seeding.
4. **Persistence Layer (`backend/app/storage/`):**
   - Generic `JsonStorageService` + `StorageRegistry` managing 5 JSON collection files (`traffic_locations.json`, `traffic_data.json`, `incidents.json`, `users.json`, `notifications.json`) with `threading.RLock`, `filelock.FileLock`, and atomic `os.fsync()` + `os.replace()`.
   - Backed in Docker by the named volume `traffic_json_data` mounted at `/app/data`.
5. **Observability Layer (`monitoring/`):**
   - **Prometheus (`v2.55.1`, port `9090`):** Scrapes `backend:8000/metrics` and `cadvisor:8080` every `15s`; evaluates 3 alert rules (`BackendApiDown`, `HighHttpErrorRate`, `HighApiLatencyP95`).
   - **cAdvisor (`v0.49.1`, internal port `8080`):** Exports Docker container CPU and working-set memory metrics.
   - **Grafana (`11.3.0`, port `3001`):** Auto-provisions Prometheus datasource and 8-panel `Smart City Traffic Control Room - Observability` dashboard (`prometheus_data` & `grafana_data` volumes).
6. **CI/CD & Cloud Deployment Layer (`.github/workflows/` & `docker/ec2-setup.sh`):**
   - `ci.yml` executes `backend-ci` (Ruff + Pytest), `frontend-ci` (Vitest + Vite build), and `docker-build` (`docker compose config -q` + image builds) on push/PR to `main`.
   - `deploy.yml` triggers on successful `CI Pipeline` completion on `main` (or manual dispatch), SSHing into AWS EC2 to sync `main`, materialize `.env` from GitHub Secrets, run `docker compose up -d --build --remove-orphans`, and verify `/health` and `/healthz`.

---

## 2. Runtime Topology & Port Mapping

| Service (`docker-compose.yml`) | Container Name | Image / Build | Internal Port | Host Port | Persistent Volume | Healthcheck |
|---|---|---|---|---|---|---|
| `backend` | `smart-traffic-backend` | `docker/backend.Dockerfile` (`python:3.11-slim`, non-root `appuser`) | `8000` | `8000` | `traffic_json_data:/app/data` | Python `urllib` `GET /health` |
| `frontend` | `smart-traffic-frontend` | `docker/frontend.Dockerfile` (`node:22-alpine` -> `nginx:1.27-alpine`) | `80` | `${FRONTEND_PORT:-80}` | None (stateless) | `wget http://127.0.0.1/healthz` |
| `cadvisor` | `smart-traffic-cadvisor` | `gcr.io/cadvisor/cadvisor:v0.49.1` | `8080` | Internal | Host `/`, `/var/run`, `/sys`, `/var/lib/docker` (ro) | None (`privileged: true`) |
| `prometheus` | `smart-traffic-prometheus` | `prom/prometheus:v2.55.1` | `9090` | `9090` | `prometheus_data:/prometheus` | `wget http://127.0.0.1:9090/-/healthy` |
| `grafana` | `smart-traffic-grafana` | `grafana/grafana:11.3.0` | `3000` | `3001` | `grafana_data:/var/lib/grafana` | `wget http://127.0.0.1:3000/api/health` |

---

## 3. UI & Screenshot Documentation

During this audit, the Vite frontend dev server (`http://127.0.0.1:5173`) was started locally and inspected in a headless Chromium browser at `1440x900` desktop resolution. Two unauthenticated screens were captured as genuine screenshots in `docs/project-report/screenshots/`:

| Route | Screen Name | Auth Required | Screenshot Saved | Description & Observations |
|---|---|---|---|---|
| `/login` | Operator Sign In | Public | `docs/project-report/screenshots/01-login-page.png` | Dark split-screen layout: left hero panel describing Chennai Smart Traffic Control Room, JWT RBAC badge, and FastAPI/JSON storage footer; right sign-in card with Email, Password, Sign In button, and Register link. Shows minor UTF-8 mojibake (`â€“`, `Â·`) in static text. |
| `/register` | Create Operator Account | Public | `docs/project-report/screenshots/02-register-page.png` | Dark centered card for standard `user` self-registration with Full Name, Email, Password (min 8 chars), Confirm Password, Create Account button, and Sign In link. Clean layout with zero encoding defects. |
| `/` | Control Dashboard | Authenticated | *Not captured* | Requires running Python 3.11 FastAPI backend. Displays 5 KPI cards, Recharts BarChart & donut PieChart, 5 recent incidents, and location-wise status table (`DashboardPage.jsx`). |
| `/monitoring` | Traffic Monitoring | Authenticated | *Not captured* | Requires backend. Displays simulated telemetry banner, 10s polling toggle, search/zone/level filters, corridor table, and Admin Simulate/Add/Delete controls (`MonitoringPage.jsx`). |
| `/map` | Interactive Map | Authenticated | *Not captured* | Requires backend. Leaflet + OpenStreetMap view (`[13.01, 80.21]`, zoom 11) with congestion-colored corridor markers, severity-colored incident markers, and Corridor Details inspector (`TrafficMapPage.jsx`). |
| `/incidents` | Incident Management | Authenticated | *Not captured* | Requires backend. Filterable incident table, Report Incident modal, Inspect modal with Admin workflow status transitions, and Delete confirmation (`IncidentsPage.jsx`). |
| `/trends` | Congestion Trends | Authenticated | *Not captured* | Requires backend. Active rule formula/thresholds card, Recharts historical congestion LineChart, and per-location min/max/avg statistics table (`TrafficTrendsPage.jsx`). |
| `/notifications` | Notifications | Authenticated | *Not captured* | Requires backend. Unread-only toggle, Mark All Read, and severity-badged alert cards (`NotificationsPage.jsx`). |
