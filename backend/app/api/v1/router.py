"""Root API v1 router combining all feature routers."""

from fastapi import APIRouter

from app.api.v1 import (
    auth,
    dashboard,
    health,
    incidents,
    notifications,
    predictions,
    traffic,
)


api_v1_router = APIRouter()
api_v1_router.include_router(health.router)
api_v1_router.include_router(auth.router)
api_v1_router.include_router(dashboard.router)
api_v1_router.include_router(traffic.router)
api_v1_router.include_router(incidents.router)
api_v1_router.include_router(predictions.router)
api_v1_router.include_router(notifications.router)
