# DevOps, CI/CD, Docker, Monitoring & AWS Deployment Guide

## 9. DevOps Architecture

The DevOps architecture automates quality verification, container packaging, deployment, and runtime observability:

```mermaid
flowchart LR
    Dev["Local Git Push (main)"] --> GHA_CI["GitHub Actions: CI Pipeline\nRuff + Pytest + Vitest + Vite Build + Docker Build"]
    GHA_CI -->|Only on Success| GHA_CD["GitHub Actions: Deploy to AWS EC2\nSSH + .env from GitHub Secrets + docker compose up"]
    GHA_CD --> EC2["AWS EC2 Ubuntu Instance"]
    EC2 --> Stack["Docker Compose Stack\nFrontend (80), Backend (8000), Prometheus (9090), Grafana (3001), cAdvisor (8080)"]
```

---

## 10. CI/CD Pipeline Explanation (`.github/workflows/`)

### `ci.yml` — Continuous Integration
Triggered on every `push` and `pull_request` to `main`:
1. **`backend-ci`:** Checks out code, sets up Python 3.11, installs `backend/requirements.txt`, runs `ruff check app tests` for code quality, and executes `pytest -v` (16 automated unit, concurrency, RBAC, and API tests).
2. **`frontend-ci`:** Sets up Node.js 22, runs `npm ci`, executes Vitest + React Testing Library (`npm test`), and builds the production Vite bundle (`npm run build`).
3. **`docker-build`:** Runs only after `backend-ci` and `frontend-ci` pass; validates `docker-compose.yml` (`docker compose config -q`) and builds both `docker/backend.Dockerfile` and `docker/frontend.Dockerfile`.

### `deploy.yml` — Continuous Deployment to AWS EC2
Triggered via `workflow_run` only when `CI Pipeline` finishes with `conclusion == 'success'` on `main` (or manual `workflow_dispatch`):
1. Validates required GitHub Secrets (`EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`).
2. Connects via SSH, syncs `main`, generates `.env` cleanly from GitHub Secrets (`JWT_SECRET_KEY`, `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD`, `GF_SECURITY_ADMIN_USER`, `GF_SECURITY_ADMIN_PASSWORD`), and executes `docker compose up -d --build --remove-orphans`.
3. Verifies container health via `curl -fsS http://127.0.0.1:8000/health` and `http://127.0.0.1/healthz`.

---

## 11. Docker Implementation

- **`docker/backend.Dockerfile`:** Slim Python 3.11 image running FastAPI/Uvicorn as non-root `appuser`, storing JSON collections in `/app/data` with a built-in `/health` Docker `HEALTHCHECK`.
- **`docker/frontend.Dockerfile`:** Multi-stage Node 22 build → Nginx 1.27 Alpine serving the React SPA and reverse-proxying `/api/`, `/docs`, `/openapi.json`, and `/metrics` to `backend:8000`.
- **`docker-compose.yml`:** Orchestrates `backend`, `frontend`, `cadvisor`, `prometheus`, and `grafana` using named persistent volumes (`traffic_json_data`, `prometheus_data`, `grafana_data`) and `depends_on: condition: service_healthy`.

---

## 12. AWS EC2 Deployment Guide (Cost-Conscious)

### Recommended Instance (Free-Tier / Low-Cost)
- **OS:** Ubuntu Server 24.04 LTS (64-bit x86)
- **Instance Type:** `t3.small` (2 vCPU, 2 GB RAM — recommended when running all 5 containers including Grafana + cAdvisor) or `t2.micro` / `t3.micro` (Free Tier with 2 GB swap enabled)
- **Storage:** 20 GB gp3 EBS volume

### AWS Security Group Inbound Rules
| Port | Protocol | Source | Purpose |
|---|---|---|---|
| `22` | TCP | My IP only | SSH & GitHub Actions deployment |
| `80` | TCP | `0.0.0.0/0` | Nginx Frontend & reverse-proxied API (`/api/v1`) |
| `3001` | TCP | Admin / My IP | Grafana Observability Dashboards |
| `9090` | TCP | Admin / My IP | Prometheus UI (restrict to admin IP in production) |
| `8000` | TCP | Optional / Internal | Direct FastAPI Swagger UI (already proxied via port `80/docs`) |

### EC2 First-Time Setup Steps
1. SSH into your EC2 instance and run `docker/ec2-setup.sh` to install Docker Engine and Docker Compose v2.
2. Add the following **GitHub Repository Secrets** (`Settings -> Secrets and variables -> Actions`):
   - `EC2_HOST`: EC2 Public IPv4 or DNS
   - `EC2_USER`: `ubuntu`
   - `EC2_SSH_KEY`: Private `.pem` key contents
   - `JWT_SECRET_KEY`: Random 64-char hex string (`openssl rand -hex 32`)
   - `INITIAL_ADMIN_EMAIL` / `INITIAL_ADMIN_PASSWORD`
   - `GF_SECURITY_ADMIN_USER` / `GF_SECURITY_ADMIN_PASSWORD`
3. Trigger the `Deploy to AWS EC2` workflow or run `docker compose up -d --build` on the EC2 host.

---

## 13. Monitoring and Logging (`monitoring/`)

- **FastAPI `/metrics`:** Exposes `smart_traffic_http_requests_total` (by method, path, status code), `smart_traffic_http_request_duration_seconds` histogram, and Python process CPU/RSS memory metrics.
- **Prometheus (`monitoring/prometheus/prometheus.yml`):** Scrapes `backend:8000/metrics` and `cadvisor:8080` every `15s`, evaluating `alert_rules.yml` (`BackendApiDown`, `HighHttpErrorRate`, `HighApiLatencyP95`).
- **Grafana (`monitoring/grafana/`):** Auto-provisions the Prometheus datasource and loads **Smart City Traffic Control Room - Observability** dashboard (`smart-traffic-overview.json`) displaying API availability, request rate, p50/p95 response latency, 5xx error rate, and container CPU/memory usage.
