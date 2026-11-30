"""CLI helper to initialize and seed the six JSON data files."""

from app.config import get_settings
from app.services.seed_service import seed_initial_data
from app.storage.repositories import get_storage_registry


def main() -> None:
    settings = get_settings()
    storage = get_storage_registry(settings.data_dir)
    seed_initial_data(storage, settings)
    print(f"Seeded JSON storage in: {settings.data_dir}")


if __name__ == "__main__":
    main()
