from sqlalchemy import (
    BigInteger,
    Column,
    Date,
    DateTime,
    Integer,
    LargeBinary,
    MetaData,
    String,
    Table,
    func,
)
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

metadata = MetaData()

# One row per sign-in in progress. Consumed (deleted) by the first callback that uses it.
login_attempts = Table(
    "login_attempts",
    metadata,
    Column("state_hash", LargeBinary(32), primary_key=True),
    Column("browser_hash", LargeBinary(32), nullable=False),
    Column("code_verifier", String(128), nullable=False),
    Column("extension_redirect", String(200), nullable=False),
    Column("extension_state", String(128), nullable=False),
    Column("extension_challenge", String(128), nullable=False),
    Column("expires_at", DateTime(timezone=True), nullable=False, index=True),
)

# A session is created at the callback with a handoff code, and becomes usable when the
# extension swaps that code for a session token. Codes and tokens are stored only as hashes.
sessions = Table(
    "sessions",
    metadata,
    Column("token_hash", LargeBinary(32), primary_key=True),
    Column("handoff_challenge", String(128), nullable=True),
    Column("handoff_expires_at", DateTime(timezone=True), nullable=True, index=True),
    Column("github_id", BigInteger, nullable=False),
    Column("github_login", String(100), nullable=False),
    Column("github_token", LargeBinary, nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    Column("expires_at", DateTime(timezone=True), nullable=False, index=True),
)

# How many AI requests an account made on a day, to limit cost. Never what was asked.
ai_usage = Table(
    "ai_usage",
    metadata,
    Column("day", Date, primary_key=True),
    Column("github_id", BigInteger, primary_key=True, autoincrement=False),
    Column("requests", Integer, nullable=False),
)

# What AI requests cost on a day, for everyone together, in millionths of a US dollar.
ai_spending = Table(
    "ai_spending",
    metadata,
    Column("day", Date, primary_key=True),
    Column("micro_usd", BigInteger, nullable=False),
)


def create_engine(url: str) -> AsyncEngine:
    # hide_parameters keeps bound values, such as encrypted tokens, out of error messages.
    return create_async_engine(url, hide_parameters=True, pool_pre_ping=True)
