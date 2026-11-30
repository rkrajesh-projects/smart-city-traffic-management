# Smart City Traffic Congestion Prediction & Incident Management System

**Naan Mudhalvan – DevOps Academic Project**  
**Target City (Initial Demo):** Chennai, Tamil Nadu, India (configurable corridors)

A full-stack Smart City Control Room platform that combines traffic telemetry monitoring (explicitly labeled simulated corridor feeds), scikit-learn congestion prediction (15 / 30 / 60-minute horizons with real evaluated metrics), citizen/operator incident reporting & workflow management, interactive Leaflet/OpenStreetMap geospatial visualization, JWT role-based authentication, JSON file-based persistence with concurrency-safe atomic writes, and a complete DevOps stack (Docker, Docker Compose, GitHub Actions CI/CD, AWS EC2 deployment, Prometheus, and Grafana).

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React.js, Vite, Tailwind CSS, Recharts, Leaflet.js + OpenStreetMap |
| **Backend** | Python 3.11, FastAPI, Pydantic v2, PyJWT / Passlib |
| **Storage (Initial)** | Thread- & process-safe JSON File Storage (`backend/data/*.json`) with atomic writes & schema validation (no external database required) |
| **Machine Learning** | Pandas, NumPy, Scikit-learn (Random Forest Classifier + Regressor, storage-agnostic) |
| **Monitoring** | Prometheus (`prometheus_client` + cAdvisor/node-exporter), Grafana |
| **DevOps & CI/CD** | Git, GitHub, GitHub Actions, Docker, Docker Compose, AWS EC2 |
| **Testing** | Pytest, Vitest + React Testing Library |

---

## Project Folder Structure

```text
smart-city-traffic-management/
├── frontend/               # React + Vite + Tailwind + Leaflet + Recharts
├── backend/                # FastAPI + Pydantic + Prometheus metrics
│   └── data/               # JSON storage files (locations, traffic, incidents, users, notifications, predictions)
├── ml-model/               # Standalone training scripts, evaluation metrics, saved joblib artifacts
├── dataset/                # Chennai synthetic/historical traffic dataset generator & CSV
├── docker/                 # Dockerfiles (frontend, backend) & nginx config
├── monitoring/
│   ├── prometheus/         # prometheus.yml & alert rules
│   └── grafana/            # Provisioned datasources & dashboards
├── .github/
│   └── workflows/          # GitHub Actions CI/CD pipelines
├── tests/                  # Integration & end-to-end verification tests
├── docs/                   # Architecture, DevOps, ML, Storage, and User documentation
├── docker-compose.yml      # Multi-container orchestration (added in Phase 7)
├── .env.example            # Template for environment variables
├── .gitignore              # Git ignore rules
└── README.md               # Project overview
```

---

## Incremental Development Roadmap

- [x] **Phase 1:** Project planning, environment inspection, repository setup, and JSON-backed system architecture
- [ ] **Phase 2:** Concurrency-safe JSON storage service, 6 JSON data files, Pydantic schemas, and FastAPI REST APIs
- [ ] **Phase 3:** React frontend Control Room UI & Traffic Monitoring
- [ ] **Phase 4:** Standalone Machine Learning model training, real evaluation metrics & prediction integration
- [ ] **Phase 5:** Incident Management workflow & Leaflet OpenStreetMap interactive map
- [ ] **Phase 6:** JWT Authentication, RBAC & In-App Notifications
- [ ] **Phase 7:** Dockerfiles & Docker Compose stack (with persistent volume for JSON data)
- [ ] **Phase 8:** GitHub Actions CI/CD pipeline
- [ ] **Phase 9:** Prometheus & Grafana monitoring dashboards
- [ ] **Phase 10:** AWS EC2 deployment configuration & hardening
- [ ] **Phase 11:** Comprehensive testing, debugging & full academic documentation

---

## Quick Note on Data & Persistence

- **Zero External DB Setup:** The application runs locally and in containers using validated JSON files under `backend/data/` protected by file locks and atomic temp-file replacement—no PostgreSQL installation is required.
- **Simulated Telemetry Transparency:** Traffic sensor streams in the Monitoring and Map views use **simulated corridor telemetry** modeled on Chennai arterial roads and are clearly labeled as **Simulated Telemetry** in both API payloads and UI components.
- **Real ML Metrics:** Model evaluation metrics (Accuracy, F1-Score, MAE, RMSE) are calculated directly on held-out test splits during training and never fabricated.
