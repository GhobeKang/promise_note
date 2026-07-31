"""Catalog and goal-category API contracts."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

CategoryState = Literal["active", "resting", "archived"]


class CategoryTemplate(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: int
    name: str
    reason: str
    state: CategoryState
    sort_order: int
    created_at: datetime | None = None
    updated_at: datetime | None = None


class GoalCategory(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: UUID
    category_template_id: int | None = None
    custom_name: str | None = None
    custom_reason: str | None = None
    state: CategoryState = "active"
    created_at: datetime | None = None
    updated_at: datetime | None = None


class GoalCategoryCreate(BaseModel):
    model_config = ConfigDict(frozen=True)

    category_template_id: int | None = Field(default=None, ge=1)
    custom_name: str | None = Field(default=None, min_length=1, max_length=120)
    custom_reason: str | None = Field(default=None, min_length=1, max_length=500)

    @model_validator(mode="after")
    def validate_source(self) -> "GoalCategoryCreate":
        has_template = self.category_template_id is not None
        has_custom = self.custom_name is not None
        if has_template == has_custom:
            raise ValueError("exactly one category source is required")
        if has_custom != (self.custom_reason is not None):
            raise ValueError("custom_name and custom_reason must be supplied together")
        return self.model_copy(
            update={
                "custom_name": self.custom_name.strip() if self.custom_name else None,
                "custom_reason": self.custom_reason.strip()
                if self.custom_reason
                else None,
            }
        )


class GoalCategoryStateUpdate(BaseModel):
    model_config = ConfigDict(frozen=True)

    state: CategoryState
