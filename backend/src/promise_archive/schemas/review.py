"""Routine review API contracts."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from promise_archive.schemas.routine import Routine

ReviewDecision = Literal[
    "keep",
    "reduce_minimum",
    "change_normal",
    "change_frequency",
    "archive",
]
SnapshotValue = str | int | float | bool | None


class ReviewDetail(BaseModel):
    model_config = ConfigDict(frozen=True)

    routine: Routine
    due: bool
    kept_count: int
    continued_count: int
    abandoned_count: int


class ReviewApply(BaseModel):
    model_config = ConfigDict(frozen=True)

    decision: ReviewDecision
    new_minimum_text: str | None = Field(default=None, min_length=1, max_length=160)
    new_normal_text: str | None = Field(default=None, min_length=1, max_length=160)
    new_frequency_per_week: int | None = Field(default=None, ge=1, le=7)

    @field_validator("new_minimum_text", "new_normal_text", mode="before")
    @classmethod
    def trim_text(cls, value: str | None) -> str | None:
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="after")
    def validate_decision_payload(self) -> "ReviewApply":
        match self.decision:
            case "reduce_minimum":
                if self.new_minimum_text is None:
                    raise ValueError("new_minimum_text is required")
            case "change_normal":
                if self.new_normal_text is None:
                    raise ValueError("new_normal_text is required")
            case "change_frequency":
                if self.new_frequency_per_week is None:
                    raise ValueError("new_frequency_per_week is required")
            case "keep" | "archive":
                return self
        return self


class RoutineReview(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: UUID
    routine_id: UUID
    decision: ReviewDecision
    before_snapshot: dict[str, SnapshotValue]
    after_snapshot: dict[str, SnapshotValue]
    created_at: datetime | None = None
    updated_at: datetime | None = None
