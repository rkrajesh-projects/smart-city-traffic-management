# Complete Technical Documentation

## 1. Backend Implementation (`backend/app/`)

### 1.1 Application Entrypoint & Lifecycle (`backend/app/main.py`)
The backend uses an application factory pattern `create_app(settings_override: Settings | None = None) -> FastAPI` so both production Uvicorn startup (`app = create_app()`) and isolated Pytest fixtures share identical wiring.

Key responsibilities in `create_app`:
1. **Lifespan Seeding (`lifespan` context manager):** On startup, resolves `StorageRegistry` for `settings.data_dir` and calls `seed_initial_data(storage, settings)` idempotently.
2. **Test Dependency Overrides:** When `settings_override` is supplied, overrides `get_settings` and `get_storage_registry` via `app.dependency_overrides`.
3. **CORS Middleware:** Configures `CORSMiddleware` with `allow_origins=settings.cors_origin_list`, `allow_credentials=True`, `allow_methods=["*"]`, `allow_headers=["*"]`.
4. **Prometheus HTTP Metrics Middleware:** Wraps every HTTP request using `time.perf_counter()`, recording:
   - `smart_traffic_http_requests_total` (`Counter` with labels `method`, `path`, `status_code`)
   - `smart_traffic_http_request_duration_seconds` (`Histogram` with labels `method`, `path`)
   - Uses `route.path` from `request.scope.get("route")` to avoid high-cardinality URL parameter label explosion.
5. **Global Storage Exception Handler:** Catches `StorageError` subclasses (`StorageLockTimeoutError`, `StorageCorruptedError`) and returns `HTTP 500` JSON `{"detail": "JSON storage error: ..."}`.
6. **Routing & Observability Endpoints:**
   - Mounts `api_v1_router` under `settings.api_v1_prefix` (default `/api/v1`).
   - Exposes `GET /health` (root health check) and `GET /metrics` (`prometheus_client.generate_latest()`).
   - Serves OpenAPI schema at `/openapi.json`, Swagger UI at `/docs`, and ReDoc at `/redoc`.

### 1.2 Configuration Management (`backend/app/config.py`)
`Settings` inherits from `pydantic_settings.BaseSettings` and loads environment variables from `PROJECT_ROOT/.env` and `BACKEND_ROOT/.env` (UTF-8, `extra="ignore"`).

- **Path Resolution Validator (`_resolve_relative_path`):** Resolves relative `DATA_DIR` values (e.g., `./backend/data`) relative to `PROJECT_ROOT`.
- **Threshold Validator (`_validate_thresholds`):** Ensures `0.0 < congestion_low_max_pct < congestion_medium_max_pct <= 100.0`, raising `ValueError` otherwise.
- **Production JWT Secret Guard (`get_effective_jwt_secret`):**
  - Rejects empty or `CHANGE_ME*` secrets with `RuntimeError` when `APP_ENV == "production"`.
  - Generates an ephemeral 32-byte hex secret (`secrets.token_hex(32)`) with a `RuntimeWarning` in development/testing if unset.
- **Singleton Caching:** `get_settings()` uses `@lru_cache(maxsize=1)`.

### 1.3 Security & RBAC (`backend/app/security.py`)
- **Password Hashing:** `hash_password()` uses `bcrypt.gensalt(rounds=12)` and `bcrypt.hashpw()`. `verify_password()` uses `bcrypt.checkpw()` and catches `ValueError` to return `False` on malformed hashes.
- **JWT Token Creation & Validation:**
  - `create_access_token(user, settings)` encodes `{"sub": user.id, "email": str(user.email), "role": user.role, "iat": ..., "exp": ...}` using `PyJWT` (`HS256`, default TTL `60` minutes).
  - `decode_access_token(token, settings)` raises `HTTP 401` on `jwt.ExpiredSignatureError` ("Access token has expired.") or `jwt.InvalidTokenError` ("Invalid authentication credentials.").
- **Dependency-Injected RBAC:**
  - `bearer_scheme = HTTPBearer(auto_error=False)`
  - `get_current_user`: Extracts Bearer token, decodes JWT, looks up `storage.users.get_by_id(sub)`, and checks `user.is_active`. Returns `HTTP 401` if missing, invalid, or inactive.
  - `require_admin`: Depends on `get_current_user` and verifies `current_user.role == "admin"`, else raises `HTTP 403` ("Administrator privileges required for this operation.").
  - `to_public_user`: Projects `UserRecord` to `UserPublic`, stripping `hashed_password`.

### 1.4 JSON Storage Engine (`backend/app/storage/json_store.py` & `repositories.py`)
`JsonStorageService[ModelT]` is a generic persistence engine parameterized by a Pydantic `BaseModel`:
- **Envelope Format:** Each `.json` file stores `{"version": 1, "updated_at": "<ISO-8601 UTC>", "items": [...]}`.
- **Two-Level Locking (`_locked`):**
  1. Acquires an in-process per-file `threading.RLock` (retrieved via `_REGISTRY_GUARD` from `_THREAD_LOCKS`).
  2. Acquires an OS-level advisory lock via `filelock.FileLock` on `<filename>.json.lock` with timeout `lock_timeout` (default `10.0s`).
  - Fixed lock acquisition order (`RLock` -> `FileLock`) prevents deadlocks.
- **Atomic Writes (`_write_items_unlocked`):**
  1. Validates every record with `self.item_model.model_validate(item)`.
  2. Serializes to JSON (`indent=2`, UTF-8) into a hidden sibling temp file `.<filename>.tmp.<uuid4_hex>`.
  3. Calls `handle.flush()` and `os.fsync(handle.fileno())`.
  4. Atomically replaces the target file via `os.replace(tmp_path, self.file_path)`.
  5. Unlinks `tmp_path` on exception.
- **Collection Registry (`StorageRegistry`):** Binds 5 `JsonStorageService` instances cached per `(resolved_dir, lock_timeout)` via `@lru_cache(maxsize=4)`:
  - `locations` -> `traffic_locations.json` (`TrafficLocationRecord`)
  - `traffic_data` -> `traffic_data.json` (`TrafficReadingRecord`)
  - `incidents` -> `incidents.json` (`IncidentRecord`)
  - `users` -> `users.json` (`UserRecord`)
  - `notifications` -> `notifications.json` (`NotificationRecord`)

### 1.5 Business Services (`backend/app/services/`)
- **`traffic_service.py`:** Implements rule configuration (`get_rules_config`), utilization calculation (`compute_congestion_pct`), threshold classification (`classify_congestion`), reading ingestion with automatic `High` congestion notification (`record_traffic_reading`), simulated corridor telemetry generator (`simulate_corridor_readings`), location status join (`build_location_statuses`), dashboard KPI aggregation (`build_dashboard_summary`), and historical statistics/trend series (`build_traffic_trends`).
- **`notification_service.py`:** Implements `create_notification`, `list_user_notifications` (combines user-targeted `user_id == current` and broadcast `user_id is None`, computing per-user `is_read` from `read_by`), `mark_notification_read`, and `mark_all_notifications_read`.
- **`seed_service.py`:** Idempotently populates empty collections on startup: optional `INITIAL_ADMIN_*` and `INITIAL_OPERATOR_*` accounts (only if non-empty and not `CHANGE_ME*`), 8 Chennai corridors (`CHN-ANNA`, `CHN-OMR`, `CHN-KOY`, `CHN-VEL`, `CHN-ADY`, `CHN-POR`, `CHN-PAR`, `CHN-TAM`), 24 historical simulated readings (3 steps per corridor at -45m, -30m, -15m), 4 sample incidents (`INC-CHN-1001`..`1004`), and 2 broadcast notifications.

---

## 2. Frontend Implementation (`frontend/src/`)

### 2.1 Routing & Context Architecture
- **Entry (`main.jsx` -> `App.jsx`):** Wraps the app in `ThemeProvider` -> `ToastProvider` -> `AuthProvider` -> `BrowserRouter`.
- **Routes (`AppRoutes` in `App.jsx`):**
  - Public: `/login` (`LoginPage`), `/register` (`RegisterPage`)
  - Protected (`ProtectedRoute` -> `Layout` outlet):
    - `/` (`DashboardPage`)
    - `/monitoring` (`MonitoringPage`)
    - `/map` (`TrafficMapPage`)
    - `/incidents` (`IncidentsPage`)
    - `/trends` (`TrafficTrendsPage`)
    - `/predictions` (`Navigate` redirect to `/trends`)
    - `/notifications` (`NotificationsPage`)
  - Fallback `*` redirects to `/`.

### 2.2 State & API Client (`frontend/src/services/api.js` & `context/`)
- **`api.js`:** Centralized `fetch` wrapper reading `VITE_API_BASE_URL` (default `http://127.0.0.1:8000/api/v1`), persisting JWT & user profile in `localStorage` under `sctm_access_token` and `sctm_user`. Automatically triggers `unauthorizedHandler` on HTTP `401` for authenticated requests and parses FastAPI `detail` strings or Pydantic validation arrays into `ApiError`.
- **`AuthContext.jsx`:** Validates existing token on mount via `GET /auth/me`, exposes `login`, `register`, `logout`, `isAuthenticated`, `isAdmin`, and `sessionExpiredMessage`.
- **`ThemeContext.jsx`:** Persists Dark/Light mode under `localStorage` key `sctm_theme` (default `'dark'`), toggling `class="dark"` on `document.documentElement`. Custom Tailwind `control` palette uses `#000000` (`bg`), `#070709` (`surface`), `#0c0c0f` (`card`), `#1f1f23` (`border`).
- **`ToastContext.jsx`:** Auto-dismissing (4.5s) bottom-right toast stack (`success`, `error`, `info`).

### 2.3 Pages & UI Components
- **`Layout.jsx`:** Responsive collapsible sidebar + sticky top header. Polls unread notification count every 30s and listens to `window` custom event `sctm:notifications-updated` for immediate badge updates after incident/simulation/read actions.
- **`DashboardPage.jsx`:** Polls `GET /dashboard/summary` and `GET /incidents` every 15s. Renders 5 KPI cards, a Recharts `BarChart` (corridor congestion %), a Recharts donut `PieChart` (Low/Medium/High distribution), 5 recent incidents, and a location-wise traffic status table.
- **`MonitoringPage.jsx`:** Polls `GET /traffic/locations` every 10s (toggleable). Supports search, zone, and congestion level filtering. Admins see `Simulate Readings` (`POST /traffic/simulate`), `Add Corridor` modal (`POST /traffic/locations`), and row delete buttons (`ConfirmDialog` -> `DELETE /traffic/locations/{id}`).
- **`TrafficMapPage.jsx`:** React-Leaflet `MapContainer` centered on Chennai (`[13.01, 80.21]`, zoom `11`) with OpenStreetMap `TileLayer` (inverted dark-mode CSS filter in `index.css`). Renders corridor `CircleMarker`s (`radius=12`, green/amber/rose by congestion level) and open incident `CircleMarker`s (`radius=7`, offset by `0.0025 * ((idx % 3) + 1)` to avoid overlap) plus a side Corridor Details inspector.
- **`IncidentsPage.jsx`:** Search + status + severity filters (server-side query params), incident table, `Report Traffic Incident` modal (all users), `Inspect` detail modal with Admin status update form (`PATCH /incidents/{id}/status`), and Admin delete confirmation.
- **`TrafficTrendsPage.jsx`:** Polls `GET /traffic/trends` every 10s (toggleable). Displays active formula & threshold badges, corridor filter dropdown, Recharts `LineChart` of chronological `congestion_pct`, and per-location statistics table (readings count, avg %, min/max %, avg speed, high alerts, latest status).
- **`NotificationsPage.jsx`:** Lists alerts with `Unread Only` filter, single `Mark Read`, and `Mark All Read` controls.

---

## 3. Environment Variables & Configuration

Defined in `.env.example`, `frontend/.env.example`, and `docker-compose.yml`:

| Variable | Default (`.env.example` / `config.py`) | Purpose |
|---|---|---|
| `APP_NAME` | `Smart City Traffic Management API` | FastAPI OpenAPI title & health response service name |
| `APP_ENV` | `development` (`production` in Compose) | Controls strict `JWT_SECRET_KEY` check |
| `DEBUG` | `true` (`false` in Compose) | Debug flag in Settings |
| `API_V1_PREFIX` | `/api/v1` | Router prefix for v1 API endpoints |
| `CORS_ORIGINS` | `http://localhost:5173,...` | Comma-separated allowed CORS origins |
| `DATA_DIR` | `./backend/data` (`/app/data` in Docker) | Directory holding the 5 JSON collection files |
| `STORAGE_LOCK_TIMEOUT_SECONDS` | `10` | Thread & file lock acquisition timeout in seconds |
| `CONGESTION_LOW_MAX_PCT` | `40.0` | Upper exclusive bound (%) for `Low` congestion |
| `CONGESTION_MEDIUM_MAX_PCT` | `70.0` | Upper exclusive bound (%) for `Medium` congestion |
| `JWT_SECRET_KEY` | `""` (`CHANGE_ME...` placeholder) | HMAC-SHA256 signing secret (required in production) |
| `JWT_ALGORITHM` | `HS256` | JWT signing algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` | JWT expiration duration in minutes |
| `INITIAL_ADMIN_EMAIL` | `admin@smartcity-chennai.local` | Bootstrap admin email if `users.json` is empty |
| `INITIAL_ADMIN_PASSWORD` | `""` | Bootstrap admin password (skipped if blank or `CHANGE_ME*`) |
| `INITIAL_OPERATOR_EMAIL` | `operator@smartcity-chennai.local` | Bootstrap operator email if `users.json` is empty |
| `INITIAL_OPERATOR_PASSWORD` | `""` | Bootstrap operator password (skipped if blank or `CHANGE_ME*`) |
| `VITE_API_BASE_URL` | `http://localhost:8000/api/v1` (`/api/v1` in Docker) | Frontend API base URL baked at Vite build time |
| `VITE_APP_TITLE` | `Chennai Smart Traffic Control Room` | Frontend application title build arg |
| `FRONTEND_PORT` | `80` (Docker Compose) | Host port mapped to Nginx container port `80` |
| `GF_SECURITY_ADMIN_USER` | `admin` | Grafana admin username |
| `GF_SECURITY_ADMIN_PASSWORD` | Required in Compose | Grafana admin password |

---

## 4. Installation and Execution Procedures

### 4.1 Local Development (Windows PowerShell / Linux)
1. Copy `.env.example` to `.env` and set `JWT_SECRET_KEY` and bootstrap passwords (`INITIAL_ADMIN_PASSWORD`, `INITIAL_OPERATOR_PASSWORD`).
2. **Backend:** Requires **Python 3.11** (code uses PEP 604 `X | Y` unions in `config.py`, `main.py`, `security.py` without `from __future__ import annotations`, so Python 3.10+ is required and 3.11 is the CI/Docker target):
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   .\.venv\Scripts\python.exe -m app.seed
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
   ```
3. **Frontend:** Requires Node.js 22 (or compatible LTS):
   ```powershell
   cd frontend
   npm ci
   npm run dev
   ```
   Access UI at `http://127.0.0.1:5173` and Swagger UI at `http://127.0.0.1:8000/docs`.

### 4.2 Containerized Stack (`docker compose`)
```bash
cp .env.example .env
# Edit .env: set strong JWT_SECRET_KEY and GF_SECURITY_ADMIN_PASSWORD
docker compose up -d --build
```
Exposed ports: Frontend Nginx (`80`), Backend FastAPI (`8000`), Prometheus (`9090`), Grafana (`3001`), plus cAdvisor (`8080` internal).
