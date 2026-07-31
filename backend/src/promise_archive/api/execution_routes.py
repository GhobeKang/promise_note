"""Execution and evidence HTTP routes."""

from uuid import UUID

from fastapi import APIRouter, Depends, Header, status

from promise_archive.api.dependencies import (
    get_data_api,
    get_request_context,
    parse_idempotency_key,
)
from promise_archive.core.request_context import RequestContext
from promise_archive.integrations.supabase_data_api import SupabaseDataApi
from promise_archive.schemas.evidence import (
    EvidenceCreate,
    EvidenceInput,
    ExecutionEvidence,
    PhotoEvidenceReserve,
    PhotoEvidenceReserveBody,
)
from promise_archive.schemas.execution import (
    ExecutionDetail,
    ExecutionFinish,
    ExecutionStart,
    ExecutionStartBody,
    PromiseExecution,
)
from promise_archive.services.evidence_service import EvidenceService
from promise_archive.services.execution_service import ExecutionService

execution_router = APIRouter(prefix="/api/v1", tags=["execution"])


def _execution_service(data_api: SupabaseDataApi) -> ExecutionService:
    return ExecutionService(data_api)


def _evidence_service(data_api: SupabaseDataApi) -> EvidenceService:
    return EvidenceService(data_api)


@execution_router.get("/executions/{execution_id}", response_model=ExecutionDetail)
async def get_execution_detail(
    execution_id: UUID,
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> ExecutionDetail:
    """Return an execution with its evidence."""
    return await _execution_service(data_api).get_execution_detail(
        context, execution_id
    )


@execution_router.post(
    "/routines/{routine_id}/executions",
    response_model=PromiseExecution,
    status_code=status.HTTP_201_CREATED,
)
async def start_routine_execution(
    routine_id: UUID,
    payload: ExecutionStartBody | None = None,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> PromiseExecution:
    """Start an execution for a routine."""
    body = payload or ExecutionStartBody()
    command_id = parse_idempotency_key(idempotency_key)
    return await _execution_service(data_api).start_execution(
        context,
        ExecutionStart(
            routine_id=routine_id,
            opportunity_id=body.opportunity_id,
            context=body.context,
        ),
        command_id,
    )


@execution_router.post(
    "/executions/{execution_id}/minimum-complete", response_model=PromiseExecution
)
async def complete_execution_minimum(
    execution_id: UUID,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> PromiseExecution:
    """Mark the minimum promise as completed."""
    return await _execution_service(data_api).complete_minimum(
        context, execution_id, parse_idempotency_key(idempotency_key)
    )


@execution_router.post(
    "/executions/{execution_id}/finish", response_model=PromiseExecution
)
async def finish_execution(
    execution_id: UUID,
    payload: ExecutionFinish,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> PromiseExecution:
    """Finish an execution after minimum completion."""
    return await _execution_service(data_api).finish_execution(
        context, execution_id, payload, parse_idempotency_key(idempotency_key)
    )


@execution_router.post(
    "/executions/{execution_id}/abandon", response_model=PromiseExecution
)
async def abandon_execution(
    execution_id: UUID,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> PromiseExecution:
    """Abandon an execution before minimum completion."""
    return await _execution_service(data_api).abandon_execution(
        context, execution_id, parse_idempotency_key(idempotency_key)
    )


@execution_router.post(
    "/executions/{execution_id}/evidence",
    response_model=ExecutionEvidence,
    status_code=status.HTTP_201_CREATED,
)
async def record_execution_evidence(
    execution_id: UUID,
    payload: EvidenceInput,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> ExecutionEvidence:
    """Record non-photo execution evidence."""
    return await _evidence_service(data_api).record_evidence(
        context,
        EvidenceCreate(execution_id=execution_id, **payload.model_dump()),
        parse_idempotency_key(idempotency_key),
    )


@execution_router.post(
    "/executions/{execution_id}/evidence/photo-reservation",
    response_model=ExecutionEvidence,
    status_code=status.HTTP_201_CREATED,
)
async def reserve_photo_evidence(
    execution_id: UUID,
    payload: PhotoEvidenceReserveBody | None = None,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> ExecutionEvidence:
    """Reserve a private Storage object path for photo evidence."""
    body = payload or PhotoEvidenceReserveBody()
    return await _evidence_service(data_api).reserve_photo_evidence(
        context,
        PhotoEvidenceReserve(execution_id=execution_id, note=body.note),
        parse_idempotency_key(idempotency_key),
    )


@execution_router.post(
    "/evidence/{evidence_id}/photo-link", response_model=ExecutionEvidence
)
async def link_photo_evidence(
    evidence_id: UUID,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> ExecutionEvidence:
    """Mark a reserved photo evidence row as linked."""
    return await _evidence_service(data_api).link_photo_evidence(
        context, evidence_id, parse_idempotency_key(idempotency_key)
    )
