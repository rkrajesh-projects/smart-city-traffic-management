"""Unit and concurrency tests for JsonStorageService."""

from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

from pydantic import BaseModel, Field, ValidationError
import pytest

from app.storage.json_store import JsonStorageService, StorageCorruptedError


class SampleItem(BaseModel):
    id: str
    counter: int = Field(ge=0)


def _process_append_worker(args: tuple[str, int, int]) -> None:
    """Top-level picklable worker for multiprocessing concurrency verification."""
    file_path_str, worker_id, count = args
    store = JsonStorageService(Path(file_path_str), SampleItem, lock_timeout=15.0)
    for idx in range(count):
        store.append(SampleItem(id=f"p{worker_id}-{idx}", counter=idx))


def test_initialize_and_crud_operations(tmp_path: Path) -> None:
    target = tmp_path / "items.json"
    store = JsonStorageService(target, SampleItem)
    store.ensure_initialized()

    assert target.exists()
    assert store.list_all() == []

    created = store.append(SampleItem(id="item-1", counter=5))
    assert created.id == "item-1"
    assert store.get_by_id("item-1") == created

    updated = store.update_by_id(
        "item-1", lambda item: item.model_copy(update={"counter": item.counter + 10})
    )
    assert updated is not None
    assert updated.counter == 15

    assert store.delete_by_id("item-1") is True
    assert store.delete_by_id("item-1") is False
    assert store.list_all() == []


def test_pydantic_validation_blocks_invalid_writes(tmp_path: Path) -> None:
    target = tmp_path / "validated.json"
    store = JsonStorageService(target, SampleItem)
    store.append(SampleItem(id="ok", counter=1))

    with pytest.raises(ValidationError):
        store.append(SampleItem(id="bad", counter=-5))

    assert len(store.list_all()) == 1


def test_corrupted_json_raises_explicit_error(tmp_path: Path) -> None:
    target = tmp_path / "corrupt.json"
    target.write_text("{broken json", encoding="utf-8")
    store = JsonStorageService(target, SampleItem)

    with pytest.raises(StorageCorruptedError):
        store.list_all()


def test_no_temp_files_left_after_atomic_write(tmp_path: Path) -> None:
    target = tmp_path / "atomic.json"
    store = JsonStorageService(target, SampleItem)
    for i in range(5):
        store.append(SampleItem(id=f"k-{i}", counter=i))

    leftover_tmps = list(tmp_path.glob("*.tmp.*"))
    assert leftover_tmps == []


def test_multithreaded_concurrent_writes_preserve_all_updates(tmp_path: Path) -> None:
    target = tmp_path / "threaded.json"
    store = JsonStorageService(target, SampleItem, lock_timeout=15.0)
    store.ensure_initialized()

    num_threads = 10
    writes_per_thread = 20

    def _worker(tid: int) -> None:
        for j in range(writes_per_thread):
            store.append(SampleItem(id=f"t{tid}-{j}", counter=j))

    with ThreadPoolExecutor(max_workers=num_threads) as pool:
        list(pool.map(_worker, range(num_threads)))

    items = store.list_all()
    assert len(items) == num_threads * writes_per_thread
    assert len({item.id for item in items}) == num_threads * writes_per_thread


def test_multiprocess_concurrent_writes_preserve_all_updates(tmp_path: Path) -> None:
    target = tmp_path / "multiprocess.json"
    store = JsonStorageService(target, SampleItem, lock_timeout=15.0)
    store.ensure_initialized()

    num_processes = 4
    writes_per_process = 15
    jobs = [(str(target), pid, writes_per_process) for pid in range(num_processes)]

    with ProcessPoolExecutor(max_workers=num_processes) as pool:
        list(pool.map(_process_append_worker, jobs))

    items = store.list_all()
    assert len(items) == num_processes * writes_per_process
    assert len({item.id for item in items}) == num_processes * writes_per_process
