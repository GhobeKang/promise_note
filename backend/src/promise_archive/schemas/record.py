"""Execution record API contracts."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from promise_archive.schemas.action import ActionModality
from promise_archive.schemas.evidence import EvidenceStatus
from promise_archive.schemas.execution import ExecutionOutcome


class ExecutionRecord(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: UUID
    routine_id: UUID
    routine_direction: str
    started_at: datetime
    ended_at: datetime | None = None
    minimum_completed_at: datetime | None = None
    outcome: ExecutionOutcome | None = None
    context: str | None = None
    evidence_id: UUID | None = None
    evidence_modality: ActionModality | None = None
    evidence_note: str | None = None
    evidence_status: EvidenceStatus | None = None
    object_path: str | None = None


class RecordPage(BaseModel):
    model_config = ConfigDict(frozen=True)

    items: list[ExecutionRecord]
    next_cursor: str | None = None
