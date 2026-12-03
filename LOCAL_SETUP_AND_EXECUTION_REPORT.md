# Local Setup and Execution Report — Smart City Traffic Management

**Project Name:** Smart City Traffic Congestion Monitoring and Incident Management System (*Chennai Smart Traffic Control Room*)  
**Repository:** `https://github.com/rkrajesh-projects/smart-city-traffic-management.git`  
**Operating System:** Windows  
**Verification Date:** December 3, 2026  

---

## 1. Project Overview

This project (originally built as a **Naan Mudhalvan – DevOps Academic Project**) is a full-stack web application and containerized DevOps platform targeting **Chennai, Tamil Nadu, India**. It monitors simulated urban traffic telemetry across eight major arterial corridors (`CHN-ANNA`, `CHN-OMR`, `CHN-KOY`, `CHN-VEL`, `CHN-ADY`, `CHN-POR`, `CHN-PAR`, `CHN-TAM`), classifies congestion levels (`Low`, `Medium`, `High`) deterministically using configurable vehicle-count-to-capacity thresholds, plots corridors and open incidents on an interactive OpenStreetMap view, manages citizen/operator incident reporting and admin triage workflows, and delivers in-app notifications.

---

## 2. Technologies Identified

| Layer | Technologies & Verified Versions |
|---|---|
| **Frontend** | React `18.3.1`, React DOM `18.3.1`, React Router DOM `6.28.0`, Vite `5.4.11`, Tailwind CSS `3.4.15`, PostCSS `8.4.49`, Autoprefixer `10.4.20`, Recharts `2.13.3`, Leaflet `1.9.4`, React-Leaflet `4.2.1`, Lucide React `0.460.0` |
| **Backend** | Python `3.11.9`, FastAPI `0.115.6`, Uvicorn `0.32.1`, Pydantic `2.10.3`, Pydantic Settings `2.6.1`, `python-dotenv 1.0.1`, `email-validator 2.2.0` |
| **Auth & Security** | PyJWT `2.10.1` (`HS256`), `bcrypt 4.2.1` (salted 12 rounds), FastAPI `HTTPBearer` |
| **Persistence** | Custom `JsonStorageService` (`filelock 3.16.1`, `threading.RLock`, `os.fsync()`, atomic `os.replace()`) over 5 JSON collection files |
| **Observability** | `prometheus-client 0.21.1`, Prometheus `v2.55.1`, cAdvisor `v0.49.1`, Grafana `11.3.0` |
| **DevOps & Deployment** | Docker, Docker Compose, Nginx `1.27-alpine`, GitHub Actions (`ci.yml`, `deploy.yml`), AWS EC2 Ubuntu `22.04`/`24.04` |
| **Testing & Linting** | Pytest `8.3.4`, `httpx 0.28.1`, Ruff `0.8.3`, Vitest `2.1.8` (`v2.1.9` runtime), React Testing Library `16.1.0`, `jsdom 25.0.1` |

---

## 3. System Requirements

### Inspected Local Machine vs. Project Requirements

| Tool | Project Requirement | Initial Local State | Final State |
|---|---|---|---|
| **Python** | `3.11` (per `backend.Dockerfile`, `ci.yml`, `backend/.venv/pyvenv.cfg`) | Missing (`3.13.14` and `3.9.13` only; `backend/.venv` targeted another machine's Python 3.11 path) | **Installed Python `3.11.9`** via `winget` + created `backend/venv` |
| **Node.js & npm** | Node `22` (Docker/CI) | Installed (`Node v24.14.1`, `npm 11.11.0`, `frontend/node_modules` already present) | **Verified working** (Vitest + Vite Dev Server pass) |
| **Git** | Any modern Git | Installed (`2.53.0.windows.1`) | **Verified working** |
| **PostgreSQL / DB** | **Not required** (uses JSON files) | N/A | **N/A** |
| **Docker** | Optional (required only for Compose stack) | CLI `29.8.0` installed; Docker Desktop daemon stopped | Not used for native local run |

---

## 4. Installation Procedure

1. **Install Python 3.11.9** (matching the project's pinned runtime version):
   ```powershell
   winget install --id Python.Python.3.11 --exact --silent --accept-package-agreements --accept-source-agreements
   ```
2. **Create a clean local virtual environment (`backend/venv`) and install pinned dependencies** (from the repository root):
   ```powershell
   & "$env:LOCALAPPDATA\Programs\Python\Python311\python.exe" -m venv backend\venv
   .\backend\venv\Scripts\python.exe -m pip install --upgrade pip
   .\backend\venv\Scripts\python.exe -m pip install -r backend\requirements.txt
   ```
3. **Frontend Dependencies:** `frontend\node_modules` was already populated in the archive and verified via `npm test` (on a fresh clone, run `npm ci` inside `frontend/`).

---

## 5. Environment Configuration

Created two gitignored local environment files directly from the repository templates without inventing secrets or passwords:

1. **Root `.env` (copied from `.env.example`):**
   - `APP_NAME=Smart City Traffic Management API`
   - `APP_ENV=development` (`DEBUG=true`, `API_V1_PREFIX=/api/v1`)
   - `CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000`
   - `DATA_DIR=./backend/data`, `STORAGE_LOCK_TIMEOUT_SECONDS=10`
   - `CONGESTION_LOW_MAX_PCT=40.0`, `CONGESTION_MEDIUM_MAX_PCT=70.0`
   - `JWT_SECRET_KEY=CHANGE_ME_GENERATE_WITH_OPENSSL_RAND_HEX_32` — in `development` mode, `backend/app/config.py` (`get_effective_jwt_secret()`) detects the `CHANGE_ME` placeholder and generates an ephemeral 32-byte hex signing key per process.
   - `INITIAL_ADMIN_PASSWORD` / `INITIAL_OPERATOR_PASSWORD` left as template placeholders (skipped by `seed_service.py`).
2. **Frontend `frontend/.env` (copied from `frontend/.env.example`):**
   - `VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1`
   - `VITE_APP_TITLE=Chennai Smart Traffic Control Room`

---

## 6. Database Setup

This project does **not** use PostgreSQL, MySQL, SQLite, or MongoDB. Persistence is handled by `JsonStorageService` (`backend/app/storage/json_store.py`) across **5 JSON files** in `backend/data/`:

| File | Repository Baseline Count | Notes |
|---|---|---|
| `traffic_locations.json` | **8** | Pre-seeded Chennai corridors (`CHN-ANNA` .. `CHN-TAM`) |
| `traffic_data.json` | **24** | Pre-seeded simulated telemetry (3 historical intervals per corridor) |
| `incidents.json` | **4** | Pre-seeded incidents (`INC-CHN-1001` .. `INC-CHN-1004`) |
| `users.json` | **0** | Restored to clean empty array (`items: []`) prior to GitHub preparation |
| `notifications.json` | **2** | Pre-seeded broadcast alerts (`critical_incident`, `high_congestion`, `read_by: []`) |

---

## 7. Commands to Run the Application

If `node`/`npm` are not in your default user PATH, prepend `C:\Program Files\nodejs` first:

**Terminal 1 — Start FastAPI Backend (Port `8000`):**
```powershell
cd backend
.\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

**Terminal 2 — Start React Vite Frontend (Port `5173`):**
```powershell
$env:PATH = "C:\Program Files\nodejs;$env:PATH"
cd frontend
npm run dev
```

---

## 8. Frontend URL

- **Control Room Web App:** `http://127.0.0.1:5173` (routes: `/login`, `/register`, `/`, `/monitoring`, `/map`, `/incidents`, `/trends`, `/notifications`)

---

## 9. Backend URL

- **Backend Root:** `http://127.0.0.1:8000`
- **REST API v1 Base:** `http://127.0.0.1:8000/api/v1`
- **Swagger UI:** `http://127.0.0.1:8000/docs`
- **ReDoc:** `http://127.0.0.1:8000/redoc`
- **Prometheus Metrics:** `http://127.0.0.1:8000/metrics`

---

## 10. API Verification

Verified directly against the running Uvicorn process (`http://127.0.0.1:8000`):
- `GET /health`: **HTTP 200 OK** — `status: "healthy"`, `storage_backend: "json_files"`, all 5 JSON collections accessible.
- `GET /docs`: **HTTP 200 OK** — Swagger UI loaded.
- `GET /metrics`: **HTTP 200 OK** — Prometheus metrics (`smart_traffic_http_requests_total`, `smart_traffic_http_request_duration_seconds`) exported.
- Live UI API calls (`/api/v1/auth/register`, `/auth/me`, `/dashboard/summary`, `/traffic/locations`, `/traffic/trends`, `/incidents`, `/notifications`) all returned **HTTP 2xx** when registering with a standard email domain.

---

## 11. Tested Functionalities

All implemented features were exercised in a headless Chromium browser (`1440x900`) against the live backend:

| Feature / Page | Verification Outcome | Demo vs. Live Data Notes |
|---|---|---|
| **User Registration (`/register`)** | **Works** (standard domains) | Verified registration and JWT redirect to `/` using a temporary test account (subsequently cleaned from `users.json` before GitHub prep); `.local` domains rejected with `422` (see Section 13). |
| **Control Dashboard (`/`)** | **Works** | Rendered 5 KPIs (`8` Locations, `12,732` Vehicles, `74.3%` High Avg Congestion, `3` Active / `1` Resolved Incidents), BarChart, Donut chart, Recent Incidents, and Location-Wise table. Data is **seeded simulated telemetry**. |
| **Traffic Monitoring (`/monitoring`)** | **Works** | Displayed `"Simulated Telemetry (No Live Cameras)"` badge, 8 Chennai corridors, and live search filtering (`"Guindy"` -> 1 row). Data is **simulated**. |
| **Interactive Map (`/map`)** | **Works** | Rendered OpenStreetMap Leaflet map (`643x498px`) with 8 corridor markers + 3 open incident markers and Corridor Details inspector (`CHN-ANNA`). |
| **Incident Management (`/incidents`)** | **Works** | Loaded 4 seeded incidents and opened/closed the `INC-CHN-1001` detail modal. |
| **Congestion Trends (`/trends`)** | **Works** | Rendered active rule formula & thresholds (`< 40%`, `40% - 69.9%`, `>= 70%`), 24-point historical LineChart, and 8-row Location-Wise Statistics table. |
| **Notifications & Theme (`/notifications`)** | **Works** | Loaded 2 broadcast alerts and verified Light/Dark theme toggle in header. |
| **Admin-Only UI Controls** | **Verified via Pytest** | `Simulate Readings`, `Add Corridor`, `Update Incident Status`, and `Delete` require an `admin` user; verified via automated Pytest suite (`test_auth_and_rbac.py`, `test_traffic_and_dashboard.py`, `test_incidents_and_notifications.py`). |
| **Signal Control / CV / ML / Routing / Emergency** | **Not Implemented** | Confirmed absent from codebase (see `docs/project-report/PROJECT_OVERVIEW.md`). |

---

## 12. Test Results

All automated test suites and static lint checks ran and **passed** in full under Python `3.11.9` and Node `v24.14.1`:

1. **Backend & DevOps Pytest (`backend\venv\Scripts\python.exe -m pytest -v . ..\tests`):**
   - **19 passed, 0 failed** (1 warning from Starlette `TestClient` `anyio.abc.BlockingPortal`) in `10.62s`:
     - `test_auth_and_rbac.py`: `3/3 PASSED`
     - `test_incidents_and_notifications.py`: `1/1 PASSED`
     - `test_json_storage.py`: `6/6 PASSED` (including 10-thread and 4-process concurrency tests)
     - `test_monitoring_rules_and_trends.py`: `3/3 PASSED`
     - `test_traffic_and_dashboard.py`: `3/3 PASSED`
     - `../tests/test_devops_configs.py`: `3/3 PASSED`
2. **Ruff Static Code Analysis (`backend\venv\Scripts\ruff.exe check app tests ..\tests`):**
   - **PASSED** (`All checks passed!`, exit code `0`).
3. **Frontend Vitest + React Testing Library (`npm test` inside `frontend/`):**
   - **3 test files, 7 tests PASSED** in `10.30s` (with mocked `api.js`):
     - `AuthPages.test.jsx`: `2/2 PASSED`
     - `DashboardAndMonitoring.test.jsx`: `2/2 PASSED`
     - `IncidentsAndTrends.test.jsx`: `3/3 PASSED`

---

## 13. Errors Encountered

1. **Broken Original `.venv` Path:** `backend/.venv` targeted another host's Python 3.11 installation path, and Python 3.11 was initially missing on this Windows host.
2. **`.local` Email Validation Failure (`HTTP 422`):** `POST /api/v1/auth/register` rejects `.local` domains with `"value is not a valid email address: The part after the @-sign is a special-use or reserved name that cannot be used with email."` because Pydantic `EmailStr` (`email-validator 2.2.0`) blocks the `.local` TLD—even though `.env.example` and `LoginPage.jsx` use `@smartcity-chennai.local` examples.
3. **Missing `.env` and `frontend/.env`:** Neither file existed in the extracted archive.
4. **Minor UI Visual / Encoding Quirks Observed in Browser:**
   - UTF-8 mojibake (`Â·`, `â€“`) in JSX strings across `Layout.jsx`, `LoginPage.jsx`, `DashboardPage.jsx`, `MonitoringPage.jsx`, `TrafficMapPage.jsx`, `IncidentsPage.jsx`.
   - Unreadable dark text inside Recharts dark-mode BarChart tooltip (`DashboardPage.jsx`).
   - Minor spacing/wrapping quirks (`ACTIVE INCIDENTS` header spacing on `/`, `In Progress` badge wrapping in incident modal, clipped placeholder in `/monitoring` search input, single oscillating multi-corridor line when `"All Chennai Corridors"` is selected on `/trends`).

---

## 14. Fixes Applied

Preserving the original implementation without rewriting application source code:
1. Installed **Python 3.11.9** via `winget`.
2. Created a fresh virtual environment at `backend/venv` (gitignored, preserving `backend/.venv` untouched) and installed pinned `backend/requirements.txt`.
3. Created `.env` from `.env.example` and `frontend/.env` from `frontend/.env.example`.
4. Used a standard `.com` domain for live browser verification and subsequently restored `backend/data/users.json` and `backend/data/notifications.json` (after backing up) to clean `HEAD` state prior to GitHub preparation.

---

## 15. Modified / Created Files

- **Untracked / Created Local Environment & Venv (gitignored):**
  - `.env` (created from `.env.example`)
  - `frontend/.env` (created from `frontend/.env.example`)
  - `backend/venv/` (Python `3.11.9` virtual environment)
- **Data Files Restored to Clean `HEAD` State:**
  - `backend/data/users.json` (`items: []`) and `backend/data/notifications.json` (`read_by: []`)
- **Documentation & Workflow Prep Files:**
  - `README.md`, `LOCAL_SETUP_AND_EXECUTION_REPORT.md`, `.github/workflows/deploy.yml`, `docs/04-installation-testing-and-user-manual.md`, `docs/project-report/*`
- **Application Source Code Modified:** **None** (`0` files in `backend/app/` or `frontend/src/` edited).

---

## 16. Remaining Problems

1. **No Default Seeded Admin Account Without `.env` Credentials:** `users.json` starts empty (`items: []`), and `INITIAL_ADMIN_EMAIL=admin@smartcity-chennai.local` in `.env.example` uses `.local`, which `EmailStr` rejects on `/auth/login`. To test Admin UI features locally, configure a non-`.local` `INITIAL_ADMIN_EMAIL` (e.g., `admin@smartcity-chennai.com`) + `INITIAL_ADMIN_PASSWORD` in `.env` before starting the backend with an empty `users.json`.
2. **Ephemeral JWT Secret in Dev Mode:** Leaving `JWT_SECRET_KEY` as `CHANGE_ME...` generates a new signing key each time Uvicorn restarts, logging out active browser sessions upon server restart. Generate a persistent secret (`openssl rand -hex 32` or `secrets.token_hex(32)`) before production deployment.
3. **Docker Stack Not Verified Live:** Docker Desktop daemon was not running on this machine, so the 5-container `docker-compose.yml` stack (Nginx + Prometheus + cAdvisor + Grafana) was validated structurally (`test_devops_configs.py`) but not started live.
4. **Source Code UI Bugs Left Intact:** UTF-8 mojibake (`Â·`, `â€“`), Recharts dark tooltip text contrast, and `.local` example emails in `.env.example` / `LoginPage.jsx` remain in source code per the non-modification rule.

---

## 17. Features Requiring External Credentials / Infrastructure

- **Docker Compose / Grafana:** Requires `JWT_SECRET_KEY` and `GF_SECURITY_ADMIN_PASSWORD` set in `.env`, plus Docker Desktop running.
- **GitHub Actions AWS EC2 Auto-Deploy (`.github/workflows/deploy.yml`):** Requires GitHub Repository Secrets: `EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`, `JWT_SECRET_KEY`, `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD`, `GF_SECURITY_ADMIN_USER`, `GF_SECURITY_ADMIN_PASSWORD`.
- **OpenStreetMap Tiles & Google Fonts:** Require outbound internet access from the browser (external tile/font CDN; no API key required).

---

## 18. Instructions to Stop and Restart the Application

### Stopping the Application
- If running interactively in PowerShell terminals: press **`Ctrl + C`** in both the Backend (`uvicorn`) and Frontend (`vite`) terminal windows.
- If stopping background processes from PowerShell:
  ```powershell
  Get-Process -Name python,node -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like "*uvicorn*" -or $_.CommandLine -like "*vite*" }
  # Terminate by specific PID shown in your terminal / Task Manager
  ```

### Restarting the Application
1. **Terminal 1 (Backend, from repository root):**
   ```powershell
   cd backend
   .\venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
   ```
2. **Terminal 2 (Frontend, from repository root):**
   ```powershell
   $env:PATH = "C:\Program Files\nodejs;$env:PATH"
   cd frontend
   npm run dev
   ```
3. Open **`http://127.0.0.1:5173`** in your browser.
