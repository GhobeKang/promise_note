"""Routine lifecycle HTTP contract smoke tests."""

from dataclasses import dataclass

import httpx
import pytest

from promise_archive.api import domain_router
from promise_archive.core.request_context import RequestContext
from promise_archive.integrations.supabase_data_api import SupabaseDataApi
from promise_archive.main import create_app

type JsonScalar = str | int | float | bool | None
type JsonValue = JsonScalar | dict[str, JsonValue] | list[JsonValue]

USER_ID = "fb2f3429-0a42-46df-b39f-243b905a8577"
CATEGORY_ID = "064bf088-7f88-4e75-a76a-76363a6b7f9b"
ROUTINE_ID = "2ee07f1d-8323-47cc-8992-2d8a976d2bfa"
PERSONAL_ACTION_ID = "44d18a2c-6592-4a80-961b-27f5f84e34f6"
COMMAND_ID = "5221252d-6982-4b73-92aa-28d9321101bb"


@dataclass(frozen=True, slots=True)
class RecordedRequest:
    method: str
    path: str
    query: dict[str, str] | None
    json_body: JsonValue | None
    rpc: bool


class FakeDataApi:
    """In-memory Supabase adapter that records the HTTP/RPC boundary."""

    def __init__(self, responses: list[JsonValue]) -> None:
        self.responses = responses
        self.requests: list[RecordedRequest] = []

    async def request(
        self,
        method: str,
        path: str,
        _context: RequestContext,
        *,
        query: dict[str, str] | None = None,
        json_body: JsonValue | None = None,
        rpc: bool = False,
    ) -> httpx.Response:
        self.requests.append(RecordedRequest(method, path, query, json_body, rpc))
        response_payload = self.responses.pop(0)
        return httpx.Response(status_code=200, json=response_payload)


def _routine_payload(state: str = "active") -> dict[str, JsonValue]:
    return {
        "id": ROUTINE_ID,
        "goal_category_id": CATEGORY_ID,
        "personal_action_id": PERSONAL_ACTION_ID,
        "action_template_id": None,
        "action_source": "personal",
        "action_name": "Drink water",
        "direction": "Drink water every day",
        "minimum_text": "One sip",
        "normal_text": "One cup",
        "modality": "simple_confirm",
        "unit": None,
        "minimum_amount": None,
        "normal_amount": None,
        "target_seconds": None,
        "timezone": "Asia/Seoul",
        "frequency_per_week": 3,
        "trial_started_at": "2026-07-27T00:00:00+09:00",
        "trial_ends_at": "2026-08-10T00:00:00+09:00",
        "state": state,
        "opportunities": [],
        "created_at": "2026-07-27T00:00:00+09:00",
        "updated_at": "2026-07-27T00:00:00+09:00",
    }


def _routine_payload_with_alternative() -> dict[str, JsonValue]:
    routine_payload = _routine_payload()
    routine_payload["opportunities"] = [
        {
            "id": "a1f8ff33-36f3-4e5e-819a-cda607d5fbad",
            "role": "alternative",
            "type": "context",
            "label": "Office",
            "weekday": None,
            "local_time": None,
            "window_minutes": None,
            "after_action": None,
            "context": "At desk",
        }
    ]
    return routine_payload


def _client(fake_data_api: FakeDataApi) -> httpx.AsyncClient:
    application = create_app()

    async def override_context() -> RequestContext:
        return RequestContext(
            request_id="test-request",
            access_token=COMMAND_ID,
            user_id=USER_ID,
            role="authenticated",
        )

    async def override_data_api() -> FakeDataApi:
        return fake_data_api

    application.dependency_overrides[domain_router.get_request_context] = (
        override_context
    )
    application.dependency_overrides[domain_router.get_data_api] = override_data_api
    transport = httpx.ASGITransport(app=application)
    return httpx.AsyncClient(transport=transport, base_url="http://test")


@pytest.mark.asyncio
async def test_routine_lifecycle_smoke_when_requests_are_valid() -> None:
    # Given: the data API returns one routine through each lifecycle operation
    fake_data_api = FakeDataApi(
        [
            [_routine_payload()],
            _routine_payload(),
            [_routine_payload()],
            _routine_payload(),
            _routine_payload("active"),
            _routine_payload("resting"),
            _routine_payload("archived"),
            _routine_payload("active"),
        ]
    )

    # When: a caller drives the routine lifecycle through HTTP
    async with _client(fake_data_api) as client:
        list_response = await client.get("/api/v1/routines")
        create_response = await client.post(
            "/api/v1/routines",
            headers={"Idempotency-Key": COMMAND_ID},
            json={
                "goal_category_id": CATEGORY_ID,
                "personal_action_id": PERSONAL_ACTION_ID,
                "direction": "Drink water every day",
            },
        )
        detail_response = await client.get(f"/api/v1/routines/{ROUTINE_ID}")
        update_response = await client.patch(
            f"/api/v1/routines/{ROUTINE_ID}",
            headers={"Idempotency-Key": "6706a4e7-f7ef-419b-9027-ddf5ab98bbbd"},
            json={"frequency_per_week": 5},
        )
        activate_response = await client.post(
            f"/api/v1/routines/{ROUTINE_ID}/activate",
            headers={"Idempotency-Key": "da286fa1-50c5-4c08-afd3-18363b699ce6"},
        )
        rest_response = await client.post(
            f"/api/v1/routines/{ROUTINE_ID}/rest",
            headers={"Idempotency-Key": "7ac86b96-d0fb-489f-a6d4-cf97ee6803d9"},
        )
        archive_response = await client.post(
            f"/api/v1/routines/{ROUTINE_ID}/archive",
            headers={"Idempotency-Key": "9704c794-c91b-49a0-8400-256a4c4ead7f"},
        )
        restore_response = await client.post(
            f"/api/v1/routines/{ROUTINE_ID}/restore",
            headers={"Idempotency-Key": "6e2776fe-64b7-4c27-bc71-8e191e64a66e"},
        )

    # Then: each endpoint succeeds and targets the expected Supabase API surface
    assert list_response.status_code == 200
    assert create_response.status_code == 201
    assert detail_response.status_code == 200
    assert update_response.status_code == 200
    assert activate_response.status_code == 200
    assert rest_response.status_code == 200
    assert archive_response.status_code == 200
    assert restore_response.status_code == 200
    assert activate_response.json()["state"] == "active"
    assert rest_response.json()["state"] == "resting"
    assert archive_response.json()["state"] == "archived"
    assert restore_response.json()["state"] == "active"
    assert [
        (request.method, request.path, request.query, request.rpc)
        for request in fake_data_api.requests
    ] == [
        ("GET", "routines", {"select": "*", "order": "created_at.desc"}, False),
        ("POST", "rpc/create_routine", None, True),
        (
            "GET",
            "routine_details",
            {"select": "*", "id": f"eq.{ROUTINE_ID}", "limit": "1"},
            False,
        ),
        ("POST", "rpc/update_routine", None, True),
        ("POST", "rpc/set_routine_state", None, True),
        ("POST", "rpc/set_routine_state", None, True),
        ("POST", "rpc/archive_routine", None, True),
        ("POST", "rpc/restore_routine", None, True),
    ]


@pytest.mark.asyncio
async def test_update_routine_returns_review_required_when_behavioral_edit_is_due() -> (
    None
):
    # Given: PostgREST reports the due-review guard from the update RPC
    def transport_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            status_code=400,
            json={"message": "review_required"},
            request=request,
        )

    application = create_app()
    upstream_client = httpx.AsyncClient(
        transport=httpx.MockTransport(transport_handler)
    )
    data_api = SupabaseDataApi(
        "https://project.supabase.co",
        "publishable-key",
        upstream_client,
    )

    async def override_context() -> RequestContext:
        return RequestContext(
            request_id="test-request",
            access_token=COMMAND_ID,
            user_id=USER_ID,
            role="authenticated",
        )

    async def override_data_api() -> SupabaseDataApi:
        return data_api

    application.dependency_overrides[domain_router.get_request_context] = (
        override_context
    )
    application.dependency_overrides[domain_router.get_data_api] = override_data_api

    # When: the caller submits a behavioral edit through the real HTTP boundary
    transport = httpx.ASGITransport(app=application)
    async with (
        upstream_client,
        httpx.AsyncClient(transport=transport, base_url="http://test") as client,
    ):
        response = await client.patch(
            f"/api/v1/routines/{ROUTINE_ID}",
            headers={
                "Idempotency-Key": "bd718b3b-d490-4488-8055-bf41dce08227",
                "X-Request-Id": "routine-review-required-test",
            },
            json={"minimum_text": "Shorter promise"},
        )

    # Then: the API returns the stable public error envelope
    assert response.status_code == 409
    assert response.json() == {
        "error": {
            "code": "review_required",
            "message": "Routine review is required before behavioral edits.",
            "details": {},
            "retryable": False,
            "request_id": "routine-review-required-test",
        }
    }


@pytest.mark.asyncio
async def test_create_routine_rejects_missing_idempotency_key() -> None:
    # Given: a valid routine payload without the required command key
    fake_data_api = FakeDataApi([])

    # When: the caller creates a routine without Idempotency-Key
    async with _client(fake_data_api) as client:
        response = await client.post(
            "/api/v1/routines",
            json={
                "goal_category_id": CATEGORY_ID,
                "personal_action_id": PERSONAL_ACTION_ID,
            },
        )

    # Then: the request fails at the API boundary without touching Supabase
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "idempotency_required"
    assert fake_data_api.requests == []


@pytest.mark.asyncio
async def test_create_routine_forwards_an_alternative_opportunity() -> None:
    # Given: the data API accepts a routine with both opportunity roles
    fake_data_api = FakeDataApi([_routine_payload()])

    # When: the caller provides a primary time window and alternative context
    async with _client(fake_data_api) as client:
        response = await client.post(
            "/api/v1/routines",
            headers={"Idempotency-Key": COMMAND_ID},
            json={
                "goal_category_id": CATEGORY_ID,
                "personal_action_id": PERSONAL_ACTION_ID,
                "primary_opportunity_type": "time_window",
                "primary_weekday": 1,
                "primary_local_time": "20:00:00",
                "primary_window_minutes": 30,
                "alternative_opportunity_type": "context",
                "alternative_opportunity_label": "At the office",
                "alternative_context": "After sitting down",
            },
        )

    # Then: the DB RPC receives the complete alternate opportunity payload
    assert response.status_code == 201
    request_body = fake_data_api.requests[0].json_body
    assert isinstance(request_body, dict)
    assert request_body["alternative_opportunity_type"] == "context"
    assert request_body["alternative_context"] == "After sitting down"


@pytest.mark.asyncio
async def test_create_routine_rejects_incomplete_time_window() -> None:
    # Given: a request that declares a time window without an end window length
    fake_data_api = FakeDataApi([])

    # When: the caller submits the incomplete opportunity shape
    async with _client(fake_data_api) as client:
        response = await client.post(
            "/api/v1/routines",
            headers={"Idempotency-Key": COMMAND_ID},
            json={
                "goal_category_id": CATEGORY_ID,
                "personal_action_id": PERSONAL_ACTION_ID,
                "primary_opportunity_type": "time_window",
                "primary_weekday": 1,
                "primary_local_time": "20:00:00",
            },
        )

    # Then: FastAPI rejects the request before calling the data API
    assert response.status_code == 422
    assert fake_data_api.requests == []


@pytest.mark.asyncio
async def test_create_routine_rejects_incomplete_alternative_time_window() -> None:
    # Given: an alternate time window without its required duration
    fake_data_api = FakeDataApi([])

    # When: the caller submits the incomplete alternate opportunity shape
    async with _client(fake_data_api) as client:
        response = await client.post(
            "/api/v1/routines",
            headers={"Idempotency-Key": COMMAND_ID},
            json={
                "goal_category_id": CATEGORY_ID,
                "personal_action_id": PERSONAL_ACTION_ID,
                "alternative_opportunity_type": "time_window",
                "alternative_weekday": 2,
                "alternative_local_time": "08:00:00",
            },
        )

    # Then: FastAPI rejects it before calling the data API
    assert response.status_code == 422
    assert fake_data_api.requests == []


@pytest.mark.asyncio
async def test_get_routine_accepts_alternative_opportunity_role() -> None:
    # Given: Supabase returns the DB-backed alternative opportunity role
    fake_data_api = FakeDataApi([[_routine_payload_with_alternative()]])

    # When: the caller reads the routine details contract through HTTP
    async with _client(fake_data_api) as client:
        response = await client.get(f"/api/v1/routines/{ROUTINE_ID}")

    # Then: the API accepts and returns the DB role without remapping it
    assert response.status_code == 200
    assert response.json()["opportunities"][0]["role"] == "alternative"
