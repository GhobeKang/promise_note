import pytest
from pydantic import ValidationError

from promise_archive.config import Settings


def test_settings_accepts_missing_supabase_configuration() -> None:
    # Given: no optional Supabase integration configuration
    # When: settings are constructed
    settings = Settings(_env_file=None)

    # Then: the health-only application configuration is valid
    assert settings.supabase_url is None
    assert settings.supabase_publishable_key is None


def test_settings_rejects_an_invalid_supabase_url() -> None:
    # Given: malformed Supabase integration configuration
    # When / Then: settings validation rejects the input at the boundary
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            supabase_url="not-a-url",
            supabase_publishable_key="local-publishable-key",
        )
