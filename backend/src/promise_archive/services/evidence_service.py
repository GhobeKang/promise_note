"""Application service for execution evidence operations."""

import hashlib
import json
from uuid import UUID

from promise_archive.core.request_context import RequestContext
from promise_archive.integrations.supabase_data_api import SupabaseDataApi
from promise_archive.schemas.evidence import (
    EvidenceCreate,
    ExecutionEvidence,
    PhotoEvidenceReserve,
)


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


class EvidenceService:
    """Call evidence PostgREST RPC functions."""

    def __init__(self, data_api: SupabaseDataApi) -> None:
        self._data_api = data_api

    async def record_evidence(
        self,
        context: RequestContext,
        payload: EvidenceCreate,
        command_id: UUID,
    ) -> ExecutionEvidence:
        payload_json = payload.model_dump(mode="json")
        body: dict[str, object] = {
            "execution_id": str(payload.execution_id),
            "evidence_modality": payload.modality,
            "evidence_note": payload.note,
            "timer_seconds": payload.timer_seconds,
            "number_value": payload.number_value,
            "evidence_unit": payload.unit,
            "confirmed": payload.confirmed,
            **_command_payload(command_id, payload_json),
        }
        response = await self._data_api.request(
            "POST", "rpc/record_execution_evidence", context, json_body=body, rpc=True
        )
        return ExecutionEvidence.model_validate(_model_payload(response.json()))

    async def reserve_photo_evidence(
        self,
        context: RequestContext,
        payload: PhotoEvidenceReserve,
        command_id: UUID,
    ) -> ExecutionEvidence:
        payload_json = payload.model_dump(mode="json")
        body: dict[str, object] = {
            "execution_id": str(payload.execution_id),
            "evidence_note": payload.note,
            **_command_payload(command_id, payload_json),
        }
        response = await self._data_api.request(
            "POST", "rpc/reserve_photo_evidence", context, json_body=body, rpc=True
        )
        return ExecutionEvidence.model_validate(_model_payload(response.json()))

    async def link_photo_evidence(
        self,
        context: RequestContext,
        evidence_id: UUID,
        command_id: UUID | None = None,
    ) -> ExecutionEvidence:
        payload_json = {"evidence_id": str(evidence_id), "transition": "photo_link"}
        body: dict[str, object] = {
            "evidence_id": str(evidence_id),
            **_command_payload(command_id, payload_json),
        }
        response = await self._data_api.request(
            "POST", "rpc/link_photo_evidence", context, json_body=body, rpc=True
        )
        return ExecutionEvidence.model_validate(_model_payload(response.json()))
