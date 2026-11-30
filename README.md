# Smart City Traffic Congestion Monitoring and Incident Management System

**Naan Mudhalvan – DevOps Academic Project**  
**Target City (Initial Demo):** Chennai, Tamil Nadu, India (configurable corridors)

A full-stack Smart City Control Room platform combining **rule-based traffic congestion monitoring** (using configurable vehicle-count-to-capacity thresholds on clearly labeled simulated corridor feeds), citizen/operator incident reporting & workflow management, interactive Leaflet/OpenStreetMap geospatial visualization, JWT role-based authentication, concurrency-safe JSON file storage, and a complete DevOps stack (Docker, Docker Compose, GitHub Actions CI/CD, AWS EC2 deployment, Prometheus, and Grafana).

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React.js, Vite, Tailwind CSS, Recharts, Leaflet.js + OpenStreetMap |
| **Backend** | Python 3.11, FastAPI, Pydantic v2, PyJWT, bcrypt |
| **Storage** | Thread- & process-safe JSON File Storage (`backend/data/*.json`) with atomic writes & schema validation |
| **Monitoring Logic** | Deterministic Rule-Based Congestion Engine (`vehicle_count / road_capacity * 100`, configurable Low/Medium/High thresholds) |
| **Observability** | Prometheus (`prometheus_client` + cAdvisor/node-exporter), Grafana |
| **DevOps & CI/CD** | Git, GitHub, GitHub Actions, Docker, Docker Compose, AWS EC2 |
| **Testing** | Pytest, Vitest + React Testing Library |

---

## Project Folder Structure

```text
smart-city-traffic-management/
├── frontend/               # React + Vite + Tailwind + Leaflet + Recharts
├── backend/                # FastAPI + Pydantic + Prometheus metrics
│   └── data/               # 5 JSON collections (locations, traffic_data, incidents, users, notifications)
├── docker/                 # Dockerfiles (frontend, backend) & nginx config
├── monitoring/
│   ├── prometheus/         # prometheus.yml & alert rules
│   └── grafana/            # Provisioned datasources & dashboards
├── .github/
│   └── workflows/          # GitHub Actions CI/CD pipelines
├── tests/                  # Integration & verification documentation/tests
├── docs/                   # Architecture, DevOps, Testing, AWS, and User documentation
├── docker-compose.yml      # Multi-container orchestration
├── .env.example            # Template for environment variables
├── .gitignore              # Git ignore rules
└── README.md               # Project overview
```

---

## Incremental Development Roadmap

- [x] **Phase 1:** Project planning, environment inspection, repository setup, and JSON-backed architecture
- [x] **Phase 2:** Concurrency-safe `JsonStorageService`, JSON collections, Pydantic schemas, and FastAPI REST APIs
- [x] **Phase 3:** React frontend Control Room UI, Leaflet map, Incident Management & Notifications
- [x] **Phase 4:** Rule-Based Traffic Congestion Monitoring, configurable thresholds, historical trends & alerts
- [ ] **Phase 5–7:** Dockerfiles & Docker Compose stack (with persistent volume for JSON data)
- [ ] **Phase 8:** GitHub Actions CI/CD pipeline
- [ ] **Phase 9:** Prometheus & Grafana monitoring dashboards
- [ ] **Phase 10–11:** AWS EC2 deployment configuration & complete academic documentation

---

## Quick Note on Data & Monitoring Rules

- **Zero External DB Setup:** Runs locally and in containers using validated JSON files under `backend/data/` protected by file locks (`filelock` + `RLock`) and atomic temp-file replacement.
- **Rule-Based Classification:** Congestion percentage is calculated as `min(100, (vehicle_count / road_capacity) * 100)` and classified via configurable thresholds (`CONGESTION_LOW_MAX_PCT=40.0`, `CONGESTION_MEDIUM_MAX_PCT=70.0`).
- **Simulated Telemetry Transparency:** Traffic readings are **simulated corridor telemetry** modeled on Chennai arterial roads and are explicitly labeled as **Simulated Telemetry** in both API responses and UI views.
