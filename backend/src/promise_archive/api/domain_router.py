"""Authenticated routine HTTP routes."""

from uuid import UUID

from fastapi import APIRouter, Depends, Header, Response, status

from promise_archive.api.dependencies import (
    get_data_api,
    get_request_context,
    parse_idempotency_key,
)
from promise_archive.core.request_context import RequestContext
from promise_archive.integrations.supabase_data_api import SupabaseDataApi
from promise_archive.schemas.routine import Routine, RoutineCreate, RoutineUpdate
from promise_archive.services.routine_service import RoutineService

app_router = APIRouter(prefix="/api/v1", tags=["routine"])

IDEMPOTENCY_RESPONSE_HEADER = {
    "Idempotency-Key": {
        "description": "Echoes the command key for exact replay correlation.",
        "schema": {"format": "uuid", "type": "string"},
    }
}


def _routine_service(data_api: SupabaseDataApi) -> RoutineService:
    return RoutineService(data_api)


@app_router.get("/routines", response_model=list[Routine])
async def list_routines(
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> list[Routine]:
    """Return routines for the current user."""
    return await _routine_service(data_api).list_routines(context)


@app_router.post(
    "/routines",
    response_model=Routine,
    status_code=status.HTTP_201_CREATED,
    responses={status.HTTP_201_CREATED: {"headers": IDEMPOTENCY_RESPONSE_HEADER}},
)
async def create_routine(
    payload: RoutineCreate,
    response: Response,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> Routine:
    """Create a routine from a template or personal action."""
    command_id = parse_idempotency_key(idempotency_key)
    routine = await _routine_service(data_api).create_routine(
        context, payload, command_id
    )
    response.headers["Idempotency-Key"] = str(command_id)
    return routine


@app_router.get("/routines/{routine_id}", response_model=Routine)
async def get_routine(
    routine_id: UUID,
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> Routine:
    """Return one routine."""
    return await _routine_service(data_api).get_routine(context, routine_id)


@app_router.patch(
    "/routines/{routine_id}",
    response_model=Routine,
    responses={status.HTTP_200_OK: {"headers": IDEMPOTENCY_RESPONSE_HEADER}},
)
async def update_routine(
    routine_id: UUID,
    payload: RoutineUpdate,
    response: Response,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> Routine:
    """Update routine text or frequency."""
    command_id = parse_idempotency_key(idempotency_key)
    routine = await _routine_service(data_api).update_routine(
        context, routine_id, payload, command_id
    )
    response.headers["Idempotency-Key"] = str(command_id)
    return routine


@app_router.post(
    "/routines/{routine_id}/activate",
    response_model=Routine,
    responses={status.HTTP_200_OK: {"headers": IDEMPOTENCY_RESPONSE_HEADER}},
)
async def activate_routine(
    routine_id: UUID,
    response: Response,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> Routine:
    """Activate a resting or archived routine."""
    command_id = parse_idempotency_key(idempotency_key)
    routine = await _routine_service(data_api).activate_routine(
        context, routine_id, command_id
    )
    response.headers["Idempotency-Key"] = str(command_id)
    return routine


@app_router.post(
    "/routines/{routine_id}/rest",
    response_model=Routine,
    responses={status.HTTP_200_OK: {"headers": IDEMPOTENCY_RESPONSE_HEADER}},
)
async def rest_routine(
    routine_id: UUID,
    response: Response,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> Routine:
    """Put a routine on rest."""
    command_id = parse_idempotency_key(idempotency_key)
    routine = await _routine_service(data_api).rest_routine(
        context, routine_id, command_id
    )
    response.headers["Idempotency-Key"] = str(command_id)
    return routine


@app_router.post(
    "/routines/{routine_id}/archive",
    response_model=Routine,
    responses={status.HTTP_200_OK: {"headers": IDEMPOTENCY_RESPONSE_HEADER}},
)
async def archive_routine(
    routine_id: UUID,
    response: Response,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> Routine:
    """Archive a routine."""
    command_id = parse_idempotency_key(idempotency_key)
    routine = await _routine_service(data_api).set_routine_state(
        context, routine_id, "archived", command_id
    )
    response.headers["Idempotency-Key"] = str(command_id)
    return routine


@app_router.post(
    "/routines/{routine_id}/restore",
    response_model=Routine,
    responses={status.HTTP_200_OK: {"headers": IDEMPOTENCY_RESPONSE_HEADER}},
)
async def restore_routine(
    routine_id: UUID,
    response: Response,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> Routine:
    """Restore a routine."""
    command_id = parse_idempotency_key(idempotency_key)
    routine = await _routine_service(data_api).set_routine_state(
        context, routine_id, "active", command_id
    )
    response.headers["Idempotency-Key"] = str(command_id)
    return routine
