# System Diagram Specifications (Mermaid)

All diagrams below strictly reflect the verified source code implementation in the repository.

---

## 1. Overall System Architecture

```mermaid
flowchart TB
    User["Citizen / Operator / Admin Browser"] -->|HTTP Port 80 or 5173| Nginx["Nginx 1.27 Reverse Proxy\n(or Vite Dev Server)"]
    Nginx -->|Static React 18 SPA| SPA["React + Tailwind + Recharts + Leaflet"]
    SPA -->|REST JSON + Bearer JWT| API["FastAPI Backend (Uvicorn :8000)\nCORS + Prometheus Middleware"]
    API -->|JWT / bcrypt| Sec["Security & RBAC\n(get_current_user, require_admin)"]
    API --> Services["Domain Services\n(traffic_service, notification_service, seed_service)"]
    Services -->|RLock + FileLock + os.replace| Store["JsonStorageService & StorageRegistry"]
    Store --> Data[("5 Validated JSON Files\ntraffic_locations, traffic_data,\nincidents, users, notifications")]
    SPA -->|Raster Tiles| OSM["OpenStreetMap Tile Server"]
    API -->|GET /metrics| Prom["Prometheus :9090\n(15s Scrape + Alert Rules)"]
    cAdv["cAdvisor :8080"] -->|Container CPU/RAM| Prom
    Prom --> Graf["Grafana :3001\n(8-Panel Observability Dashboard)"]
```

---

## 2. End-to-End System Workflow (Input to Output)

```mermaid
flowchart LR
    Start(["Startup Lifespan"]) --> Seed["seed_initial_data()\n8 Chennai Corridors, 24 Readings,\n4 Incidents, 2 Alerts"]
    Seed --> Auth["User Login / Register\nIssue HS256 JWT"]
    Auth --> Action{"User Action"}
    Action -->|Admin: Simulate / Ingest| Sim["simulate_corridor_readings()\nPeak Hour + Weather Penalty"]
    Sim --> Rule["compute_congestion_pct()\n& classify_congestion()"]
    Rule -->|congestion_pct >= 70%| Alert1["Create high_congestion Alert"]
    Rule --> SaveReading["Atomic Append to traffic_data.json"]
    Action -->|User: Report Incident| IncCreate["report_incident()\nGenerate INC-CHN-XXXXXX"]
    IncCreate --> SaveInc["Atomic Append to incidents.json"]
    IncCreate --> Alert2["Create critical_incident /\nincident_reported Alert"]
    Action -->|Admin: Update Status| IncPatch["update_incident_status()\nSet resolved_at if Resolved"]
    IncPatch --> Alert3["Create incident_updated Alert"]
    SaveReading --> Poll["Frontend Polling (10s / 15s / 30s)\nDashboard, Map, Trends, Notifications"]
    SaveInc --> Poll
```

---

## 3. Data Flow Diagram (DFD Level 1)

```mermaid
flowchart LR
    ExtUser(["Operator / Admin"])
    ExtOSM(["OpenStreetMap Tiles"])

    P1(("1.0\nAuth & RBAC"))
    P2(("2.0\nTelemetry & Rule\nCongestion Engine"))
    P3(("3.0\nIncident Workflow\nProcessor"))
    P4(("4.0\nNotification\nDispatcher"))
    P5(("5.0\nAnalytics & Map\nAggregator"))

    D1[("D1: users.json")]
    D2[("D2: traffic_locations.json")]
    D3[("D3: traffic_data.json")]
    D4[("D4: incidents.json")]
    D5[("D5: notifications.json")]

    ExtUser -->|Credentials / JWT| P1
    P1 <-->|Read / Write User| D1
    ExtUser -->|Corridor CRUD / Simulate| P2
    P2 <-->|Read / Write Corridor| D2
    P2 -->|Write Classified Reading| D3
    P2 -->|High Congestion Event| P4
    ExtUser -->|Report / Status Update| P3
    D2 -->|Validate location_id| P3
    P3 <-->|Read / Write Incident| D4
    P3 -->|Incident Event| P4
    P4 <-->|Read / Update read_by| D5
    P4 -->|Alerts List| ExtUser
    D2 --> P5
    D3 --> P5
    D4 --> P5
    P5 -->|KPIs, Trends, Statuses| ExtUser
    ExtOSM -->|Map Tiles| ExtUser
```

---

## 4. Use Case Diagram

```mermaid
flowchart LR
    Operator(["Standard User / Operator"])
    Admin(["Traffic Administrator"])

    UC1(["Register & Sign In (JWT)"])
    UC2(["View Control Dashboard KPIs & Charts"])
    UC3(["Monitor Corridors & Filter Status"])
    UC4(["View Interactive Chennai Map"])
    UC5(["View Rule Thresholds & Historical Trends"])
    UC6(["Report New Traffic Incident"])
    UC7(["Read & Acknowledge Notifications"])
    UC8(["Simulate Corridor Telemetry"])
    UC9(["Ingest Manual Traffic Reading"])
    UC10(["Create / Update / Delete Corridors"])
    UC11(["Update Incident Workflow Status & Delete"])

    Operator --- UC1
    Operator --- UC2
    Operator --- UC3
    Operator --- UC4
    Operator --- UC5
    Operator --- UC6
    Operator --- UC7

    Admin --- UC1
    Admin --- UC2
    Admin --- UC3
    Admin --- UC4
    Admin --- UC5
    Admin --- UC6
    Admin --- UC7
    Admin --- UC8
    Admin --- UC9
    Admin --- UC10
    Admin --- UC11
```

---

## 5. Activity Diagram — Rule-Based Telemetry Simulation & Alerting

```mermaid
flowchart TD
    A(["Admin clicks Simulate Readings"]) --> B["POST /api/v1/traffic/simulate"]
    B --> C{"JWT Valid & role == admin?"}
    C -->|No| D["Return 401 or 403"]
    C -->|Yes| E["Load active locations from traffic_locations.json"]
    E --> F["Determine hour (override or local) & is_peak"]
    F --> G["Select weather & weather_penalty multiplier"]
    G --> H["Loop over each active corridor"]
    H --> I["Compute vehicle_count & avg_speed_kmh"]
    I --> J["congestion_pct = min(100, round(vehicle_count / capacity * 100, 2))"]
    J --> K["Classify Low / Medium / High against env thresholds"]
    K --> L["Atomic append to traffic_data.json"]
    L --> M{"congestion_level == High?"}
    M -->|Yes| N["Append high_congestion alert to notifications.json"]
    M -->|No| O["Next corridor"]
    N --> O
    O --> P(["Return HTTP 201 + created readings list"])
```

---

## 6. Sequence Diagram — Incident Reporting & Admin Resolution

```mermaid
sequenceDiagram
    actor User as Operator (user)
    actor Admin as Traffic Admin (admin)
    participant UI as IncidentsPage.jsx
    participant API as FastAPI (/api/v1/incidents)
    participant Store as JsonStorageService
    participant Notif as notification_service

    User->>UI: Submit Report Incident modal
    UI->>API: POST /api/v1/incidents (Bearer JWT)
    API->>Store: locations.get_by_id(location_id)
    Store-->>API: TrafficLocationRecord
    API->>Store: incidents.append(IncidentRecord status="Reported")
    API->>Notif: create_notification(critical_incident / incident_reported)
    Notif->>Store: notifications.append(NotificationRecord)
    API-->>UI: 201 Created (IncidentRecord)

    Admin->>UI: Open Inspect modal & select "Resolved"
    UI->>API: PATCH /api/v1/incidents/{id}/status (Admin JWT)
    API->>Store: incidents.update_by_id(status="Resolved", resolved_at=now)
    API->>Notif: create_notification(incident_updated)
    Notif->>Store: notifications.append(NotificationRecord)
    API-->>UI: 200 OK (Updated IncidentRecord)
```

---

## 7. Class Diagram (Backend Storage, Schemas & Services)

```mermaid
classDiagram
    class JsonStorageService~ModelT~ {
        +Path file_path
        +Type~ModelT~ item_model
        +float lock_timeout
        +ensure_initialized()
        +list_all() List~ModelT~
        +get_by_id(item_id) Optional~ModelT~
        +transaction(mutator) ResultT
        +append(item) ModelT
        +update_by_id(item_id, updater) Optional~ModelT~
        +delete_by_id(item_id) bool
    }

    class StorageRegistry {
        +JsonStorageService~TrafficLocationRecord~ locations
        +JsonStorageService~TrafficReadingRecord~ traffic_data
        +JsonStorageService~IncidentRecord~ incidents
        +JsonStorageService~UserRecord~ users
        +JsonStorageService~NotificationRecord~ notifications
        +ensure_all_files()
    }

    class UserRecord {
        +str id
        +str full_name
        +EmailStr email
        +str hashed_password
        +UserRole role
        +bool is_active
        +datetime created_at
    }

    class TrafficLocationRecord {
        +str id
        +str code
        +str name
        +str zone
        +float latitude
        +float longitude
        +int road_capacity
        +float speed_limit_kmh
        +bool is_active
    }

    class TrafficReadingRecord {
        +str id
        +str location_id
        +int vehicle_count
        +float avg_speed_kmh
        +float congestion_pct
        +CongestionLevel congestion_level
        +WeatherCondition weather_condition
        +str data_source
        +datetime recorded_at
    }

    class IncidentRecord {
        +str id
        +str incident_code
        +str location_id
        +str reported_by_id
        +IncidentType incident_type
        +IncidentSeverity severity
        +IncidentStatus status
        +str description
        +Optional~str~ resolution_note
        +Optional~datetime~ resolved_at
    }

    class NotificationRecord {
        +str id
        +Optional~str~ user_id
        +NotificationCategory category
        +NotificationSeverity severity
        +str title
        +str message
        +List~str~ read_by
    }

    StorageRegistry *-- JsonStorageService
    JsonStorageService ..> TrafficLocationRecord
    JsonStorageService ..> TrafficReadingRecord
    JsonStorageService ..> IncidentRecord
    JsonStorageService ..> UserRecord
    JsonStorageService ..> NotificationRecord
```

---

## 8. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    USERS ||--o{ INCIDENTS : "reports (reported_by_id)"
    USERS ||--o{ NOTIFICATIONS : "targeted (user_id) / read_by"
    TRAFFIC_LOCATIONS ||--o{ TRAFFIC_DATA : "records (location_id)"
    TRAFFIC_LOCATIONS ||--o{ INCIDENTS : "occurs_at (location_id)"

    USERS {
        string id PK
        string full_name
        string email UK
        string hashed_password
        string role
        boolean is_active
        datetime created_at
    }

    TRAFFIC_LOCATIONS {
        string id PK
        string code UK
        string name
        string zone
        float latitude
        float longitude
        int road_capacity
        float speed_limit_kmh
        boolean is_active
        datetime created_at
    }

    TRAFFIC_DATA {
        string id PK
        string location_id FK
        int vehicle_count
        float avg_speed_kmh
        float congestion_pct
        string congestion_level
        string weather_condition
        string data_source
        datetime recorded_at
    }

    INCIDENTS {
        string id PK
        string incident_code
        string location_id FK
        string location_name
        string reported_by_id FK
        string reported_by_name
        string incident_type
        string severity
        string status
        string description
        string resolution_note
        datetime reported_at
        datetime updated_at
        datetime resolved_at
    }

    NOTIFICATIONS {
        string id PK
        string user_id FK
        string category
        string severity
        string title
        string message
        string_list read_by
        datetime created_at
    }
```

---

## 9. Deployment Diagram

```mermaid
flowchart TB
    subgraph Dev["Developer & GitHub"]
        Repo["GitHub Repo (main)"] --> GHA_CI["GitHub Actions: ci.yml\nRuff + Pytest + Vitest + Docker Build"]
        GHA_CI -->|On Success| GHA_CD["GitHub Actions: deploy.yml\nSSH + Secrets -> .env"]
    end

    subgraph EC2["AWS EC2 Ubuntu Host (Docker Compose)"]
        subgraph Compose["Docker Network"]
            FE["smart-traffic-frontend\nNginx 1.27 (:80)"]
            BE["smart-traffic-backend\nFastAPI + Uvicorn (:8000)"]
            PROM["smart-traffic-prometheus\n(:9090)"]
            GRAF["smart-traffic-grafana\n(:3001)"]
            CADV["smart-traffic-cadvisor\n(:8080 internal)"]
        end
        VolData[("Volume: traffic_json_data\n(/app/data/*.json)")]
        VolProm[("Volume: prometheus_data")]
        VolGraf[("Volume: grafana_data")]

        FE -->|/api proxy| BE
        BE --- VolData
        BE -->|/metrics| PROM
        CADV --> PROM
        PROM --- VolProm
        PROM --> GRAF
        GRAF --- VolGraf
    end

    GHA_CD -->|docker compose up -d --build| EC2
```
