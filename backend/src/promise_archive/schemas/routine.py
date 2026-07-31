"""Routine API contracts."""

from datetime import datetime, time
from typing import Annotated, Literal, assert_never
from uuid import UUID

from pydantic import (
    AliasChoices,
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)
from pydantic_core import PydanticCustomError

from promise_archive.schemas.action import ActionModality

OpportunityType = Literal["time_window", "after_action", "context", "free"]
RoutineActionSource = Literal["template", "personal"]
OpportunityRole = Literal["primary", "alternative"]
RoutineState = Literal["active", "resting", "archived"]


def _opportunity_error(role: str, requirement: str) -> PydanticCustomError:
    return PydanticCustomError(
        "invalid_opportunity",
        f"{role} opportunity {requirement}",
    )


class TimeWindowOpportunityCreate(BaseModel):
    """A scheduled opportunity with a local weekday and time window."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    role: OpportunityRole
    type: Literal["time_window"]
    weekday: int = Field(ge=0, le=6)
    local_time: time
    window_minutes: int = Field(ge=1)


class AfterActionOpportunityCreate(BaseModel):
    """An opportunity prompted after a named action."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    role: OpportunityRole
    type: Literal["after_action"]
    label: str = Field(min_length=1, max_length=120)
    after_action: str = Field(min_length=1, max_length=120)


class ContextOpportunityCreate(BaseModel):
    """An opportunity prompted by a named context."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    role: OpportunityRole
    type: Literal["context"]
    label: str = Field(min_length=1, max_length=120)
    context: str = Field(min_length=1, max_length=120)


class FreeOpportunityCreate(BaseModel):
    """An intentionally unscheduled opportunity."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    role: OpportunityRole
    type: Literal["free"]


RoutineCreateOpportunity = Annotated[
    TimeWindowOpportunityCreate
    | AfterActionOpportunityCreate
    | ContextOpportunityCreate
    | FreeOpportunityCreate,
    Field(discriminator="type"),
]


class RoutineCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    goal_category_id: UUID
    personal_action_id: UUID | None = None
    action_template_id: int | None = Field(default=None, ge=1)
    direction: str | None = Field(default=None, min_length=1, max_length=160)
    minimum_text: str | None = Field(default=None, min_length=1, max_length=160)
    normal_text: str | None = Field(default=None, min_length=1, max_length=160)
    frequency_per_week: int | None = Field(default=None, ge=1, le=7)
    modality: ActionModality | None = Field(
        default=None,
        validation_alias=AliasChoices("modality", "record_method"),
    )
    primary_opportunity_type: OpportunityType = "free"
    primary_opportunity_label: str | None = Field(default=None, max_length=120)
    primary_weekday: int | None = Field(default=None, ge=0, le=6)
    primary_local_time: time | None = None
    primary_window_minutes: int | None = Field(default=None, ge=1)
    primary_after_action: str | None = Field(default=None, max_length=120)
    primary_context: str | None = Field(default=None, max_length=120)
    alternative_opportunity_type: OpportunityType | None = None
    alternative_opportunity_label: str | None = Field(default=None, max_length=120)
    alternative_weekday: int | None = Field(default=None, ge=0, le=6)
    alternative_local_time: time | None = None
    alternative_window_minutes: int | None = Field(default=None, ge=1)
    alternative_after_action: str | None = Field(default=None, max_length=120)
    alternative_context: str | None = Field(default=None, max_length=120)
    opportunities: tuple[RoutineCreateOpportunity, ...] | None = None

    @field_validator(
        "direction",
        "minimum_text",
        "normal_text",
        "primary_opportunity_label",
        "primary_after_action",
        "primary_context",
        "alternative_opportunity_label",
        "alternative_after_action",
        "alternative_context",
        mode="before",
    )
    @classmethod
    def trim_text(cls, value: str | None) -> str | None:
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="after")
    def validate_source(self) -> "RoutineCreate":
        if (self.personal_action_id is None) == (self.action_template_id is None):
            raise PydanticCustomError(
                "routine_action_source",
                "exactly one action source is required",
            )
        if self.opportunities is not None:
            self._validate_typed_opportunities()
            return self
        if self.alternative_opportunity_type is None and any(
            value is not None
            for value in (
                self.alternative_opportunity_label,
                self.alternative_weekday,
                self.alternative_local_time,
                self.alternative_window_minutes,
                self.alternative_after_action,
                self.alternative_context,
            )
        ):
            raise PydanticCustomError(
                "alternative_opportunity_type",
                "alternative opportunity type is required",
            )
        self._validate_primary_opportunity()
        self._validate_alternative_opportunity()
        return self

    def _validate_typed_opportunities(self) -> None:
        """Require exactly one primary opportunity and at most one alternative."""
        opportunity_roles = tuple(
            opportunity.role for opportunity in self.opportunities or ()
        )
        if opportunity_roles.count("primary") != 1:
            raise PydanticCustomError(
                "primary_opportunity_required",
                "exactly one primary opportunity is required",
            )
        if opportunity_roles.count("alternative") > 1:
            raise PydanticCustomError(
                "alternative_opportunity_count",
                "at most one alternative opportunity is allowed",
            )

    def _validate_primary_opportunity(self) -> None:
        """Reject primary opportunity fields that contradict their declared type."""
        match self.primary_opportunity_type:
            case "time_window":
                self._validate_primary_time_window()
            case "after_action":
                self._validate_primary_after_action()
            case "context":
                self._validate_primary_context()
            case "free":
                self._validate_primary_free()
            case unreachable:
                assert_never(unreachable)

    def _validate_primary_time_window(self) -> None:
        if (
            self.primary_weekday is None
            or self.primary_local_time is None
            or self.primary_window_minutes is None
        ):
            raise _opportunity_error("primary", "requires weekday and time")
        if self.primary_after_action is not None or self.primary_context is not None:
            raise _opportunity_error("primary", "cannot include context")

    def _validate_primary_after_action(self) -> None:
        if self.primary_opportunity_label is None or self.primary_after_action is None:
            raise _opportunity_error("primary", "requires label and after action")
        if (
            self.primary_weekday is not None
            or self.primary_local_time is not None
            or self.primary_window_minutes is not None
            or self.primary_context is not None
        ):
            raise _opportunity_error("primary", "cannot include a schedule")

    def _validate_primary_context(self) -> None:
        if self.primary_opportunity_label is None or self.primary_context is None:
            raise _opportunity_error("primary", "requires label and context")
        if (
            self.primary_weekday is not None
            or self.primary_local_time is not None
            or self.primary_window_minutes is not None
            or self.primary_after_action is not None
        ):
            raise _opportunity_error("primary", "cannot include a schedule")

    def _validate_primary_free(self) -> None:
        if (
            self.primary_weekday is not None
            or self.primary_local_time is not None
            or self.primary_window_minutes is not None
            or self.primary_after_action is not None
            or self.primary_context is not None
        ):
            raise _opportunity_error("primary", "cannot include schedule details")

    def _validate_alternative_opportunity(self) -> None:
        """Reject alternative opportunity fields that contradict their declared type."""
        match self.alternative_opportunity_type:
            case None:
                return
            case "time_window":
                self._validate_alternative_time_window()
            case "after_action":
                self._validate_alternative_after_action()
            case "context":
                self._validate_alternative_context()
            case "free":
                self._validate_alternative_free()
            case unreachable:
                assert_never(unreachable)

    def _validate_alternative_time_window(self) -> None:
        if (
            self.alternative_weekday is None
            or self.alternative_local_time is None
            or self.alternative_window_minutes is None
        ):
            raise _opportunity_error("alternative", "requires weekday and time")
        if (
            self.alternative_after_action is not None
            or self.alternative_context is not None
        ):
            raise _opportunity_error("alternative", "cannot include context")

    def _validate_alternative_after_action(self) -> None:
        if (
            self.alternative_opportunity_label is None
            or self.alternative_after_action is None
        ):
            raise _opportunity_error("alternative", "requires label and after action")
        if (
            self.alternative_weekday is not None
            or self.alternative_local_time is not None
            or self.alternative_window_minutes is not None
            or self.alternative_context is not None
        ):
            raise _opportunity_error("alternative", "cannot include a schedule")

    def _validate_alternative_context(self) -> None:
        if (
            self.alternative_opportunity_label is None
            or self.alternative_context is None
        ):
            raise _opportunity_error("alternative", "requires label and context")
        if (
            self.alternative_weekday is not None
            or self.alternative_local_time is not None
            or self.alternative_window_minutes is not None
            or self.alternative_after_action is not None
        ):
            raise _opportunity_error("alternative", "cannot include a schedule")

    def _validate_alternative_free(self) -> None:
        if (
            self.alternative_weekday is not None
            or self.alternative_local_time is not None
            or self.alternative_window_minutes is not None
            or self.alternative_after_action is not None
            or self.alternative_context is not None
        ):
            raise _opportunity_error("alternative", "cannot include schedule details")


class RoutineUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    direction: str | None = Field(default=None, min_length=1, max_length=160)
    minimum_text: str | None = Field(default=None, min_length=1, max_length=160)
    normal_text: str | None = Field(default=None, min_length=1, max_length=160)
    frequency_per_week: int | None = Field(default=None, ge=1, le=7)

    @field_validator("direction", "minimum_text", "normal_text", mode="before")
    @classmethod
    def trim_text(cls, value: str | None) -> str | None:
        return value.strip() if isinstance(value, str) else value


class RoutineOpportunity(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: UUID
    role: OpportunityRole
    type: OpportunityType
    label: str | None = None
    weekday: int | None = Field(default=None, ge=0, le=6)
    local_time: time | None = None
    window_minutes: int | None = Field(default=None, ge=1)
    after_action: str | None = None
    context: str | None = None


class Routine(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: UUID
    goal_category_id: UUID
    personal_action_id: UUID | None = None
    action_template_id: int | None = None
    action_source: RoutineActionSource | None = None
    action_name: str | None = None
    direction: str
    minimum_text: str
    normal_text: str
    modality: ActionModality
    unit: str | None = None
    minimum_amount: float | None = None
    normal_amount: float | None = None
    target_seconds: int | None = None
    timezone: str
    frequency_per_week: int
    trial_started_at: datetime
    trial_ends_at: datetime
    state: RoutineState
    opportunities: tuple[RoutineOpportunity, ...] = ()
    created_at: datetime | None = None
    updated_at: datetime | None = None
