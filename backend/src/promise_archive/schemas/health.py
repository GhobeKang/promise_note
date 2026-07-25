"""Health endpoint response schema."""

from typing import Literal

from pydantic import BaseModel, ConfigDict


class HealthResponse(BaseModel):
    """Stable response returned by the public health endpoint."""

    model_config = ConfigDict(frozen=True)

    status: Literal["ok"] = "ok"
