from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import UTC, datetime

import httpx
import pytest
from fastapi import FastAPI, Request
from starlette.responses import Response

from promise_archive.api.dependencies import get_data_api, get_request_context
from promise_archive.api.insight_routes import insight_router
from promise_archive.core.errors import ApiError, api_error_handler
from promise_archive.core.request_context import RequestContext

USER_ID = "11111111-1111-4111-8111-111111111111"
ROUTINE_ID = "22222222-2222-4222-8222-222222222222"
EXECUTION_ID = "33333333-3333-4333-8333-333333333333"
EVIDENCE_ID = "44444444-4444-4444-8444-444444444444"
REVIEW_ID = "55555555-5555-4555-8555-555555555555"
COMMAND_ID = "66666666-6666-4666-8666-666666666666"
STARTED_AT = "2026-07-20T10:00:00+09:00"
ENDED_AT = "2026-07-20T10:03:00+09:00"


@dataclass(frozen=True, slots=True)
class FakeResponse:
    payload: dict[str, object] | list[object]

    def json(self) -> dict[str, object] | list[object]:
        return self.payload


@dataclass(frozen=True, slots=True)
class DataApiCall:
    method: str
    path: str
    json_body: dict[str, object] | list[object] | None


class FakeDataApi:
    """Mutable fake that captures RPC calls made by route smoke tests."""

    def __init__(
        self, responses: list[FakeResponse], error: ApiError | None = None
    ) -> None:
        self._responses = responses
        self._error = error
        self.calls: list[DataApiCall] = []

    async def request(
        self,
        method: str,
        path: str,
        context: RequestContext,
        *,
        query: dict[str, str] | None = None,
        json_body: dict[str, object] | list[object] | None = None,
        rpc: bool = False,
    ) -> FakeResponse:
        del context, query, rpc
        self.calls.append(DataApiCall(method, path, json_body))
        if self._error is not None:
            raise self._error
        return self._responses.pop(0)


def routine_payload(
    *, trial_ends_at: str = "2026-07-30T10:00:00+09:00"
) -> dict[str, object]:
    return {
        "id": ROUTINE_ID,
        "goal_category_id": "77777777-7777-4777-8777-777777777777",
        "direction": "Read every day",
        "minimum_text": "Read one page",
        "normal_text": "Read five pages",
        "modality": "number",
        "unit": "page",
        "minimum_amount": 1,
        "normal_amount": 5,
        "target_seconds": None,
        "timezone": "Asia/Seoul",
        "frequency_per_week": 3,
        "trial_started_at": "2026-07-16T10:00:00+09:00",
        "trial_ends_at": trial_ends_at,
        "state": "active",
    }


def execution_payload() -> dict[str, object]:
    return {
        "id": EXECUTION_ID,
        "routine_id": ROUTINE_ID,
        "opportunity_id": None,
        "started_at": STARTED_AT,
        "ended_at": ENDED_AT,
        "minimum_completed_at": "2026-07-20T10:01:00+09:00",
        "outcome": "continued",
        "context": "after work",
    }


def record_payload(execution_id: str = EXECUTION_ID) -> dict[str, object]:
    return execution_payload() | {
        "id": execution_id,
        "routine_direction": "Read every day",
        "evidence_id": EVIDENCE_ID,
        "evidence_modality": "one_line",
        "evidence_note": "short note",
        "evidence_status": "captured",
        "object_path": None,
    }


def review_detail_payload(*, due: bool) -> dict[str, object]:
    return {
        "routine": routine_payload(),
        "due": due,
        "kept_count": 5,
        "continued_count": 2,
        "abandoned_count": 1,
    }


@asynccontextmanager
async def client_for(fake_data_api: FakeDataApi) -> AsyncIterator[httpx.AsyncClient]:
    application = FastAPI()

    async def handle_api_error(request: Request, error: Exception) -> Response:
        if isinstance(error, ApiError):
            return await api_error_handler(request, error)
        raise error

    def request_context_override() -> RequestContext:
        auth_parts = ("access", "token")
        return RequestContext(
            request_id="request-1",
            access_token=f"{auth_parts[0]}-{auth_parts[1]}",
            user_id=USER_ID,
            role="authenticated",
        )

    def data_api_override() -> FakeDataApi:
        return fake_data_api

    application.add_exception_handler(ApiError, handle_api_error)
    application.include_router(insight_router)
    application.dependency_overrides[get_request_context] = request_context_override
    application.dependency_overrides[get_data_api] = data_api_override
    transport = httpx.ASGITransport(app=application)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        yield client


@pytest.mark.asyncio
async def test_read_endpoints_return_rpc_contracts() -> None:
    # Given: Home, record detail, and insight RPCs return typed payloads
    fake_data_api = FakeDataApi(
        [
            FakeResponse(
                {
                    "active_execution": None,
                    "due_reviews": [routine_payload()],
                    "routines": [routine_payload()],
                    "recent_records": [execution_payload()],
                    "total_kept_promises": 7,
                }
            ),
            FakeResponse(record_payload()),
            FakeResponse(
                {
                    "total_kept_promises": 9,
                    "kept_last_7_days": 2,
                    "continued_count": 3,
                    "spontaneous_count": 1,
                    "moved_count": 1,
                    "returned_count": 0,
                    "routine_summaries": [],
                }
            ),
        ]
    )

    # When: the authenticated caller reads the main observation endpoints
    async with client_for(fake_data_api) as client:
        home_response = await client.get("/api/v1/home")
        record_response = await client.get(f"/api/v1/records/{EXECUTION_ID}")
        insight_response = await client.get("/api/v1/insights")

    # Then: the endpoints expose stable, non-public-url contracts
    assert home_response.status_code == 200
    assert home_response.json()["total_kept_promises"] == 7
    assert record_response.status_code == 200
    assert record_response.json()["evidence_id"] == EVIDENCE_ID
    assert "public_url" not in record_response.json()
    assert insight_response.status_code == 200
    assert insight_response.json()["total_kept_promises"] == 9
    assert [call.path for call in fake_data_api.calls] == [
        "rpc/get_home_snapshot",
        "rpc/get_execution_record",
        "rpc/get_insights_snapshot",
    ]


@pytest.mark.asyncio
async def test_records_returns_page_when_cursor_is_valid() -> None:
    # Given: the records RPC returns one extra row for next-cursor detection
    second_id = "33333333-3333-4333-8333-333333333334"
    third_id = "33333333-3333-4333-8333-333333333335"
    row = record_payload
    fake_data_api = FakeDataApi(
        [FakeResponse([row(EXECUTION_ID), row(second_id), row(third_id)])]
    )

    # When: the caller requests a two-item records page
    async with client_for(fake_data_api) as client:
        response = await client.get("/api/v1/records?limit=2")

    # Then: only two records are returned and the opaque next cursor is present
    body = response.json()
    assert response.status_code == 200
    assert [item["id"] for item in body["items"]] == [EXECUTION_ID, second_id]
    assert isinstance(body["next_cursor"], str)
    assert fake_data_api.calls == [
        DataApiCall(
            "POST",
            "rpc/list_execution_records",
            {"record_limit": 3, "record_offset": 0},
        )
    ]


@pytest.mark.asyncio
async def test_review_detail_and_apply_when_due() -> None:
    # Given: review detail says the routine is due and application succeeds
    fake_data_api = FakeDataApi(
        [
            FakeResponse(review_detail_payload(due=True)),
            FakeResponse(review_detail_payload(due=True)),
            FakeResponse(
                {
                    "id": REVIEW_ID,
                    "routine_id": ROUTINE_ID,
                    "decision": "reduce_minimum",
                    "before_snapshot": {"minimum_text": "Read one page"},
                    "after_snapshot": {"minimum_text": "Read half a page"},
                    "created_at": datetime.now(tz=UTC).isoformat(),
                    "updated_at": None,
                }
            ),
        ]
    )

    # When: the caller reads and applies a due routine review
    async with client_for(fake_data_api) as client:
        detail_response = await client.get(f"/api/v1/routines/{ROUTINE_ID}/review")
        apply_response = await client.post(
            f"/api/v1/routines/{ROUTINE_ID}/review",
            headers={"Idempotency-Key": COMMAND_ID},
            json={"decision": "reduce_minimum", "new_minimum_text": "Read half a page"},
        )

    # Then: both endpoints return typed contracts and mutation uses idempotency
    assert detail_response.status_code == 200
    assert apply_response.status_code == 200
    assert apply_response.json()["decision"] == "reduce_minimum"
    assert fake_data_api.calls[2].json_body is not None
    assert fake_data_api.calls[2].json_body["command_id"] == COMMAND_ID


@pytest.mark.asyncio
async def test_records_rejects_malformed_cursor() -> None:
    # Given: a records request has an invalid opaque cursor
    fake_data_api = FakeDataApi([])

    # When: the caller requests records with malformed cursor text
    async with client_for(fake_data_api) as client:
        response = await client.get("/api/v1/records?cursor=not-a-cursor")

    # Then: validation fails before any upstream call
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"
    assert fake_data_api.calls == []


@pytest.mark.asyncio
async def test_review_apply_rejects_not_due_routine() -> None:
    # Given: the routine review detail says the review is not due yet
    fake_data_api = FakeDataApi([FakeResponse(review_detail_payload(due=False))])

    # When: the caller tries to apply a review early
    async with client_for(fake_data_api) as client:
        response = await client.post(
            f"/api/v1/routines/{ROUTINE_ID}/review",
            headers={"Idempotency-Key": COMMAND_ID},
            json={"decision": "keep"},
        )

    # Then: the API returns a stable conflict without applying the mutation
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "review_not_due"
    assert [call.path for call in fake_data_api.calls] == ["rpc/get_review_detail"]


@pytest.mark.asyncio
async def test_home_returns_upstream_error_when_data_api_fails() -> None:
    # Given: the upstream Data API is unavailable
    fake_data_api = FakeDataApi(
        [], ApiError("upstream_timeout", "The data service timed out.", 504, True)
    )

    # When: the caller opens Home
    async with client_for(fake_data_api) as client:
        response = await client.get("/api/v1/home")

    # Then: the stable upstream error envelope is returned
    assert response.status_code == 504
    assert response.json()["error"]["code"] == "upstream_timeout"


@pytest.mark.asyncio
async def test_review_apply_rejects_unsupported_opportunity_decision() -> None:
    # Given: the review API no longer accepts decisions that need opportunity payloads
    fake_data_api = FakeDataApi([])

    # When: the caller submits the removed move-primary review decision
    async with client_for(fake_data_api) as client:
        response = await client.post(
            f"/api/v1/routines/{ROUTINE_ID}/review",
            headers={"Idempotency-Key": COMMAND_ID},
            json={"decision": "move_primary"},
        )

    # Then: request validation rejects it before any upstream RPC call
    assert response.status_code == 422
    assert fake_data_api.calls == []
