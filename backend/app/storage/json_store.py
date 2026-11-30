"""Thread-safe, cross-process-safe, schema-validated atomic JSON storage service."""

from __future__ import annotations

from contextlib import contextmanager
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import threading
from typing import Callable, Generic, Iterator, List, Optional, Tuple, Type, TypeVar
import uuid

from filelock import FileLock, Timeout
from pydantic import BaseModel, Field, ValidationError


ModelT = TypeVar("ModelT", bound=BaseModel)
ResultT = TypeVar("ResultT")


class StorageError(RuntimeError):
    """Base exception for JSON storage operations."""


class StorageLockTimeoutError(StorageError):
    """Raised when a file lock cannot be acquired within the timeout."""


class StorageCorruptedError(StorageError):
    """Raised when stored JSON cannot be parsed or fails schema validation."""


class _Envelope(BaseModel):
    """Top-level wrapper stored inside each JSON collection file."""

    version: int = 1
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    items: list = Field(default_factory=list)


_REGISTRY_GUARD = threading.Lock()
_THREAD_LOCKS: dict[str, threading.RLock] = {}


def _get_thread_lock(resolved_path: str) -> threading.RLock:
    """Return a shared per-file RLock within the current Python process."""
    with _REGISTRY_GUARD:
        lock = _THREAD_LOCKS.get(resolved_path)
        if lock is None:
            lock = threading.RLock()
            _THREAD_LOCKS[resolved_path] = lock
        return lock


class JsonStorageService(Generic[ModelT]):
    """Reusable JSON file persistence service with validation, locking, and atomic writes."""

    def __init__(
        self,
        file_path: Path | str,
        item_model: Type[ModelT],
        lock_timeout: float = 10.0,
    ) -> None:
        self.file_path = Path(file_path).resolve()
        self.item_model = item_model
        self.lock_timeout = lock_timeout
        self._lock_file_path = self.file_path.with_name(f"{self.file_path.name}.lock")
        self._thread_lock = _get_thread_lock(str(self.file_path))

    @contextmanager
    def _locked(self) -> Iterator[None]:
        """Acquire both in-process RLock and OS-level FileLock in a fixed order."""
        self.file_path.parent.mkdir(parents=True, exist_ok=True)
        acquired_thread = self._thread_lock.acquire(timeout=self.lock_timeout)
        if not acquired_thread:
            raise StorageLockTimeoutError(
                f"Timed out waiting for thread lock on {self.file_path.name}"
            )
        file_lock = FileLock(str(self._lock_file_path), timeout=self.lock_timeout)
        try:
            try:
                file_lock.acquire()
            except Timeout as exc:
                raise StorageLockTimeoutError(
                    f"Timed out waiting for file lock on {self.file_path.name}"
                ) from exc
            try:
                yield
            finally:
                file_lock.release()
        finally:
            self._thread_lock.release()

    def ensure_initialized(self) -> None:
        """Create the JSON file with an empty envelope if it does not yet exist."""
        with self._locked():
            if not self.file_path.exists():
                self._write_items_unlocked([])

    def _read_items_unlocked(self) -> List[ModelT]:
        """Read and validate all records while holding the lock."""
        if not self.file_path.exists():
            self._write_items_unlocked([])
            return []

        try:
            raw_text = self.file_path.read_text(encoding="utf-8")
        except OSError as exc:
            raise StorageError(f"Failed to read {self.file_path.name}: {exc}") from exc

        if not raw_text.strip():
            raise StorageCorruptedError(
                f"Storage file {self.file_path.name} is unexpectedly empty."
            )

        try:
            payload = json.loads(raw_text)
        except json.JSONDecodeError as exc:
            raise StorageCorruptedError(
                f"Malformed JSON in {self.file_path.name}: {exc}"
            ) from exc

        try:
            envelope = _Envelope.model_validate(payload)
            return [self.item_model.model_validate(item) for item in envelope.items]
        except ValidationError as exc:
            raise StorageCorruptedError(
                f"Schema validation failed for {self.file_path.name}: {exc}"
            ) from exc

    def _write_items_unlocked(self, items: List[ModelT]) -> None:
        """Validate and atomically replace the target JSON file using temp-file + os.replace."""
        self.file_path.parent.mkdir(parents=True, exist_ok=True)
        validated = [self.item_model.model_validate(item) for item in items]
        envelope = {
            "version": 1,
            "updated_at": datetime.now(timezone.utc).isoformat(),
            "items": [item.model_dump(mode="json") for item in validated],
        }
        serialized = json.dumps(envelope, indent=2, ensure_ascii=False) + "\n"

        tmp_path = self.file_path.with_name(
            f".{self.file_path.name}.tmp.{uuid.uuid4().hex}"
        )
        try:
            with open(tmp_path, "w", encoding="utf-8", newline="\n") as handle:
                handle.write(serialized)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_path, self.file_path)
        except Exception as exc:
            if tmp_path.exists():
                try:
                    tmp_path.unlink()
                except OSError:
                    pass
            if isinstance(exc, StorageError):
                raise
            raise StorageError(
                f"Atomic write failed for {self.file_path.name}: {exc}"
            ) from exc

    def list_all(self) -> List[ModelT]:
        """Return all validated items in the collection."""
        with self._locked():
            return self._read_items_unlocked()

    def count(self) -> int:
        """Return total number of items in the collection."""
        return len(self.list_all())

    def get_by_id(self, item_id: str) -> Optional[ModelT]:
        """Find a single item by its `id` attribute."""
        with self._locked():
            for item in self._read_items_unlocked():
                if getattr(item, "id", None) == item_id:
                    return item
            return None

    def find(self, predicate: Callable[[ModelT], bool]) -> List[ModelT]:
        """Return all items matching `predicate`."""
        with self._locked():
            return [item for item in self._read_items_unlocked() if predicate(item)]

    def find_one(self, predicate: Callable[[ModelT], bool]) -> Optional[ModelT]:
        """Return the first item matching `predicate` or None."""
        with self._locked():
            for item in self._read_items_unlocked():
                if predicate(item):
                    return item
            return None

    def transaction(
        self, mutator: Callable[[List[ModelT]], Tuple[List[ModelT], ResultT]]
    ) -> ResultT:
        """Execute an atomic read-modify-write transaction under thread and file locks."""
        with self._locked():
            items = self._read_items_unlocked()
            updated_items, result = mutator(items)
            self._write_items_unlocked(updated_items)
            return result

    def append(self, item: ModelT) -> ModelT:
        """Append a validated item atomically."""
        validated = self.item_model.model_validate(item)

        def _mutator(items: List[ModelT]) -> Tuple[List[ModelT], ModelT]:
            items.append(validated)
            return items, validated

        return self.transaction(_mutator)

    def update_by_id(
        self, item_id: str, updater: Callable[[ModelT], ModelT]
    ) -> Optional[ModelT]:
        """Update an existing item by `id` atomically; returns None if not found."""

        def _mutator(items: List[ModelT]) -> Tuple[List[ModelT], Optional[ModelT]]:
            for idx, existing in enumerate(items):
                if getattr(existing, "id", None) == item_id:
                    updated = self.item_model.model_validate(updater(existing))
                    items[idx] = updated
                    return items, updated
            return items, None

        with self._locked():
            items = self._read_items_unlocked()
            for idx, existing in enumerate(items):
                if getattr(existing, "id", None) == item_id:
                    updated = self.item_model.model_validate(updater(existing))
                    items[idx] = updated
                    self._write_items_unlocked(items)
                    return updated
            return None

    def delete_by_id(self, item_id: str) -> bool:
        """Delete an item by `id` atomically; returns True if deleted."""
        with self._locked():
            items = self._read_items_unlocked()
            remaining = [item for item in items if getattr(item, "id", None) != item_id]
            if len(remaining) == len(items):
                return False
            self._write_items_unlocked(remaining)
            return True

    def replace_all(self, items: List[ModelT]) -> List[ModelT]:
        """Atomically overwrite the entire collection with validated items."""
        with self._locked():
            validated = [self.item_model.model_validate(item) for item in items]
            self._write_items_unlocked(validated)
            return validated
