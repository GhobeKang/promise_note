"""Authenticated profile contract."""

from pydantic import BaseModel, ConfigDict, Field


class ProfileUpdate(BaseModel):
    """Profile fields accepted from the client."""

    model_config = ConfigDict(frozen=True)
    timezone: str = Field(min_length=1)


class ProfileResponse(BaseModel):
    """Profile fields returned to the client."""

    model_config = ConfigDict(frozen=True)
    user_id: str
    timezone: str
