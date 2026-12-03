# API Documentation

Base URL (Local): `http://127.0.0.1:8000`  
Base URL (Docker Nginx Proxy): `http://localhost` (proxying `/api/`, `/docs`, `/openapi.json`, `/metrics` to `backend:8000`)  
API v1 Prefix: `/api/v1`  
Interactive Docs: `/docs` (Swagger UI), `/redoc` (ReDoc), `/openapi.json` (OpenAPI 3.x JSON)

All authenticated endpoints require header: `Authorization: Bearer <access_token>`.

---

## 1. Root & Health / Observability Endpoints

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/health` | Public | Verify API & all 5 JSON storage collections |
| `GET` | `/api/v1/health` | Public | Versioned health endpoint (identical payload) |
| `GET` | `/metrics` | Public | Prometheus exposition text format metrics |

### `GET /health` and `GET /api/v1/health`
- **Response `200 OK`:**
```json
{
  "status": "healthy",
  "service": "Smart City Traffic Management API",
  "version": "2.1.0",
  "storage_backend": "json_files",
  "collections": {
    "traffic_locations": 8,
    "traffic_data": 24,
    "incidents": 4,
    "users": 1,
    "notifications": 2
  },
  "timestamp": "2026-12-03T15:00:00+00:00"
}
```
- **Error Response `503 Service Unavailable`:** `{"detail": "Storage health check failed: ..."}` if `StorageError` occurs.

### `GET /metrics`
- **Response `200 OK` (`text/plain` / `CONTENT_TYPE_LATEST`):** Exposes `smart_traffic_http_requests_total`, `smart_traffic_http_request_duration_seconds`, and default Python process/GC metrics.

---

## 2. Authentication Endpoints (`/api/v1/auth`)

### `POST /api/v1/auth/register`
- **Auth:** Public
- **Purpose:** Atomically register a new standard user (`role="user"`) and issue a JWT token.
- **Request Body (`RegisterRequest`):**
  - `full_name` (`string`, 2–100 chars)
  - `email` (`EmailStr`)
  - `password` (`string`, 8–128 chars)
- **Response `201 Created` (`TokenResponse`):**
```json
{
  "access_token": "<jwt>",
  "token_type": "bearer",
  "expires_in": 3600,
  "user": {
    "id": "uuid",
    "full_name": "Traffic Operator",
    "email": "operator@example.com",
    "role": "user",
    "is_active": true,
    "created_at": "2026-11-30T16:24:37.439328Z"
  }
}
```
- **Errors:** `409 Conflict` ("An account with this email already exists."), `422 Unprocessable Entity` (validation failure).

### `POST /api/v1/auth/login`
- **Auth:** Public
- **Purpose:** Verify email + password against `users.json` and return JWT.
- **Request Body (`LoginRequest`):** `email` (`EmailStr`), `password` (`string`, min 1 char).
- **Response `200 OK` (`TokenResponse`):** Same schema as `/register`.
- **Errors:** `401 Unauthorized` ("Invalid email or password."), `403 Forbidden` ("User account is disabled.").

### `GET /api/v1/auth/me`
- **Auth:** Authenticated (`user` or `admin`)
- **Purpose:** Return authenticated user's `UserPublic` profile.
- **Response `200 OK` (`UserPublic`):** Excludes `hashed_password`.
- **Errors:** `401 Unauthorized` (missing, expired, invalid token, or inactive/missing user).

---

## 3. Dashboard Endpoint (`/api/v1/dashboard`)

### `GET /api/v1/dashboard/summary`
- **Auth:** Authenticated (`user` or `admin`)
- **Purpose:** Compute live KPIs, congestion breakdown, rule thresholds, and per-corridor statuses from JSON storage.
- **Response `200 OK` (`DashboardSummary`):**
```json
{
  "total_vehicles_monitored": 13538,
  "average_congestion_pct": 74.25,
  "overall_congestion_level": "High",
  "active_incidents": 3,
  "resolved_incidents": 1,
  "total_locations": 8,
  "data_source_label": "Simulated Corridor Telemetry",
  "congestion_breakdown": {"Low": 0, "Medium": 2, "High": 6},
  "rules": {
    "formula": "congestion_pct = min(100, round((vehicle_count / road_capacity) * 100, 2))",
    "low_max_pct": 40.0,
    "medium_max_pct": 70.0,
    "labels": {"Low": "< 40%", "Medium": "40% - 69.9%", "High": ">= 70%"}
  },
  "location_conditions": [ ... ]
}
```
- **Errors:** `401 Unauthorized`.

---

## 4. Traffic Monitoring & Rules Endpoints (`/api/v1/traffic`)

### `GET /api/v1/traffic/rules`
- **Auth:** Authenticated
- **Purpose:** Retrieve active congestion calculation formula and configured thresholds.
- **Response `200 OK` (`CongestionRulesConfig`):** `{formula, low_max_pct, medium_max_pct, labels}`.

### `GET /api/v1/traffic/trends`
- **Auth:** Authenticated
- **Purpose:** Retrieve rule config, location-wise historical statistics, and chronological readings.
- **Query Params:** `location_id` (optional `str`), `limit` (`int`, default `80`, `1 <= limit <= 500`).
- **Response `200 OK` (`TrafficTrendsResponse`):** `{rules, location_stats: LocationCongestionStats[], history: TrafficTrendPoint[]}`.

### `GET /api/v1/traffic/locations`
- **Auth:** Authenticated
- **Purpose:** List all traffic corridors paired with latest reading and active incident count.
- **Query Params:** `zone` (optional `str`, exact case-insensitive match), `search` (optional `str`, substring match on `name`, `code`, `zone`).
- **Response `200 OK`:** `List[TrafficLocationStatus]`.

### `GET /api/v1/traffic/locations/{location_id}`
- **Auth:** Authenticated
- **Purpose:** Retrieve single corridor status by UUID.
- **Errors:** `404 Not Found` ("Traffic location '{location_id}' not found.").

### `POST /api/v1/traffic/locations`
- **Auth:** **Admin only** (`require_admin`)
- **Purpose:** Atomically create a new traffic corridor (`code` normalized to uppercase).
- **Request Body (`TrafficLocationCreate`):** `code` (`^[A-Z0-9-]+$`, 2–24 chars), `name` (3–140), `zone` (2–80), `latitude` (-90..90), `longitude` (-180..180), `road_capacity` (1..50000), `speed_limit_kmh` (>0..200).
- **Response `201 Created` (`TrafficLocationRecord`)**.
- **Errors:** `401 Unauthorized`, `403 Forbidden`, `409 Conflict` ("Traffic location code '...' already exists.").

### `PATCH /api/v1/traffic/locations/{location_id}`
- **Auth:** **Admin only**
- **Purpose:** Partial update of corridor metadata (`name`, `zone`, `latitude`, `longitude`, `road_capacity`, `speed_limit_kmh`, `is_active`).
- **Response `200 OK` (`TrafficLocationRecord`)**.
- **Errors:** `401`, `403`, `404 Not Found`.

### `DELETE /api/v1/traffic/locations/{location_id}`
- **Auth:** **Admin only**
- **Purpose:** Remove corridor from `traffic_locations.json`.
- **Response `204 No Content`**.
- **Errors:** `401`, `403`, `404 Not Found`.

### `GET /api/v1/traffic/readings`
- **Auth:** Authenticated
- **Purpose:** List traffic readings sorted newest-first.
- **Query Params:** `location_id` (optional `str`), `limit` (`int`, default `50`, `1 <= limit <= 500`).
- **Response `200 OK`:** `List[TrafficReadingRecord]`.

### `POST /api/v1/traffic/readings`
- **Auth:** **Admin only**
- **Purpose:** Ingest a traffic reading, compute `congestion_pct` & `congestion_level`, persist it, and emit a `high_congestion` alert if `High`.
- **Request Body (`TrafficReadingCreate`):** `location_id`, `vehicle_count` (0..100000), `avg_speed_kmh` (0..200), `weather_condition` (default `"Clear"`), `data_source` (default `"simulated"`).
- **Response `201 Created` (`TrafficReadingRecord`)**.
- **Errors:** `401`, `403`, `404 Not Found` (invalid `location_id`).

### `POST /api/v1/traffic/simulate`
- **Auth:** **Admin only**
- **Purpose:** Generate simulated readings for one active corridor or all active corridors.
- **Request Body (`SimulateTrafficRequest`, optional):** `location_id` (optional), `weather_condition` (optional), `hour_override` (`0..23`, optional).
- **Response `201 Created`:** `List[TrafficReadingRecord]`.
- **Errors:** `401`, `403`, `404 Not Found` (if `location_id` specified and missing).

---

## 5. Incident Management Endpoints (`/api/v1/incidents`)

### `GET /api/v1/incidents`
- **Auth:** Authenticated
- **Purpose:** List incidents sorted newest-first (`reported_at` descending).
- **Query Params:** `status` (`Reported` | `Under Investigation` | `In Progress` | `Resolved`), `severity` (`Low` | `Medium` | `High` | `Critical`), `location_id`, `search` (matches `incident_code`, `location_name`, `incident_type`, `description`).
- **Response `200 OK`:** `List[IncidentRecord]`.

### `GET /api/v1/incidents/{incident_id}`
- **Auth:** Authenticated
- **Purpose:** Get one incident by ID.
- **Errors:** `401`, `404 Not Found`.

### `POST /api/v1/incidents`
- **Auth:** Authenticated (`user` or `admin`)
- **Purpose:** Report a new incident (`INC-CHN-<6HEX>`), set status `"Reported"`, and emit `critical_incident` or `incident_reported` notification.
- **Request Body (`IncidentCreate`):** `location_id`, `incident_type`, `severity`, `description` (5–1000 chars).
- **Response `201 Created` (`IncidentRecord`)**.
- **Errors:** `401`, `404 Not Found` (unknown `location_id`), `422`.

### `PATCH /api/v1/incidents/{incident_id}/status`
- **Auth:** **Admin only**
- **Purpose:** Transition incident status and optionally set `resolution_note`. Sets `resolved_at` to current UTC timestamp if `status == "Resolved"` (or `None` otherwise) and emits `incident_updated` notification.
- **Request Body (`IncidentStatusUpdate`):** `status`, `resolution_note` (optional, max 500 chars).
- **Response `200 OK` (`IncidentRecord`)**.
- **Errors:** `401`, `403`, `404 Not Found`.

### `DELETE /api/v1/incidents/{incident_id}`
- **Auth:** **Admin only**
- **Purpose:** Permanently delete an incident from `incidents.json`.
- **Response `204 No Content`**.
- **Errors:** `401`, `403`, `404 Not Found`.

---

## 6. Notifications Endpoints (`/api/v1/notifications`)

### `GET /api/v1/notifications`
- **Auth:** Authenticated
- **Purpose:** Return broadcast (`user_id == null`) and user-targeted notifications newest-first, with computed `is_read` boolean.
- **Query Params:** `unread_only` (`bool`, default `false`).
- **Response `200 OK`:** `List[NotificationPublic]`.

### `PATCH /api/v1/notifications/{notification_id}/read`
- **Auth:** Authenticated
- **Purpose:** Append `current_user.id` to `read_by` for one visible notification.
- **Response `200 OK` (`NotificationPublic` with `is_read: true`)**.
- **Errors:** `401`, `404 Not Found`.

### `POST /api/v1/notifications/read-all`
- **Auth:** Authenticated
- **Purpose:** Mark all visible unread notifications as read for `current_user.id`.
- **Response `200 OK`:** `{"marked_read": <int>}`.
