"""Application configuration loaded from environment variables and .env files."""

from functools import lru_cache
from pathlib import Path
from typing import List
import secrets
import warnings

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_ROOT = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_ROOT.parent


class Settings(BaseSettings):
    """Typed runtime settings sourced from environment variables or .env."""

    model_config = SettingsConfigDict(
        env_file=(str(PROJECT_ROOT / ".env"), str(BACKEND_ROOT / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Smart City Traffic Management API"
    app_version: str = "2.1.0"
    app_env: str = "development"
    debug: bool = True
    api_v1_prefix: str = "/api/v1"
    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:3000,http://127.0.0.1:3000"
    )

    # JSON file-based storage
    data_dir: Path = Field(default=BACKEND_ROOT / "data")
    storage_lock_timeout_seconds: float = 10.0

    # Configurable rule-based congestion classification thresholds (%)
    congestion_low_max_pct: float = Field(default=40.0, gt=0.0, lt=100.0)
    congestion_medium_max_pct: float = Field(default=70.0, gt=0.0, le=100.0)

    # JWT Security
    jwt_secret_key: str = ""
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60

    # Optional development seed bootstrap accounts
    initial_admin_email: str = "admin@smartcity-chennai.local"
    initial_admin_password: str = ""
    initial_operator_email: str = "operator@smartcity-chennai.local"
    initial_operator_password: str = ""

    @field_validator("data_dir", mode="before")
    @classmethod
    def _resolve_relative_path(cls, value: str | Path) -> Path:
        path = Path(value)
        if not path.is_absolute():
            return (PROJECT_ROOT / path).resolve()
        return path

    @model_validator(mode="after")
    def _validate_thresholds(self) -> "Settings":
        if self.congestion_low_max_pct >= self.congestion_medium_max_pct:
            raise ValueError(
                "congestion_low_max_pct must be strictly less than congestion_medium_max_pct."
            )
        return self

    @property
    def cors_origin_list(self) -> List[str]:
        """Parse comma-separated CORS origins."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def get_effective_jwt_secret(self) -> str:
        """Return configured JWT secret or generate an ephemeral one in dev/test mode."""
        if self.jwt_secret_key and not self.jwt_secret_key.startswith("CHANGE_ME"):
            return self.jwt_secret_key
        if self.app_env.lower() == "production":
            raise RuntimeError(
                "JWT_SECRET_KEY must be set to a strong secret in production."
            )
        if not hasattr(self, "_ephemeral_jwt_secret"):
            object.__setattr__(self, "_ephemeral_jwt_secret", secrets.token_hex(32))
            warnings.warn(
                "JWT_SECRET_KEY not set; using an ephemeral dev secret for this process.",
                RuntimeWarning,
                stacklevel=2,
            )
        return self._ephemeral_jwt_secret


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
