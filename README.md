# Smart City Traffic Congestion Monitoring and Incident Management System

**Chennai Smart Traffic Control Room** (*Naan Mudhalvan – DevOps Academic Project*)

**Repository:** `https://github.com/rkrajesh-projects/smart-city-traffic-management.git`

A full-stack Smart City Traffic Control Room application built with **React 18, Vite, Tailwind CSS, Recharts, Leaflet (OpenStreetMap), Python 3.11, FastAPI, Pydantic v2, JWT/bcrypt RBAC, concurrency-safe JSON file storage, Docker, GitHub Actions CI/CD, Prometheus, and Grafana**.

> **Data Transparency Note:** Traffic telemetry is **simulated corridor data** (or manually ingested readings) across eight seeded Chennai arterial junctions and is explicitly labeled **Simulated Corridor Telemetry** in API payloads and UI views. No live CCTV cameras, computer vision models, ML forecasting models, or physical traffic signal controllers are connected.

---

## Implemented Features

- **JWT Authentication & Role-Based Access Control (`admin` / `user`):** Self-registration (`user` role), salted `bcrypt` password hashing (12 rounds), HS256 JWT tokens, and FastAPI dependency guards (`get_current_user`, `require_admin`).
- **Control Room Dashboard (`/`):** KPI cards (locations, monitored vehicles, average congestion %, active/resolved incidents), Recharts bar chart and donut distribution chart, recent incidents feed, and location-wise status table with 15-second polling.
- **Traffic Corridor Monitoring (`/monitoring`):** Search, zone, and congestion-level filters across Chennai corridors, 10-second live polling toggle, plus Admin-only corridor CRUD and simulated reading generation (`Simulate Readings` with peak-hour and weather multipliers).
- **Rule-Based Congestion Engine & Trends (`/trends`):** Deterministic formula `congestion_pct = min(100, round((vehicle_count / road_capacity) * 100, 2))` with `.env`-configurable thresholds (`Low < 40%`, `Medium 40%–69.9%`, `High >= 70%`), historical line chart, and per-location statistics.
- **Interactive Geospatial Map (`/map`):** Leaflet + OpenStreetMap visualization centered on Chennai (`[13.01, 80.21]`) with congestion-colored corridor markers, severity-colored open incident markers, and a corridor detail inspector.
- **Incident Reporting & Workflow (`/incidents`):** Authenticated users report incidents (`INC-CHN-<6HEX>`); Admins advance statuses (`Reported` → `Under Investigation` → `In Progress` → `Resolved`) with resolution notes or delete records.
- **In-App Notifications (`/notifications`):** Automatic alerts emitted on `High` congestion, new/critical incidents, and status updates, with per-user read tracking (`read_by`) and 30-second unread badge polling.
- **Concurrency-Safe JSON Persistence (`backend/data/`):** Five schema-validated JSON collections (`traffic_locations.json`, `traffic_data.json`, `incidents.json`, `users.json`, `notifications.json`) protected by `threading.RLock`, `filelock.FileLock`, `os.fsync()`, and atomic `os.replace()`.
- **DevOps & Observability Stack:** Multi-stage Dockerfiles (`docker/`), Nginx reverse proxy, `docker-compose.yml` (backend, frontend, Prometheus, cAdvisor, Grafana), Prometheus alert rules, provisioned Grafana dashboard, and GitHub Actions CI/CD workflows (`.github/workflows/`).

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React `18.3.1`, Vite `5.4.11`, Tailwind CSS `3.4.15`, React Router DOM `6.28.0`, Recharts `2.13.3`, Leaflet `1.9.4` + React-Leaflet `4.2.1`, Lucide React `0.460.0` |
| **Backend** | Python `3.11`, FastAPI `0.115.6`, Uvicorn `0.32.1`, Pydantic `2.10.3`, Pydantic Settings `2.6.1`, PyJWT `2.10.1`, `bcrypt 4.2.1` |
| **Storage** | Custom `JsonStorageService` (`filelock 3.16.1`, `threading.RLock`, atomic `os.replace`) |
| **Monitoring** | `prometheus-client 0.21.1`, Prometheus `v2.55.1`, cAdvisor `v0.49.1`, Grafana `11.3.0` |
| **DevOps & CI/CD** | Docker, Docker Compose, Nginx `1.27-alpine`, GitHub Actions, AWS EC2 (Ubuntu 22.04/24.04) |
| **Testing & Lint** | Pytest `8.3.4`, `httpx 0.28.1`, Ruff `0.8.3`, Vitest `2.1.8`, React Testing Library `16.1.0` |

---

## Project Structure

```text
smart-city-traffic-management/
├── .github/workflows/      # CI (Ruff, Pytest, Vitest, Docker build) & AWS EC2 SSH deploy
├── backend/
│   ├── app/
│   │   ├── api/v1/         # Auth, dashboard, health, incidents, notifications, traffic routers
│   │   ├── schemas/        # Pydantic v2 models and validation schemas
│   │   ├── services/       # Rule-based congestion, simulation, notifications, demo seeding
│   │   └── storage/        # Thread- & process-safe JsonStorageService and StorageRegistry
│   ├── data/               # 5 JSON collections (locations, traffic_data, incidents, users, notifications)
│   ├── tests/              # 16 Pytest unit, concurrency, RBAC, and API tests
│   └── requirements.txt    # Pinned Python 3.11 dependencies
├── docker/                 # Backend/Frontend Dockerfiles, nginx.conf, ec2-setup.sh
├── docs/                   # Architecture, project report, DevOps, and installation docs
├── frontend/
│   ├── src/                # React pages, contexts, components, and API service
│   └── package.json        # Frontend dependencies and Vitest scripts
├── monitoring/             # Prometheus config/alert rules & Grafana provisioning/dashboard
├── tests/                  # DevOps YAML/JSON configuration validation tests (3 Pytest tests)
├── docker-compose.yml      # Multi-container orchestration
├── .env.example            # Root backend/Compose environment template
└── frontend/.env.example   # Frontend Vite environment template
```

---

## Local Setup Instructions (Windows)

### Prerequisites
- **Python 3.11** (required; source files use Python 3.10+ type unions and target Python `3.11`)
- **Node.js 22+** and **npm**
- **Git**

### 1. Configure Environment Files

Copy the templates without committing real secrets:

```powershell
Copy-Item .env.example .env
Copy-Item frontend\.env.example frontend\.env
```

- For local development (`APP_ENV=development`), `config.py` generates an ephemeral signing secret if `JWT_SECRET_KEY` still starts with `CHANGE_ME`. For persistent sessions across restarts, set a random 64-character hex string in `.env`.
- Note: Use a standard domain (e.g., `.com`) rather than `.local` when registering or configuring emails, as Pydantic `EmailStr` rejects `.local` special-use domains.

### 2. Install & Start Backend (Terminal 1)

```powershell
cd backend
py -3.11 -m venv venv
.\venv\Scripts\python.exe -m pip install --upgrade pip
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- Backend API: `http://127.0.0.1:8000/api/v1`
- Health Check: `http://127.0.0.1:8000/health`
- Swagger UI: `http://127.0.0.1:8000/docs`
- Prometheus Metrics: `http://127.0.0.1:8000/metrics`

### 3. Install & Start Frontend (Terminal 2)

```powershell
cd frontend
npm ci
npm run dev
```

- Control Room UI: `http://127.0.0.1:5173`

### Optional: Docker Compose Stack

```bash
cp .env.example .env
# Set strong JWT_SECRET_KEY and GF_SECURITY_ADMIN_PASSWORD in .env
docker compose up -d --build
```

Services: Frontend Nginx (`:80`), Backend FastAPI (`:8000`), Prometheus (`:9090`), Grafana (`:3001`), and cAdvisor (`:8080` internal).

---

## Verified Test Results

Executed locally on Windows (Python `3.11.9`, Node `v24.14.1`):

| Check | Command | Verified Result |
|---|---|---|
| **Backend & DevOps Pytest** | `cd backend && .\venv\Scripts\python.exe -m pytest -v . ..\tests` | **19 passed, 0 failed** (`16` backend tests + `3` DevOps config tests) in `10.62s` |
| **Python Static Linting** | `cd backend && .\venv\Scripts\ruff.exe check app tests ..\tests` | **All checks passed** (exit code `0`) |
| **Frontend Vitest + RTL** | `cd frontend && npm test` | **3 test files, 7 tests passed** in `10.30s` (with mocked `api.js`) |

---

## Known Limitations

- **Simulated Telemetry Only:** Traffic counts and speeds are generated by `simulate_corridor_readings()` or manual `POST /api/v1/traffic/readings` calls; no live cameras, IoT loop detectors, or computer vision models are integrated.
- **No AI/ML Forecasting, Signal Control, or Routing:** Congestion classification is strictly rule-based (`vehicle_count / road_capacity`). Traffic signal hardware management, emergency vehicle prioritization, and route optimization are not implemented.
- **Polling-Based Refresh:** Live UI updates use periodic HTTP polling (`10s`–`30s`) rather than WebSockets or Server-Sent Events.
- **Single-Host JSON Storage:** `JsonStorageService` rewrites the full JSON collection per mutation ($O(N)$ I/O), which is ideal for academic/demo scale rather than high-throughput multi-node workloads.
- **Email Validation Quirk (`.local`):** `EmailStr` (`email-validator 2.2.0`) rejects `.local` addresses with HTTP `422`, so `.env.example` placeholder emails (`@smartcity-chennai.local`) must be changed to standard domains (e.g., `.com`) when used for login/registration.
- **Minor UI Text & Styling Quirks:** A few JSX labels contain UTF-8 mojibake characters (`Â·`, `â€“`), and the dark-mode Recharts bar-chart tooltip displays dark text on a dark tooltip card.
- **Docker Stack Not Runtime-Tested Locally:** `docker-compose.yml`, Prometheus, Grafana, and GitHub Actions configs passed structural YAML/JSON validation, while live multi-container execution requires a running Docker daemon.
