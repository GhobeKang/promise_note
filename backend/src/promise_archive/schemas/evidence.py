"""Execution evidence API contracts."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from promise_archive.schemas.action import ActionModality

EvidenceStatus = Literal["captured", "pending_upload", "linked"]


class EvidenceInput(BaseModel):
    model_config = ConfigDict(frozen=True)

    modality: ActionModality
    note: str | None = Field(default=None, min_length=1, max_length=500)
    timer_seconds: int | None = Field(default=None, ge=1, le=86400)
    number_value: float | None = Field(default=None, ge=0)
    unit: str | None = Field(default=None, min_length=1, max_length=40)
    confirmed: bool | None = None

    @field_validator("note", "unit", mode="before")
    @classmethod
    def trim_text(cls, value: str | None) -> str | None:
        return value.strip() if isinstance(value, str) else value


class EvidenceCreate(EvidenceInput):
    model_config = ConfigDict(frozen=True)

    execution_id: UUID


class PhotoEvidenceReserveBody(BaseModel):
    model_config = ConfigDict(frozen=True)

    note: str | None = Field(default=None, min_length=1, max_length=500)

    @field_validator("note", mode="before")
    @classmethod
    def trim_text(cls, value: str | None) -> str | None:
        return value.strip() if isinstance(value, str) else value


class PhotoEvidenceReserve(PhotoEvidenceReserveBody):
    model_config = ConfigDict(frozen=True)

    execution_id: UUID


class ExecutionEvidence(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: UUID
    execution_id: UUID
    modality: ActionModality
    note: str | None = None
    status: EvidenceStatus
    object_path: str | None = None
    timer_seconds: int | None = None
    number_value: float | None = None
    unit: str | None = None
    confirmed: bool | None = None
    captured_at: datetime | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
