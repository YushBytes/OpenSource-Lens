import asyncio
import os

from alembic import context
from sqlalchemy import Connection

from app.config import Settings
from app.db import create_engine, metadata


def run(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=metadata)
    with context.begin_transaction():
        context.run_migrations()


async def main() -> None:
    # Migrations need only the database, so they run without the GitHub credentials.
    url = os.environ.get("LENS_DATABASE_URL") or Settings().database_url.get_secret_value()
    engine = create_engine(url)
    async with engine.connect() as connection:
        await connection.run_sync(run)
    await engine.dispose()


asyncio.run(main())
