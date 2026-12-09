from collections.abc import AsyncIterator

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from .config import settings

engine = create_async_engine(settings.database_url, pool_pre_ping=True)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncIterator[AsyncSession]:
    async with SessionLocal() as session:
        yield session


_MIGRATIONS = (  # create_all never alters existing tables, so new columns are added here (PostgreSQL, idempotent)
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS advance_confirmed BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS advance_paid_at TIMESTAMPTZ",
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS advance_txn VARCHAR(40) NOT NULL DEFAULT ''",
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS remaining_paid_at TIMESTAMPTZ",
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS remaining_txn VARCHAR(40) NOT NULL DEFAULT ''",
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ",
    # projects that were already past the advance stage before this change count as confirmed
    "UPDATE projects SET advance_confirmed = TRUE WHERE advance_paid AND NOT advance_confirmed "
    "AND status IN ('ongoing', 'delivered', 'finished')",
)


def migrate(conn) -> None:
    if conn.dialect.name != "postgresql":
        return
    for ddl in _MIGRATIONS:
        conn.execute(sa.text(ddl))
