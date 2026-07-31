"""Application service for routine reviews and insights."""

import hashlib
import json
from uuid import UUID

from promise_archive.core.errors import ApiError
from promise_archive.core.request_context import RequestContext
from promise_archive.integrations.supabase_data_api import SupabaseDataApi
from promise_archive.schemas.insight import InsightsSnapshot
from promise_archive.schemas.review import ReviewApply, ReviewDetail, RoutineReview


def _command_hash(payload: object) -> str:
    return hashlib.sha256(
        json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()


def _model_payload(response: object) -> dict[str, object]:
    if isinstance(response, list):
        return _model_payload(response[0]) if response else {}
    return response if isinstance(response, dict) else {}


class ReviewService:
    """Call insights and 14-day review PostgREST RPC functions."""

    def __init__(self, data_api: SupabaseDataApi) -> None:
        self._data_api = data_api

    async def get_insights(self, context: RequestContext) -> InsightsSnapshot:
        response = await self._data_api.request(
            "POST", "rpc/get_insights_snapshot", context, json_body={}, rpc=True
        )
        return InsightsSnapshot.model_validate(_model_payload(response.json()))

    async def get_review_detail(
        self, context: RequestContext, routine_id: UUID
    ) -> ReviewDetail:
        response = await self._data_api.request(
            "POST",
            "rpc/get_review_detail",
            context,
            json_body={"routine_id": str(routine_id)},
            rpc=True,
        )
        payload = _model_payload(response.json())
        if not payload:
            raise ApiError("not_found", "The requested review was not found.", 404)
        return ReviewDetail.model_validate(payload)

    async def apply_review(
        self,
        context: RequestContext,
        routine_id: UUID,
        payload: ReviewApply,
        command_id: UUID,
    ) -> RoutineReview:
        review_detail = await self.get_review_detail(context, routine_id)
        if not review_detail.due:
            raise ApiError("review_not_due", "Routine review is not due yet.", 409)
        command_payload = payload.model_dump(mode="json", exclude_none=True)
        body: dict[str, object] = {
            "routine_id": str(routine_id),
            "review_decision": payload.decision,
            "new_minimum_text": payload.new_minimum_text,
            "new_normal_text": payload.new_normal_text,
            "new_frequency_per_week": payload.new_frequency_per_week,
            "command_id": str(command_id),
            "command_hash": _command_hash(command_payload),
        }
        response = await self._data_api.request(
            "POST", "rpc/apply_routine_review", context, json_body=body, rpc=True
        )
        return RoutineReview.model_validate(_model_payload(response.json()))
