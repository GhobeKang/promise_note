"""Routine opportunity input-shape validation tests."""

from uuid import UUID

import pytest
from pydantic import ValidationError

from promise_archive.schemas.routine import RoutineCreate

GOAL_CATEGORY_ID = UUID("064bf088-7f88-4e75-a76a-76363a6b7f9b")
PERSONAL_ACTION_ID = UUID("44d18a2c-6592-4a80-961b-27f5f84e34f6")


def test_routine_create_rejects_alternative_after_action_without_label() -> None:
    # Given: an alternative after-action opportunity without a user-facing label
    create_arguments = {
        "goal_category_id": GOAL_CATEGORY_ID,
        "personal_action_id": PERSONAL_ACTION_ID,
        "alternative_opportunity_type": "after_action",
        "alternative_after_action": "After breakfast",
    }

    # When: the request schema parses the opportunity payload
    # Then: it rejects the incomplete alternative opportunity shape
    with pytest.raises(ValidationError, match="alternative opportunity requires label"):
        RoutineCreate.model_validate(create_arguments)


def test_routine_create_rejects_alternative_context_with_schedule() -> None:
    # Given: a contextual alternative that incorrectly includes a weekday schedule
    create_arguments = {
        "goal_category_id": GOAL_CATEGORY_ID,
        "personal_action_id": PERSONAL_ACTION_ID,
        "alternative_opportunity_type": "context",
        "alternative_opportunity_label": "At work",
        "alternative_context": "When sitting at a desk",
        "alternative_weekday": 1,
    }

    # When: the request schema parses the opportunity payload
    # Then: it rejects mutually exclusive contextual and schedule fields
    with pytest.raises(
        ValidationError, match="alternative opportunity cannot include a schedule"
    ):
        RoutineCreate.model_validate(create_arguments)


def test_routine_create_rejects_alternative_free_with_context() -> None:
    # Given: a free-form alternative that incorrectly includes a context trigger
    create_arguments = {
        "goal_category_id": GOAL_CATEGORY_ID,
        "personal_action_id": PERSONAL_ACTION_ID,
        "alternative_opportunity_type": "free",
        "alternative_context": "At home",
    }

    # When: the request schema parses the opportunity payload
    # Then: it rejects trigger details for a free-form opportunity
    with pytest.raises(
        ValidationError, match="alternative opportunity cannot include schedule"
    ):
        RoutineCreate.model_validate(create_arguments)
