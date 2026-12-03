# Database / Persistence Documentation (JSON File-Based Storage)

## 1. Storage Architecture Overview

**Important Clarification:** This project does **not** use a relational database (PostgreSQL, MySQL, SQLite) or a NoSQL database server (MongoDB, Redis). As explicitly revised in commit `ca169bc`, persistence is implemented using **five schema-validated JSON collection files** under `DATA_DIR` (default: `./backend/data`, Docker volume `/app/data`), managed by `JsonStorageService` (`backend/app/storage/json_store.py`) and bound together in `StorageRegistry` (`backend/app/storage/repositories.py`).

> **Audit Note on Collection Count Discrepancy:** Both `backend/app/seed.py` docstring ("six JSON data files") and commit `911e0bb` ("6 JSON collections") mention six files, likely reflecting an earlier phase when an ML predictions collection existed. In the current verified codebase (`repositories.py`, `health.py`, and `backend/data/`), exactly **5 JSON collections** are implemented and active.

### 1.1 File Envelope Format
Every collection file wraps its records in `_Envelope`:
```json
{
  "version": 1,
  "updated_at": "2026-11-30T15:10:16.466781+00:00",
  "items": [ ... ]
}
```
- `version` (`int`, default `1`): Schema envelope version.
- `updated_at` (`datetime` ISO-8601 UTC): Updated automatically on every atomic write.
- `items` (`list`): Array of domain records validated against the collection's Pydantic v2 model.

### 1.2 Concurrency & Integrity Guarantees
- **In-Process Thread Safety:** Shared per-file `threading.RLock` managed via `_THREAD_LOCKS` under `_REGISTRY_GUARD`.
- **Cross-Process Safety:** OS-level advisory lock via `filelock.FileLock` on `<filename>.json.lock` (default timeout `10.0s`).
- **Atomic Durability:** Writes serialize to `.<filename>.tmp.<uuid4_hex>`, `flush()`, `os.fsync()`, and replace via `os.replace()`.
- **Strict Validation:** Both reads (`_read_items_unlocked`) and writes (`_write_items_unlocked`) validate every record using `item_model.model_validate()`, raising `StorageCorruptedError` on empty, malformed, or schema-invalid JSON.

---

## 2. Collection Schemas (Tables Equivalent)

### 2.1 `users.json` — Model: `UserRecord` (`backend/app/schemas/auth.py`)
Stores registered operators and administrators.

| Field | Python / JSON Type | Key / Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `str` (UUID v4) | **PK** | `str(uuid.uuid4())` | Unique user identifier |
| `full_name` | `str` | `min_length=2`, `max_length=100` | Required | User's display name |
| `email` | `EmailStr` (`str`) | Valid email; **Unique** (enforced case-insensitively in `register_user`) | Required | Login email address |
| `hashed_password` | `str` | `min_length=10` | Required | Salted `bcrypt` hash (12 rounds) |
| `role` | `Literal["admin", "user"]` | Enum (`"admin"` or `"user"`) | `"user"` | RBAC authorization role |
| `is_active` | `bool` | Boolean | `True` | Account activation status |
| `created_at` | `datetime` (ISO-8601) | UTC timestamp | `datetime.now(timezone.utc)` | Creation timestamp |

**Current Data Snapshot (`backend/data/users.json`):** Contains 1 registered regular user record (`role: "user"`).

---

### 2.2 `traffic_locations.json` — Model: `TrafficLocationRecord` (`backend/app/schemas/traffic.py`)
Stores monitored Chennai road corridors / junctions.

| Field | Python / JSON Type | Key / Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `str` (UUID v4) | **PK** | `str(uuid.uuid4())` | Unique location identifier |
| `code` | `str` | **Unique** (case-insensitive in `create_location`); `min_length=2`, `max_length=24`, regex `^[A-Z0-9-]+$` | Required | Corridor short code (e.g., `CHN-ANNA`) |
| `name` | `str` | `min_length=3`, `max_length=140` | Required | Corridor / junction name |
| `zone` | `str` | `min_length=2`, `max_length=80` | Required | City zone (e.g., `IT Corridor`, `South-Central`) |
| `latitude` | `float` | `-90.0 <= latitude <= 90.0` | Required | WGS84 latitude |
| `longitude` | `float` | `-180.0 <= longitude <= 180.0` | Required | WGS84 longitude |
| `road_capacity` | `int` | `0 < road_capacity <= 50000` | Required | Maximum vehicle capacity baseline |
| `speed_limit_kmh` | `float` | `0 < speed_limit_kmh <= 200` | Required | Posted speed limit in km/h |
| `is_active` | `bool` | Boolean | `True` | Whether corridor is included in simulation |
| `created_at` | `datetime` (ISO-8601) | UTC timestamp | `datetime.now(timezone.utc)` | Creation timestamp |

**Current Data Snapshot (`backend/data/traffic_locations.json`):** Contains 8 seeded Chennai corridors (`CHN-ANNA`, `CHN-OMR`, `CHN-KOY`, `CHN-VEL`, `CHN-ADY`, `CHN-POR`, `CHN-PAR`, `CHN-TAM`).

---

### 2.3 `traffic_data.json` — Model: `TrafficReadingRecord` (`backend/app/schemas/traffic.py`)
Stores historical and simulated traffic telemetry readings per corridor.

| Field | Python / JSON Type | Key / Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `str` (UUID v4) | **PK** | `str(uuid.uuid4())` | Unique reading identifier |
| `location_id` | `str` | **FK -> `traffic_locations.json` (`id`)** | Required | Reference to monitored corridor |
| `vehicle_count` | `int` | `0 <= vehicle_count <= 100000` | Required | Observed/simulated vehicle count |
| `avg_speed_kmh` | `float` | `0.0 <= avg_speed_kmh <= 200.0` | Required | Average corridor speed (km/h) |
| `congestion_pct` | `float` | `0.0 <= congestion_pct <= 100.0` | Required | Computed congestion percentage |
| `congestion_level` | `Literal["Low", "Medium", "High"]` | Enum | Required | Rule-based classification |
| `weather_condition` | `Literal["Clear", "Cloudy", "Rain", "Heavy Rain", "Fog"]` | Enum | `"Clear"` | Weather context for reading |
| `data_source` | `str` | String | `"simulated"` | Telemetry origin tag |
| `recorded_at` | `datetime` (ISO-8601) | UTC timestamp | `datetime.now(timezone.utc)` | Telemetry timestamp |

**Current Data Snapshot (`backend/data/traffic_data.json`):** Contains 24 readings (3 historical intervals per seeded corridor).

---

### 2.4 `incidents.json` — Model: `IncidentRecord` (`backend/app/schemas/incident.py`)
Stores traffic incidents reported by users/operators and managed by admins.

| Field | Python / JSON Type | Key / Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `str` (UUID v4) | **PK** | `str(uuid.uuid4())` | Unique incident identifier |
| `incident_code` | `str` | `min_length=4`, `max_length=32` | Generated `INC-CHN-<6HEX>` | Human-readable incident code |
| `location_id` | `str` | **FK -> `traffic_locations.json` (`id`)** | Required | Reference to corridor |
| `location_name` | `str` | Denormalized from `TrafficLocationRecord.name` | Required | Corridor name snapshot |
| `reported_by_id` | `str` | **FK -> `users.json` (`id`)** (or `"system-seed"`) | Required | Reporter user ID |
| `reported_by_name` | `str` | Denormalized from `UserRecord.full_name` | Required | Reporter display name |
| `incident_type` | `Literal[...]` | `"Road Accident"`, `"Vehicle Breakdown"`, `"Road Construction"`, `"Traffic Signal Failure"`, `"Roadblock"`, `"Other"` | Required | Category of incident |
| `severity` | `Literal["Low", "Medium", "High", "Critical"]` | Enum | Required | Incident severity |
| `status` | `Literal["Reported", "Under Investigation", "In Progress", "Resolved"]` | Enum | `"Reported"` | Workflow state |
| `description` | `str` | `min_length=5`, `max_length=1000` | Required | Incident details |
| `resolution_note` | `Optional[str]` | `max_length=500` | `None` | Admin resolution note |
| `reported_at` | `datetime` (ISO-8601) | UTC timestamp | `datetime.now(timezone.utc)` | Creation timestamp |
| `updated_at` | `datetime` (ISO-8601) | UTC timestamp | `datetime.now(timezone.utc)` | Last modification timestamp |
| `resolved_at` | `Optional[datetime]` | UTC timestamp or `None` | `None` | Set when status becomes `"Resolved"` |

**Current Data Snapshot (`backend/data/incidents.json`):** Contains 4 seeded incidents (`INC-CHN-1001` through `INC-CHN-1004`).

---

### 2.5 `notifications.json` — Model: `NotificationRecord` (`backend/app/schemas/notification.py`)
Stores system-generated alerts and per-user read acknowledgements.

| Field | Python / JSON Type | Key / Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `str` (UUID v4) | **PK** | `str(uuid.uuid4())` | Unique notification identifier |
| `user_id` | `Optional[str]` | **FK -> `users.json` (`id`)** or `None` | `None` | `None` = broadcast to all users |
| `category` | `Literal[...]` | `"high_congestion"`, `"critical_incident"`, `"incident_reported"`, `"incident_updated"` | Required | Alert trigger category |
| `severity` | `Literal["info", "warning", "critical"]` | Enum | `"info"` | Visual alert severity |
| `title` | `str` | `min_length=3`, `max_length=140` | Required | Alert headline |
| `message` | `str` | `min_length=3`, `max_length=500` | Required | Alert body text |
| `read_by` | `List[str]` | Array of `UserRecord.id` strings | `[]` | Users who marked this alert as read |
| `created_at` | `datetime` (ISO-8601) | UTC timestamp | `datetime.now(timezone.utc)` | Alert timestamp |

**Current Data Snapshot (`backend/data/notifications.json`):** Contains 2 seeded broadcast notifications.

---

## 3. Entity-Relationship (ER) Description

1. **`TrafficLocationRecord` (1) $\longrightarrow$ (*) `TrafficReadingRecord`:** One monitored corridor has zero or more telemetry readings linked via `TrafficReadingRecord.location_id`.
2. **`TrafficLocationRecord` (1) $\longrightarrow$ (*) `IncidentRecord`:** One monitored corridor has zero or more reported incidents linked via `IncidentRecord.location_id` (plus denormalized `location_name`).
3. **`UserRecord` (1) $\longrightarrow$ (*) `IncidentRecord`:** One user reports zero or more incidents linked via `IncidentRecord.reported_by_id` (seeded records use `"system-seed"`).
4. **`UserRecord` (0..1) $\longrightarrow$ (*) `NotificationRecord`:** Notifications may target a specific `user_id` or act as system-wide broadcasts (`user_id = null`), with read state tracked many-to-many via the `read_by` user ID list.

**Referential Integrity Note:** Because persistence uses independent JSON files rather than a relational engine with foreign-key constraints, referential validation is enforced in application endpoints at creation time (`report_incident` and `create_reading` verify `location_id` exists in `traffic_locations.json` and return `404` otherwise), whereas `delete_location` removes a location without cascading deletes to historical `traffic_data.json` or `incidents.json` records (`build_traffic_trends` gracefully ignores orphaned readings via `if r.location_id in loc_by_id`).
