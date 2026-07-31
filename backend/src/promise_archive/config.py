"""Runtime configuration parsed from the process environment."""

from functools import lru_cache

from pydantic import HttpUrl
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration available to the backend process."""

    model_config = SettingsConfigDict(
        env_file=".env", env_prefix="PROMISE_ARCHIVE_", extra="ignore"
    )

    app_name: str = "Promise Archive API"
    supabase_url: HttpUrl | None = None
    supabase_publishable_key: str | None = None
    supabase_jwt_issuer: str | None = None
    supabase_jwt_audience: str = "authenticated"
    supabase_allow_legacy_hs256: bool = False


@lru_cache
def get_settings() -> Settings:
    """Return the process-wide parsed settings."""
    return Settings()
