"""FastAPI application entrypoint with Swagger UI, Prometheus metrics, and JSON seeding."""

from contextlib import asynccontextmanager
import time
from typing import AsyncIterator

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from prometheus_client import CONTENT_TYPE_LATEST, Counter, Histogram, generate_latest

from app.api.v1.health import health_check
from app.api.v1.router import api_v1_router
from app.config import Settings, get_settings
from app.services.seed_service import seed_initial_data
from app.storage.json_store import StorageError
from app.storage.repositories import get_storage_registry


HTTP_REQUESTS_TOTAL = Counter(
    "smart_traffic_http_requests_total",
    "Total HTTP requests handled by FastAPI",
    ["method", "path", "status_code"],
)
HTTP_REQUEST_DURATION = Histogram(
    "smart_traffic_http_request_duration_seconds",
    "HTTP request latency in seconds",
    ["method", "path"],
)


def create_app(settings_override: Settings | None = None) -> FastAPI:
    """Application factory enabling clean test isolation and production startup."""
    settings = settings_override or get_settings()

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        storage = get_storage_registry(settings.data_dir)
        seed_initial_data(storage, settings)
        yield

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "REST API for the Smart City Rule-Based Traffic Congestion Monitoring "
            "and Incident Management System (Chennai demo, concurrency-safe JSON storage)."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    if settings_override is not None:
        app.dependency_overrides[get_settings] = lambda: settings
        app.dependency_overrides[get_storage_registry] = lambda: get_storage_registry(
            settings.data_dir
        )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def metrics_middleware(request: Request, call_next) -> Response:
        start = time.perf_counter()
        response = await call_next(request)
        elapsed = time.perf_counter() - start
        route = request.scope.get("route")
        path_label = route.path if route is not None else request.url.path
        HTTP_REQUESTS_TOTAL.labels(
            method=request.method,
            path=path_label,
            status_code=str(response.status_code),
        ).inc()
        HTTP_REQUEST_DURATION.labels(method=request.method, path=path_label).observe(
            elapsed
        )
        return response

    @app.exception_handler(StorageError)
    async def storage_error_handler(_: Request, exc: StorageError) -> JSONResponse:
        return JSONResponse(
            status_code=500,
            content={"detail": f"JSON storage error: {exc}"},
        )

    app.include_router(api_v1_router, prefix=settings.api_v1_prefix)

    @app.get("/health", tags=["Health"], summary="Root health endpoint")
    def root_health() -> dict:
        storage = get_storage_registry(settings.data_dir)
        return health_check(storage=storage, settings=settings)

    @app.get("/metrics", tags=["Monitoring"], summary="Prometheus metrics endpoint")
    def prometheus_metrics() -> Response:
        return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)

    return app


app = create_app()
