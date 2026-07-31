"""Application service for catalog and goal-category operations."""

import hashlib
import json
from uuid import UUID

from promise_archive.core.request_context import RequestContext
from promise_archive.integrations.supabase_data_api import SupabaseDataApi
from promise_archive.schemas.action import (
    CatalogAction,
    PersonalAction,
    PersonalActionCreate,
)
from promise_archive.schemas.category import (
    CategoryTemplate,
    GoalCategory,
    GoalCategoryCreate,
)


def _command_hash(payload: object) -> str:
    return hashlib.sha256(
        json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()


def _model_payload(response: object) -> dict[str, object]:
    if isinstance(response, list):
        return _model_payload(response[0]) if response else {}
    return response if isinstance(response, dict) else {}


class CatalogService:
    """Call only allowlisted PostgREST views and RPC functions."""

    def __init__(self, data_api: SupabaseDataApi) -> None:
        self._data_api = data_api

    async def list_templates(self, context: RequestContext) -> list[CategoryTemplate]:
        response = await self._data_api.request(
            "GET",
            "category_templates",
            context,
            query={"select": "*", "order": "sort_order"},
        )
        payload = response.json()
        return [
            CategoryTemplate.model_validate(item)
            for item in payload
            if isinstance(item, dict)
        ]

    async def list_categories(self, context: RequestContext) -> list[GoalCategory]:
        response = await self._data_api.request(
            "GET",
            "goal_categories",
            context,
            query={"select": "*", "order": "created_at"},
        )
        payload = response.json()
        return [
            GoalCategory.model_validate(item)
            for item in payload
            if isinstance(item, dict)
        ]

    async def create_category(
        self, context: RequestContext, payload: GoalCategoryCreate, command_id: UUID
    ) -> GoalCategory:
        body: dict[str, object] = {
            "category_template_id": payload.category_template_id,
            "custom_name": payload.custom_name,
            "custom_reason": payload.custom_reason,
            "command_id": str(command_id),
            "command_hash": _command_hash(payload.model_dump()),
        }
        response = await self._data_api.request(
            "POST", "rpc/create_goal_category", context, json_body=body, rpc=True
        )
        return GoalCategory.model_validate(_model_payload(response.json()))

    async def set_category_state(
        self, context: RequestContext, category_id: UUID, state: str, command_id: UUID
    ) -> GoalCategory:
        body: dict[str, object] = {
            "category_id": str(category_id),
            "requested_state": state,
            "command_id": str(command_id),
            "command_hash": _command_hash(
                {"category_id": str(category_id), "state": state}
            ),
        }
        response = await self._data_api.request(
            "POST", "rpc/set_goal_category_state", context, json_body=body, rpc=True
        )
        return GoalCategory.model_validate(_model_payload(response.json()))

    async def search_actions(
        self, context: RequestContext, query: str, category_filter: str | None
    ) -> list[CatalogAction]:
        response = await self._data_api.request(
            "POST",
            "rpc/search_catalog_actions",
            context,
            json_body={"p_search_query": query, "p_category_slug": category_filter},
            rpc=True,
        )
        payload = response.json()
        return [
            CatalogAction.model_validate(item)
            for item in payload
            if isinstance(item, dict)
        ]

    async def create_action(
        self, context: RequestContext, payload: PersonalActionCreate, command_id: UUID
    ) -> PersonalAction:
        body: dict[str, object] = {
            "category_id": str(payload.category_id),
            "action_name": payload.name,
            "minimum_text": payload.minimum_text,
            "normal_text": payload.normal_text,
            "action_modality": payload.modality,
            "action_frequency_per_week": payload.frequency_per_week,
            "action_unit": payload.unit,
            "action_minimum_amount": payload.minimum_amount,
            "action_normal_amount": payload.normal_amount,
            "action_target_seconds": payload.target_seconds,
            "command_id": str(command_id),
            "command_hash": _command_hash(payload.model_dump(mode="json")),
        }
        response = await self._data_api.request(
            "POST", "rpc/create_personal_action", context, json_body=body, rpc=True
        )
        return PersonalAction.model_validate(_model_payload(response.json()))
