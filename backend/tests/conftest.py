"""Pytest configuration and isolated FastAPI TestClient fixtures."""

from pathlib import Path
import sys

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402
from app.schemas import UserRecord  # noqa: E402
from app.security import create_access_token, hash_password  # noqa: E402
from app.storage.repositories import StorageRegistry, get_storage_registry  # noqa: E402


@pytest.fixture()
def test_settings(tmp_path: Path) -> Settings:
    """Return isolated Settings pointing to a fresh temporary data directory."""
    return Settings(
        app_env="testing",
        debug=True,
        data_dir=tmp_path / "data",
        jwt_secret_key="test-only-jwt-secret-key-at-least-32-chars",
        model_artifact_path=tmp_path / "nonexistent" / "congestion_model.joblib",
        model_metadata_path=tmp_path / "nonexistent" / "model_metrics.json",
        initial_admin_password="",
        initial_operator_password="",
    )


@pytest.fixture()
def client(test_settings: Settings) -> TestClient:
    """Provide a FastAPI TestClient with lifespan seeding in an isolated temp dir."""
    app = create_app(settings_override=test_settings)
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def storage(test_settings: Settings) -> StorageRegistry:
    """Provide the StorageRegistry matching `test_settings`."""
    return get_storage_registry(test_settings.data_dir)


@pytest.fixture()
def admin_user(
    client: TestClient, storage: StorageRegistry
) -> UserRecord:
    """Create and persist an isolated test admin account."""
    admin = UserRecord(
        full_name="Test Admin",
        email="test.admin@example.com",
        hashed_password=hash_password("AdminPass!123"),
        role="admin",
    )
    return storage.users.append(admin)


@pytest.fixture()
def regular_user(
    client: TestClient, storage: StorageRegistry
) -> UserRecord:
    """Create and persist an isolated test regular user account."""
    user = UserRecord(
        full_name="Test Citizen",
        email="test.user@example.com",
        hashed_password=hash_password("UserPass!123"),
        role="user",
    )
    return storage.users.append(user)


@pytest.fixture()
def admin_headers(admin_user: UserRecord, test_settings: Settings) -> dict[str, str]:
    """Authorization header for test admin."""
    token, _ = create_access_token(admin_user, settings=test_settings)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def user_headers(regular_user: UserRecord, test_settings: Settings) -> dict[str, str]:
    """Authorization header for test regular user."""
    token, _ = create_access_token(regular_user, settings=test_settings)
    return {"Authorization": f"Bearer {token}"}
