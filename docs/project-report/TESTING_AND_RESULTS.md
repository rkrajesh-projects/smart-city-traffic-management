# Testing and Results Documentation

## 1. Test Suite Inventory

The repository contains three distinct automated test suites across backend, frontend, and DevOps infrastructure, plus static linting (`ruff`).

| Test Layer | Location | Tooling | Test Files | Test Cases | Execution Status (Verified Locally on Python 3.11.9) |
|---|---|---|---|---|---|
| **Backend Unit & API Integration** | `backend/tests/` | Pytest `8.3.4` + FastAPI `TestClient` (`httpx`) | 5 files | 16 tests | **PASSED (16/16)** |
| **DevOps Config Verification** | `tests/test_devops_configs.py` | Pytest `8.3.4` + `PyYAML` | 1 file | 3 tests | **PASSED (3/3)** |
| **Frontend Component & UI** | `frontend/src/test/` | Vitest `2.1.8` + React Testing Library `16.1.0` + `jsdom` | 3 files | 7 tests | **PASSED (7/7 in 10.30s)** |
| **Python Static Linting** | `backend/app`, `backend/tests`, `tests` | Ruff `0.8.3` | All `.py` | Lint rules | **PASSED (`All checks passed!`)** |

**Note on Test Coverage & Performance Testing:** No code coverage tool (`pytest-cov` / `@vitest/coverage-v8`) or load/performance benchmark suite (e.g., Locust/k6) is configured in `requirements.txt`, `package.json`, or `.github/workflows/ci.yml`. Therefore, test coverage percentages and throughput/latency benchmarks are **unmeasured / not available**.

---

## 2. Detailed Test Cases

### 2.1 Backend Unit & Concurrency Tests (`backend/tests/test_json_storage.py` — 6 tests)
1. `test_initialize_and_crud_operations`: Verifies file creation, empty list read, `append`, `get_by_id`, `update_by_id`, `delete_by_id`, and missing-delete `False`.
2. `test_pydantic_validation_blocks_invalid_writes`: Confirms negative `counter` raises `pydantic.ValidationError` and leaves existing JSON file untouched.
3. `test_corrupted_json_raises_explicit_error`: Writes malformed `{broken json` and expects `StorageCorruptedError`.
4. `test_no_temp_files_left_after_atomic_write`: Runs 5 sequential appends and asserts zero leftover `*.tmp.*` files.
5. `test_multithreaded_concurrent_writes_preserve_all_updates`: Spawns 10 threads $\times$ 20 appends (200 total) via `ThreadPoolExecutor`; asserts all 200 unique IDs persist.
6. `test_multiprocess_concurrent_writes_preserve_all_updates`: Spawns 4 processes $\times$ 15 appends (60 total) via `ProcessPoolExecutor`; asserts all 60 unique IDs persist.

### 2.2 Backend Auth & RBAC Integration Tests (`backend/tests/test_auth_and_rbac.py` — 3 tests)
1. `test_register_login_and_me_flow`: Registers user (`201`, `role="user"`, no `hashed_password` leaked), rejects duplicate email (`409`), logs in (`200`), and verifies `/api/v1/auth/me` (`200`).
2. `test_invalid_credentials_and_missing_token_rejected`: Asserts missing token, malformed JWT, and wrong login credentials all return `401`.
3. `test_rbac_blocks_regular_user_from_admin_endpoints`: Confirms regular `user` gets `403` on `POST /traffic/locations` and `POST /traffic/simulate`, while `admin` receives `201`.

### 2.3 Backend Traffic & Dashboard API Tests (`backend/tests/test_traffic_and_dashboard.py` — 3 tests)
1. `test_seeded_chennai_locations_and_filters`: Verifies 8 seeded corridors with `data_source == "simulated"` and `?search=Guindy` returning `CHN-ANNA`.
2. `test_traffic_location_crud_lifecycle`: Tests `POST` (`201`), duplicate code (`409`), `GET` (`200`), `PATCH` (`200`), `DELETE` (`204`), and subsequent `GET` (`404`).
3. `test_simulate_readings_and_dashboard_updates_from_storage`: Verifies dashboard KPIs, `POST /traffic/simulate` (`weather_condition="Heavy Rain"`, `hour_override=18` returning 8 readings), `GET /traffic/readings?limit=10`, and high-congestion `POST /traffic/readings` emitting a `high_congestion` notification.

### 2.4 Backend Incident & Notification Tests (`backend/tests/test_incidents_and_notifications.py` — 1 test)
1. `test_incident_report_status_workflow_and_notifications`: End-to-end test where user reports a `Critical` `Roadblock` (`201`), queries single & filtered incidents, receives `403` on status patch, admin resolves it (`200`, `resolved_at` populated), verifies `critical_incident` and `incident_updated` notifications, marks one read, marks all read, confirms `unread_only=True` is `[]`, and admin deletes (`204`).
   *(Correction Note: `docs/04-installation-testing-and-user-manual.md` inaccurately listed 2 tests for this file; source inspection confirms 1 combined workflow test function.)*

### 2.5 Backend Rules, Trends & Observability Tests (`backend/tests/test_monitoring_rules_and_trends.py` — 3 tests)
1. `test_rule_based_formula_and_configurable_thresholds`: Unit-tests `compute_congestion_pct()` (25%, 75%, clamped 100%) and `classify_congestion()` under default (`40`/`70`) and custom (`30`/`60`) thresholds.
2. `test_rules_and_trends_endpoints_with_custom_thresholds`: Uses isolated `Settings(congestion_low_max_pct=35.0, congestion_medium_max_pct=65.0)` to verify `/api/v1/traffic/rules` and `/api/v1/traffic/trends` (8 `location_stats`, 24 `history` items, 3 readings per corridor).
3. `test_health_swagger_and_prometheus_metrics`: Verifies `/health`, `/api/v1/health`, `/docs`, `/openapi.json` (confirming `/traffic/rules` & `/traffic/trends` exist while `/predictions/predict` does not), and `/metrics` containing `smart_traffic_http_requests_total`.

### 2.6 DevOps Structural Tests (`tests/test_devops_configs.py` — 3 tests)
1. `test_docker_compose_structure`: Validates all 5 services (`backend`, `frontend`, `prometheus`, `grafana`, `cadvisor`), `traffic_json_data` volume, and `service_healthy` dependencies.
2. `test_prometheus_and_grafana_configs_valid`: Validates Prometheus scrape jobs (`prometheus`, `smart-traffic-backend`, `cadvisor`), $\ge 3$ alert rules, and $\ge 8$ Grafana panels.
3. `test_github_actions_workflows_valid`: Validates CI jobs (`backend-ci`, `frontend-ci`, `docker-build`) and CD job (`deploy`).

### 2.7 Frontend Vitest + RTL Tests (`frontend/src/test/` — 7 tests across 3 files)
*(All API calls are mocked via `vi.mock('../services/api')`)*
1. `AuthPages.test.jsx` (2 tests): Empty-credential validation + `api.login` invocation; password-mismatch error alert on `RegisterPage`.
2. `DashboardAndMonitoring.test.jsx` (2 tests): Live KPI rendering (`12,750`, `64.2%`, `Location-Wise Traffic Status`) on `DashboardPage`; corridor rendering, admin `Simulate Readings` button visibility, and `Guindy` search filter on `MonitoringPage`.
3. `IncidentsAndTrends.test.jsx` (3 tests): Incident modal submission on `IncidentsPage`; rule threshold & statistics rendering (`72.67%`) on `TrafficTrendsPage`; `Mark Read` button calling `api.markNotificationRead('n-1')` on `NotificationsPage`.

---

## 3. Observed Execution Results (Verified in Audit Session)

### 3.1 Frontend Vitest Execution (`npm test`)
- **Result:** **3 Test Files Passed, 7 Tests Passed** in `10.30s` (`Vitest v2.1.9`).
- **Observed Non-Fatal Warnings in stderr:**
  - React Router v6 future flag warnings (`v7_startTransition`, `v7_relativeSplatPath`).
  - Recharts `ResponsiveContainer` warning in `jsdom` (`The width(0) and height(0) of chart should be greater than 0`) because `jsdom` does not perform real CSS layout sizing.

### 3.2 Backend & DevOps Pytest Execution (Python `3.11.9`)
- **Command:** `cd backend && .\venv\Scripts\python.exe -m pytest -v . ..\tests`
- **Result:** **19 passed, 0 failed in 10.62s** (`16` backend tests + `3` DevOps config tests), with 1 deprecation warning from Starlette `TestClient` (`anyio.abc.BlockingPortal`).

### 3.3 Ruff Static Analysis
- **Command:** `cd backend && .\venv\Scripts\ruff.exe check app tests ..\tests`
- **Result:** Exit code `0`, output: `All checks passed!`.

### 3.4 Live Full-Stack Browser Verification Notes
- Both FastAPI (`http://127.0.0.1:8000`) and Vite (`http://127.0.0.1:5173`) were verified live across `/register`, `/`, `/monitoring`, `/map`, `/incidents`, `/trends`, and `/notifications`.
- Docker Compose (`docker-compose.yml`, Prometheus, cAdvisor, Grafana) was validated structurally via `tests/test_devops_configs.py`; live container execution was not run because the local Docker Desktop daemon was stopped.

---

## 4. Identified Bugs, Quirks & Limitations

1. **UTF-8 Mojibake Characters in JSX Source Files:** Several JSX files (`LoginPage.jsx`, `Layout.jsx`, `DashboardPage.jsx`, `MonitoringPage.jsx`, `TrafficMapPage.jsx`, `IncidentsPage.jsx`, `TrafficTrendsPage.jsx`) contain double-encoded UTF-8 sequences such as `â€“`, `Â·`, and `â€”` instead of `–`, `·`, and `—`. Confirmed visually in the rendered `LoginPage` screenshot (`01-login-page.png`).
2. **UI Copy Mismatch on Auth Pages:** `LoginPage.jsx` ("Congestion Forecasting", "review multi-horizon congestion forecasts") and `RegisterPage.jsx` ("view maps & forecasts") still reference "forecasts", even though forecasting was replaced by deterministic rule-based congestion trends in Phase 4.
3. **Python Version Coupling (`>=3.10`):** `config.py`, `main.py`, `security.py`, `api/v1/auth.py`, `api/v1/traffic.py`, and `storage/json_store.py` use `X | Y` type annotations without `from __future__ import annotations`, preventing execution on Python 3.9.
4. **No Cascade on Location Deletion:** Deleting a corridor via `DELETE /api/v1/traffic/locations/{id}` leaves historical readings in `traffic_data.json` and incidents in `incidents.json` intact (handled gracefully in `build_traffic_trends`, but incidents remain listed with the snapshot `location_name`).
5. **Single-Host JSON Scalability Limit:** `JsonStorageService` rewrites the full JSON array on every append/update; high-frequency sensor ingestion would become I/O-bound compared to PostgreSQL/TimescaleDB.
6. **No Real-Time Sensor/Camera/Signal Integration & No Frontend Unit Tests for `TrafficMapPage`:** `TrafficMapPage.jsx` and `Layout.jsx` do not have dedicated unit tests in `frontend/src/test/`.
7. **Special-Use `.local` Email Rejection (`HTTP 422`):** Pydantic `EmailStr` (`email-validator 2.2.0`) rejects `.local` domains (e.g., `@smartcity-chennai.local` placeholders in `.env.example`), requiring standard domains such as `.com` when registering or logging in.
8. **Dark-Mode Recharts Tooltip Contrast:** Hovering bars in `DashboardPage.jsx` renders dark text inside the dark tooltip card.
