# Smart City Traffic Congestion Monitoring & Incident Management System — Academic Project Documentation

## 1. Project Abstract

Rapid urbanization in metropolitan cities such as Chennai leads to recurring arterial congestion, delayed incident response, and fragmented traffic visibility. The **Smart City Traffic Congestion Monitoring and Incident Management System** is a full-stack web application and DevOps platform built using **React, Vite, Tailwind CSS, Recharts, Leaflet (OpenStreetMap), Python, FastAPI, Pydantic v2, concurrency-safe JSON file storage, Docker, GitHub Actions, Prometheus, and Grafana**. Traffic congestion levels (`Low`, `Medium`, `High`) are computed deterministically from vehicle counts and road capacities using configurable rule thresholds, while citizen and operator incident workflows trigger real-time in-app notifications.

---

## 2. Problem Statement

Traditional urban traffic portals often rely on static tables, disconnected incident spreadsheets, and manual server deployments without automated testing or observability. Academic prototypes also frequently omit production DevOps practices such as containerization, continuous integration, automated health checks, and metric dashboards.

---

## 3. Objectives

1. Build a modern, responsive Smart City Control Room UI (Dark/Light themes, charts, and interactive OpenStreetMap visualization).
2. Implement a validated FastAPI REST backend with JWT authentication and Role-Based Access Control (`admin` vs `user`).
3. Persist data safely without external database overhead using thread-safe, cross-process-safe, atomic JSON file storage (`JsonStorageService`).
4. Implement transparent, configurable rule-based congestion monitoring with automated high-congestion alerts and historical trend analysis.
5. Implement complete DevOps automation: Docker, Docker Compose, GitHub Actions CI/CD, AWS EC2 deployment configuration, and Prometheus + Grafana observability.

---

## 4. Existing System

- Disconnected manual traffic logs without centralized incident tracking.
- No standardized REST API, role-based security, or automated alert generation.
- Lack of automated test suites, container packaging, and server health monitoring.

---

## 5. Proposed System

- **Unified Control Room Web UI:** Live KPI dashboard, corridor monitoring table, interactive Chennai OpenStreetMap, incident reporting & status workflow, historical congestion trends, and notification inbox.
- **Deterministic Rule Engine:** Transparently computes `congestion_pct = min(100, (vehicle_count / road_capacity) * 100)` and classifies `Low` (`< 40%`), `Medium` (`40% – 69.9%`), and `High` (`>= 70%`) using environment-configurable thresholds.
- **Zero-DB Concurrency-Safe Storage:** Five validated JSON files protected by in-process `threading.RLock`, cross-process `filelock`, and atomic `os.replace()` writes.
- **End-to-End DevOps Stack:** Multi-stage Dockerfiles, Compose health-checked orchestration, CI/CD pipelines, and Prometheus/Grafana dashboards.

---

## 6. System Architecture

```mermaid
flowchart TB
    Browser["Operator / Admin Browser"] --> Nginx["Nginx Frontend Container (Port 80)"]
    Nginx -->|Static SPA| React["React + Vite + Tailwind + Leaflet + Recharts"]
    Nginx -->|"/api/* proxy"| FastAPI["FastAPI Backend Container (Port 8000)"]
    FastAPI -->|RLock + FileLock + os.replace| JSON[("Persistent Volume /app/data\n5 Validated JSON Files")]
    FastAPI -->|"/metrics"| Prom["Prometheus (Port 9090)"]
    cAdvisor["cAdvisor (Port 8080)"] -->|Container CPU/RAM| Prom
    Prom --> Grafana["Grafana Dashboards (Port 3001)"]
```

---

## 7. JSON Storage Schema (`backend/data/`)

| Collection File | Schema Model | Key Fields & Relationships |
|---|---|---|
| `traffic_locations.json` | `TrafficLocationRecord` | `id`, `code` (unique), `name`, `zone`, `latitude`, `longitude`, `road_capacity`, `speed_limit_kmh` |
| `traffic_data.json` | `TrafficReadingRecord` | `id`, `location_id` (FK), `vehicle_count`, `avg_speed_kmh`, `congestion_pct`, `congestion_level`, `weather_condition`, `data_source="simulated"`, `recorded_at` |
| `incidents.json` | `IncidentRecord` | `id`, `incident_code`, `location_id` (FK), `reported_by_id` (FK), `incident_type`, `severity`, `status`, `description`, `resolution_note`, `reported_at`, `resolved_at` |
| `users.json` | `UserRecord` | `id`, `full_name`, `email` (unique), `hashed_password` (bcrypt), `role` (`admin`/`user`), `is_active` |
| `notifications.json` | `NotificationRecord` | `id`, `user_id`, `category`, `severity`, `title`, `message`, `read_by`, `created_at` |

---

## 8. Rule-Based Congestion Monitoring Methodology

1. **Utilization Calculation:** Given `vehicle_count` and corridor `road_capacity`:
   $$\text{congestion\_pct} = \min\left(100.0,\; \text{round}\left(\frac{\text{vehicle\_count}}{\text{road\_capacity}} \times 100.0,\; 2\right)\right)$$
2. **Threshold Classification:** Controlled via `.env` variables (`CONGESTION_LOW_MAX_PCT=40.0`, `CONGESTION_MEDIUM_MAX_PCT=70.0`):
   - `Low`: `0.0% <= congestion_pct < 40.0%`
   - `Medium`: `40.0% <= congestion_pct < 70.0%`
   - `High`: `congestion_pct >= 70.0%`
3. **Automated Alerting:** Every ingested or simulated reading classified as `High` automatically appends a `high_congestion` warning notification into `notifications.json`.
4. **Simulated Data Transparency:** All corridor telemetry is explicitly tagged `data_source = "simulated"` in JSON payloads and labeled **Simulated Telemetry (No Live Cameras)** in the UI.

---

## 17. Future Enhancements

- Integration with live municipal IoT loop detectors or authorized traffic APIs replacing simulated telemetry.
- Optional PostgreSQL or TimescaleDB storage adapter implementing the same repository interface for high-volume multi-city scale.
- WebSocket push streaming for sub-second dashboard updates and email/SMS notification webhooks.
- Automated HTTPS termination using Nginx + Let's Encrypt (`certbot`) on custom domains.
