"""Central registry binding all six JSON storage collections."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Optional

from app.config import get_settings
from app.schemas import (
    IncidentRecord,
    NotificationRecord,
    PredictionRecord,
    TrafficLocationRecord,
    TrafficReadingRecord,
    UserRecord,
)
from app.storage.json_store import JsonStorageService


class StorageRegistry:
    """Provides typed JsonStorageService instances for all six JSON files."""

    def __init__(self, data_dir: Path | str, lock_timeout: float = 10.0) -> None:
        self.data_dir = Path(data_dir).resolve()
        self.locations = JsonStorageService(
            self.data_dir / "traffic_locations.json",
            TrafficLocationRecord,
            lock_timeout=lock_timeout,
        )
        self.traffic_data = JsonStorageService(
            self.data_dir / "traffic_data.json",
            TrafficReadingRecord,
            lock_timeout=lock_timeout,
        )
        self.incidents = JsonStorageService(
            self.data_dir / "incidents.json",
            IncidentRecord,
            lock_timeout=lock_timeout,
        )
        self.users = JsonStorageService(
            self.data_dir / "users.json",
            UserRecord,
            lock_timeout=lock_timeout,
        )
        self.notifications = JsonStorageService(
            self.data_dir / "notifications.json",
            NotificationRecord,
            lock_timeout=lock_timeout,
        )
        self.prediction_history = JsonStorageService(
            self.data_dir / "prediction_history.json",
            PredictionRecord,
            lock_timeout=lock_timeout,
        )

    def ensure_all_files(self) -> None:
        """Ensure all six JSON storage files exist on disk with valid empty envelopes."""
        for store in (
            self.locations,
            self.traffic_data,
            self.incidents,
            self.users,
            self.notifications,
            self.prediction_history,
        ):
            store.ensure_initialized()


@lru_cache(maxsize=4)
def _cached_registry(resolved_dir: str, lock_timeout: float) -> StorageRegistry:
    return StorageRegistry(Path(resolved_dir), lock_timeout=lock_timeout)


def get_storage_registry(data_dir: Optional[Path] = None) -> StorageRegistry:
    """FastAPI dependency returning the StorageRegistry for the configured DATA_DIR."""
    settings = get_settings()
    target_dir = Path(data_dir or settings.data_dir).resolve()
    return _cached_registry(str(target_dir), settings.storage_lock_timeout_seconds)
