"""Promise execution API contracts."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from promise_archive.schemas.evidence import ExecutionEvidence

ExecutionOutcome = Literal[
    "small", "continued", "spontaneous", "returned", "moved", "abandoned"
]


class ExecutionStartBody(BaseModel):
    model_config = ConfigDict(frozen=True)

    opportunity_id: UUID | None = None
    context: str | None = Field(default=None, max_length=500)

    @field_validator("context", mode="before")
    @classmethod
    def trim_text(cls, value: str | None) -> str | None:
        return value.strip() if isinstance(value, str) else value


class ExecutionStart(ExecutionStartBody):
    model_config = ConfigDict(frozen=True)

    routine_id: UUID


class ExecutionFinish(BaseModel):
    model_config = ConfigDict(frozen=True)

    outcome: Literal["small", "continued", "spontaneous", "returned", "moved"]


class PromiseExecution(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: UUID
    routine_id: UUID
    opportunity_id: UUID | None = None
    started_at: datetime
    ended_at: datetime | None = None
    minimum_completed_at: datetime | None = None
    outcome: ExecutionOutcome | None = None
    context: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class ExecutionDetail(PromiseExecution):
    model_config = ConfigDict(frozen=True)

    evidence: list[ExecutionEvidence] = Field(default_factory=list)
