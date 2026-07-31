"""Application service for execution operations."""

import hashlib
import json
from uuid import UUID

from promise_archive.core.errors import ApiError
from promise_archive.core.request_context import RequestContext
from promise_archive.integrations.supabase_data_api import SupabaseDataApi
from promise_archive.schemas.evidence import (
    EvidenceCreate,
    ExecutionEvidence,
    PhotoEvidenceReserve,
)
from promise_archive.schemas.execution import (
    ExecutionDetail,
    ExecutionFinish,
    ExecutionStart,
    PromiseExecution,
)
from promise_archive.services.evidence_service import EvidenceService


def _command_hash(payload: object) -> str:
    return hashlib.sha256(
        json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()


def _model_payload(response: object) -> dict[str, object]:
    if isinstance(response, list):
        return _model_payload(response[0]) if response else {}
    return response if isinstance(response, dict) else {}


def _command_payload(command_id: UUID | None, payload: object) -> dict[str, object]:
    if command_id is None:
        return {}
    return {
        "command_id": str(command_id),
        "command_hash": _command_hash(payload),
    }


class ExecutionService:
    """Call execution PostgREST RPC functions."""

    def __init__(self, data_api: SupabaseDataApi) -> None:
        self._data_api = data_api

    async def get_execution_detail(
        self, context: RequestContext, execution_id: UUID
    ) -> ExecutionDetail:
        response = await self._data_api.request(
            "POST",
            "rpc/get_execution_detail",
            context,
            json_body={"execution_id": str(execution_id)},
            rpc=True,
        )
        payload = _model_payload(response.json())
        if not payload:
            raise ApiError("not_found", "The requested execution was not found.", 404)
        return ExecutionDetail.model_validate(payload)

    async def start_execution(
        self, context: RequestContext, payload: ExecutionStart, command_id: UUID
    ) -> PromiseExecution:
        payload_json = payload.model_dump(mode="json")
        body: dict[str, object] = {
            "routine_id": str(payload.routine_id),
            "opportunity_id": str(payload.opportunity_id)
            if payload.opportunity_id
            else None,
            "start_context": payload.context,
            **_command_payload(command_id, payload_json),
        }
        response = await self._data_api.request(
            "POST", "rpc/start_execution", context, json_body=body, rpc=True
        )
        return PromiseExecution.model_validate(_model_payload(response.json()))

    async def complete_minimum(
        self,
        context: RequestContext,
        execution_id: UUID,
        command_id: UUID | None = None,
    ) -> PromiseExecution:
        payload_json = {
            "execution_id": str(execution_id),
            "transition": "minimum_complete",
        }
        body: dict[str, object] = {
            "execution_id": str(execution_id),
            **_command_payload(command_id, payload_json),
        }
        response = await self._data_api.request(
            "POST",
            "rpc/complete_execution_minimum",
            context,
            json_body=body,
            rpc=True,
        )
        return PromiseExecution.model_validate(_model_payload(response.json()))

    async def finish_execution(
        self,
        context: RequestContext,
        execution_id: UUID,
        payload: ExecutionFinish,
        command_id: UUID | None = None,
    ) -> PromiseExecution:
        payload_json = {
            "execution_id": str(execution_id),
            "outcome": payload.outcome,
        }
        body: dict[str, object] = {
            "execution_id": str(execution_id),
            "execution_outcome": payload.outcome,
            **_command_payload(command_id, payload_json),
        }
        response = await self._data_api.request(
            "POST", "rpc/finish_execution", context, json_body=body, rpc=True
        )
        return PromiseExecution.model_validate(_model_payload(response.json()))

    async def abandon_execution(
        self,
        context: RequestContext,
        execution_id: UUID,
        command_id: UUID | None = None,
    ) -> PromiseExecution:
        payload_json = {"execution_id": str(execution_id), "transition": "abandon"}
        body: dict[str, object] = {
            "execution_id": str(execution_id),
            **_command_payload(command_id, payload_json),
        }
        response = await self._data_api.request(
            "POST", "rpc/abandon_execution", context, json_body=body, rpc=True
        )
        return PromiseExecution.model_validate(_model_payload(response.json()))

    async def record_evidence(
        self, context: RequestContext, payload: EvidenceCreate, command_id: UUID
    ) -> ExecutionEvidence:
        return await EvidenceService(self._data_api).record_evidence(
            context, payload, command_id
        )

    async def reserve_photo_evidence(
        self, context: RequestContext, payload: PhotoEvidenceReserve, command_id: UUID
    ) -> ExecutionEvidence:
        return await EvidenceService(self._data_api).reserve_photo_evidence(
            context, payload, command_id
        )

    async def link_photo_evidence(
        self,
        context: RequestContext,
        evidence_id: UUID,
        command_id: UUID | None = None,
    ) -> ExecutionEvidence:
        return await EvidenceService(self._data_api).link_photo_evidence(
            context, evidence_id, command_id
        )
