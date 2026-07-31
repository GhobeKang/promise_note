"""Action catalog and personal-action contracts."""

from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

ActionModality = Literal["photo", "timer", "number", "one_line", "simple_confirm"]


class CatalogAction(BaseModel):
    model_config = ConfigDict(frozen=True)

    source: Literal["template", "personal"]
    action_id: str
    category_id: int | None = None
    category_slug: str
    action_slug: str
    action_name: str
    minimum_text: str
    normal_text: str
    modality: ActionModality
    frequency_per_week: int = Field(ge=1, le=14)


class PersonalActionCreate(BaseModel):
    model_config = ConfigDict(frozen=True)

    category_id: UUID
    name: str = Field(min_length=1, max_length=160)
    minimum_text: str = Field(min_length=1, max_length=500)
    normal_text: str = Field(min_length=1, max_length=500)
    modality: ActionModality
    frequency_per_week: int = Field(default=3, ge=1, le=14)
    unit: str | None = Field(default=None, max_length=40)
    minimum_amount: float | None = Field(default=None, ge=0)
    normal_amount: float | None = Field(default=None, ge=0)
    target_seconds: int | None = Field(default=None, ge=1, le=86400)

    @field_validator("name", "minimum_text", "normal_text", "unit", mode="before")
    @classmethod
    def trim_text(cls, value: str | None) -> str | None:
        return value.strip() if isinstance(value, str) else value


class PersonalAction(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: UUID
    goal_category_id: UUID
    name: str
    minimum_text: str
    normal_text: str
    modality: ActionModality
    frequency_per_week: int
    unit: str | None = None
    minimum_amount: float | None = None
    normal_amount: float | None = None
    target_seconds: int | None = None
