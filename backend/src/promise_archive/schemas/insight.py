"""Insight API contracts and legacy imports."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from promise_archive.schemas.home import HomeSnapshot
from promise_archive.schemas.record import ExecutionRecord
from promise_archive.schemas.review import (
    ReviewApply,
    ReviewDecision,
    ReviewDetail,
    RoutineReview,
)


class RoutineInsightSummary(BaseModel):
    model_config = ConfigDict(frozen=True)

    routine_id: UUID
    routine_direction: str
    kept_count: int
    last_kept_at: datetime | None = None


class InsightsSnapshot(BaseModel):
    model_config = ConfigDict(frozen=True)

    total_kept_promises: int
    kept_last_7_days: int
    continued_count: int
    spontaneous_count: int
    moved_count: int
    returned_count: int
    routine_summaries: list[RoutineInsightSummary]


__all__ = [
    "ExecutionRecord",
    "HomeSnapshot",
    "InsightsSnapshot",
    "ReviewApply",
    "ReviewDecision",
    "ReviewDetail",
    "RoutineInsightSummary",
    "RoutineReview",
]
