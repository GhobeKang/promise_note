"""Application service for routine operations."""

import hashlib
import json
from uuid import UUID

from promise_archive.core.errors import ApiError
from promise_archive.core.request_context import RequestContext
from promise_archive.integrations.supabase_data_api import SupabaseDataApi
from promise_archive.schemas.routine import (
    AfterActionOpportunityCreate,
    ContextOpportunityCreate,
    FreeOpportunityCreate,
    Routine,
    RoutineCreate,
    RoutineState,
    RoutineUpdate,
    TimeWindowOpportunityCreate,
)


def _command_hash(payload: object) -> str:
    return hashlib.sha256(
        json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()


def _model_payload(response: object) -> dict[str, object]:
    if isinstance(response, list):
        return _model_payload(response[0]) if response else {}
    return response if isinstance(response, dict) else {}


class RoutineService:
    """Call routine PostgREST RPC functions."""

    def __init__(self, data_api: SupabaseDataApi) -> None:
        self._data_api = data_api

    async def list_routines(self, context: RequestContext) -> list[Routine]:
        response = await self._data_api.request(
            "GET",
            "routines",
            context,
            query={"select": "*", "order": "created_at.desc"},
        )
        payload = response.json()
        return [
            Routine.model_validate(item) for item in payload if isinstance(item, dict)
        ]

    async def get_routine(self, context: RequestContext, routine_id: UUID) -> Routine:
        response = await self._data_api.request(
            "GET",
            "routine_details",
            context,
            query={"select": "*", "id": f"eq.{routine_id}", "limit": "1"},
        )
        payload = _model_payload(response.json())
        if not payload:
            raise ApiError("not_found", "The requested routine was not found.", 404)
        return Routine.model_validate(payload)

    async def create_routine(
        self, context: RequestContext, payload: RoutineCreate, command_id: UUID
    ) -> Routine:
        body: dict[str, object] = {
            "goal_category_id": str(payload.goal_category_id),
            "personal_action_id": str(payload.personal_action_id)
            if payload.personal_action_id
            else None,
            "action_template_id": payload.action_template_id,
            "routine_direction": payload.direction,
            "minimum_text": payload.minimum_text,
            "normal_text": payload.normal_text,
            "frequency_per_week": payload.frequency_per_week,
            "modality": payload.modality,
            "primary_opportunity_type": payload.primary_opportunity_type,
            "primary_opportunity_label": payload.primary_opportunity_label,
            "primary_weekday": payload.primary_weekday,
            "primary_local_time": payload.primary_local_time.isoformat()
            if payload.primary_local_time
            else None,
            "primary_window_minutes": payload.primary_window_minutes,
            "primary_after_action": payload.primary_after_action,
            "primary_context": payload.primary_context,
            "alternative_opportunity_type": payload.alternative_opportunity_type,
            "alternative_opportunity_label": payload.alternative_opportunity_label,
            "alternative_weekday": payload.alternative_weekday,
            "alternative_local_time": payload.alternative_local_time.isoformat()
            if payload.alternative_local_time
            else None,
            "alternative_window_minutes": payload.alternative_window_minutes,
            "alternative_after_action": payload.alternative_after_action,
            "alternative_context": payload.alternative_context,
            "command_id": str(command_id),
            "command_hash": _command_hash(payload.model_dump(mode="json")),
        }
        if payload.opportunities is not None:
            for opportunity in payload.opportunities:
                match opportunity:
                    case TimeWindowOpportunityCreate(
                        role=role,
                        type=opportunity_type,
                        weekday=weekday,
                        local_time=local_time,
                        window_minutes=window_minutes,
                    ):
                        opportunity_fields: dict[str, object] = {
                            "label": None,
                            "weekday": weekday,
                            "local_time": local_time.isoformat(),
                            "window_minutes": window_minutes,
                            "after_action": None,
                            "context": None,
                        }
                    case AfterActionOpportunityCreate(
                        role=role,
                        type=opportunity_type,
                        label=label,
                        after_action=after_action,
                    ):
                        opportunity_fields = {
                            "label": label,
                            "weekday": None,
                            "local_time": None,
                            "window_minutes": None,
                            "after_action": after_action,
                            "context": None,
                        }
                    case ContextOpportunityCreate(
                        role=role,
                        type=opportunity_type,
                        label=label,
                        context=context_value,
                    ):
                        opportunity_fields = {
                            "label": label,
                            "weekday": None,
                            "local_time": None,
                            "window_minutes": None,
                            "after_action": None,
                            "context": context_value,
                        }
                    case FreeOpportunityCreate(role=role, type=opportunity_type):
                        opportunity_fields = {
                            "label": None,
                            "weekday": None,
                            "local_time": None,
                            "window_minutes": None,
                            "after_action": None,
                            "context": None,
                        }
                match role:
                    case "primary":
                        body["primary_opportunity_type"] = opportunity_type
                        body["primary_opportunity_label"] = opportunity_fields["label"]
                        body["primary_weekday"] = opportunity_fields["weekday"]
                        body["primary_local_time"] = opportunity_fields["local_time"]
                        body["primary_window_minutes"] = opportunity_fields[
                            "window_minutes"
                        ]
                        body["primary_after_action"] = opportunity_fields[
                            "after_action"
                        ]
                        body["primary_context"] = opportunity_fields["context"]
                    case "alternative":
                        body["alternative_opportunity_type"] = opportunity_type
                        body["alternative_opportunity_label"] = opportunity_fields[
                            "label"
                        ]
                        body["alternative_weekday"] = opportunity_fields["weekday"]
                        body["alternative_local_time"] = opportunity_fields[
                            "local_time"
                        ]
                        body["alternative_window_minutes"] = opportunity_fields[
                            "window_minutes"
                        ]
                        body["alternative_after_action"] = opportunity_fields[
                            "after_action"
                        ]
                        body["alternative_context"] = opportunity_fields["context"]
        response = await self._data_api.request(
            "POST", "rpc/create_routine", context, json_body=body, rpc=True
        )
        return Routine.model_validate(_model_payload(response.json()))

    async def update_routine(
        self,
        context: RequestContext,
        routine_id: UUID,
        payload: RoutineUpdate,
        command_id: UUID,
    ) -> Routine:
        body: dict[str, object] = {
            "routine_id": str(routine_id),
            "routine_direction": payload.direction,
            "minimum_text": payload.minimum_text,
            "normal_text": payload.normal_text,
            "frequency_per_week": payload.frequency_per_week,
            "command_id": str(command_id),
            "command_hash": _command_hash(payload.model_dump(mode="json")),
        }
        response = await self._data_api.request(
            "POST", "rpc/update_routine", context, json_body=body, rpc=True
        )
        return Routine.model_validate(_model_payload(response.json()))

    async def set_routine_state(
        self, context: RequestContext, routine_id: UUID, state: str, command_id: UUID
    ) -> Routine:
        command_hash = _command_hash({"routine_id": str(routine_id), "state": state})
        if state == "archived":
            body: dict[str, object] = {
                "p_routine_id": str(routine_id),
                "p_command_id": str(command_id),
                "p_command_hash": command_hash,
            }
            response = await self._data_api.request(
                "POST", "rpc/archive_routine", context, json_body=body, rpc=True
            )
            return Routine.model_validate(_model_payload(response.json()))
        if state == "active":
            body = {
                "p_routine_id": str(routine_id),
                "p_command_id": str(command_id),
                "p_command_hash": command_hash,
            }
            response = await self._data_api.request(
                "POST", "rpc/restore_routine", context, json_body=body, rpc=True
            )
            return Routine.model_validate(_model_payload(response.json()))
        body = {
            "routine_id": str(routine_id),
            "requested_state": state,
            "command_id": str(command_id),
            "command_hash": command_hash,
        }
        response = await self._data_api.request(
            "POST", "rpc/set_routine_state", context, json_body=body, rpc=True
        )
        return Routine.model_validate(_model_payload(response.json()))

    async def activate_routine(
        self, context: RequestContext, routine_id: UUID, command_id: UUID
    ) -> Routine:
        return await self._set_routine_state_direct(
            context, routine_id, "active", command_id
        )

    async def rest_routine(
        self, context: RequestContext, routine_id: UUID, command_id: UUID
    ) -> Routine:
        return await self._set_routine_state_direct(
            context, routine_id, "resting", command_id
        )

    async def _set_routine_state_direct(
        self,
        context: RequestContext,
        routine_id: UUID,
        state: RoutineState,
        command_id: UUID,
    ) -> Routine:
        command_hash = _command_hash({"routine_id": str(routine_id), "state": state})
        body: dict[str, object] = {
            "routine_id": str(routine_id),
            "requested_state": state,
            "command_id": str(command_id),
            "command_hash": command_hash,
        }
        response = await self._data_api.request(
            "POST", "rpc/set_routine_state", context, json_body=body, rpc=True
        )
        return Routine.model_validate(_model_payload(response.json()))
