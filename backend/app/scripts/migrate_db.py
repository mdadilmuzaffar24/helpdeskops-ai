"""CLI script to apply versioned, idempotent PostgreSQL migrations.

Usage:
    docker exec helpdeskops-backend python -m app.scripts.migrate_db
"""

import argparse
import json
import sys

from app.core.config import get_settings
from app.core.logging import configure_logging
from app.db.migrator import apply_migrations


def main() -> int:
    parser = argparse.ArgumentParser(description="Apply versioned PostgreSQL migrations.")
    parser.add_argument(
        "--migrations-dir",
        default=None,
        help="Path to SQL migrations directory (defaults to DB_MIGRATIONS_DIR).",
    )
    args = parser.parse_args()

    settings = get_settings()
    configure_logging(settings.log_level)
    migrations_dir = args.migrations_dir or settings.db_migrations_dir

    result = apply_migrations(conninfo=settings.postgres_conninfo, migrations_dir=migrations_dir)
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
