"""Authenticated Home, records, insights, and routine-review routes."""

from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query

from promise_archive.api.dependencies import (
    get_data_api,
    get_request_context,
    parse_idempotency_key,
)
from promise_archive.core.request_context import RequestContext
from promise_archive.integrations.supabase_data_api import SupabaseDataApi
from promise_archive.schemas.home import HomeSnapshot
from promise_archive.schemas.insight import InsightsSnapshot
from promise_archive.schemas.record import ExecutionRecord, RecordPage
from promise_archive.schemas.review import ReviewApply, ReviewDetail, RoutineReview
from promise_archive.services.home_service import HomeService
from promise_archive.services.record_service import RecordService
from promise_archive.services.review_service import ReviewService

insight_router = APIRouter(prefix="/api/v1", tags=["insights"])


def _home_service(data_api: SupabaseDataApi) -> HomeService:
    return HomeService(data_api)


def _record_service(data_api: SupabaseDataApi) -> RecordService:
    return RecordService(data_api)


def _review_service(data_api: SupabaseDataApi) -> ReviewService:
    return ReviewService(data_api)


@insight_router.get("/home", response_model=HomeSnapshot)
async def get_home_snapshot(
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> HomeSnapshot:
    return await _home_service(data_api).get_home_snapshot(context)


@insight_router.get("/records", response_model=RecordPage)
async def list_records(
    limit: int = Query(default=20, ge=1, le=50),
    cursor: str | None = Query(default=None, max_length=256),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> RecordPage:
    return await _record_service(data_api).list_records(context, limit, cursor)


@insight_router.get("/records/{execution_id}", response_model=ExecutionRecord)
async def get_record(
    execution_id: UUID,
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> ExecutionRecord:
    return await _record_service(data_api).get_record(context, execution_id)


@insight_router.get("/insights", response_model=InsightsSnapshot)
async def get_insights(
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> InsightsSnapshot:
    return await _review_service(data_api).get_insights(context)


@insight_router.get("/routines/{routine_id}/review", response_model=ReviewDetail)
async def get_review_detail(
    routine_id: UUID,
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> ReviewDetail:
    return await _review_service(data_api).get_review_detail(context, routine_id)


@insight_router.post("/routines/{routine_id}/review", response_model=RoutineReview)
async def apply_review(
    routine_id: UUID,
    payload: ReviewApply,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> RoutineReview:
    return await _review_service(data_api).apply_review(
        context, routine_id, payload, parse_idempotency_key(idempotency_key)
    )
