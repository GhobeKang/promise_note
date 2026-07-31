"""Home API contracts."""

from pydantic import BaseModel, ConfigDict

from promise_archive.schemas.execution import PromiseExecution
from promise_archive.schemas.routine import Routine


class HomeSnapshot(BaseModel):
    model_config = ConfigDict(frozen=True)

    active_execution: PromiseExecution | None = None
    due_reviews: list[Routine]
    routines: list[Routine]
    recent_records: list[PromiseExecution]
    total_kept_promises: int
