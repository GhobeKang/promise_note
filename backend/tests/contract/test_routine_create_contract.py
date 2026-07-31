"""Routine creation HTTP contract tests."""

from dataclasses import dataclass

import httpx
import pytest

from promise_archive.api import domain_router
from promise_archive.core.request_context import RequestContext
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
    json_body: JsonValue | None
    rpc: bool


class FakeDataApi:
    """In-memory Supabase adapter that records the routine create RPC."""

    def __init__(self, response_payload: JsonValue) -> None:
        self.response_payload = response_payload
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
        del query
        self.requests.append(RecordedRequest(method, path, json_body, rpc))
        return httpx.Response(status_code=200, json=self.response_payload)


def _routine_payload() -> dict[str, JsonValue]:
    return {
        "id": ROUTINE_ID,
        "goal_category_id": CATEGORY_ID,
        "personal_action_id": PERSONAL_ACTION_ID,
        "action_template_id": None,
        "action_source": "personal",
        "action_name": "Drink water",
        "direction": "Drink water every day",
        "minimum_text": "One careful sip",
        "normal_text": "A full cup",
        "modality": "one_line",
        "unit": None,
        "minimum_amount": None,
        "normal_amount": None,
        "target_seconds": None,
        "timezone": "Asia/Seoul",
        "frequency_per_week": 4,
        "trial_started_at": "2026-07-27T00:00:00+09:00",
        "trial_ends_at": "2026-08-10T00:00:00+09:00",
        "state": "active",
        "opportunities": [],
        "created_at": "2026-07-27T00:00:00+09:00",
        "updated_at": "2026-07-27T00:00:00+09:00",
    }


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
async def test_create_routine_forwards_behavior_overrides_when_supplied() -> None:
    # Given: the data API returns the DB-created routine with caller overrides
    fake_data_api = FakeDataApi(_routine_payload())

    # When: the caller creates a routine with customized promise behavior
    async with _client(fake_data_api) as client:
        response = await client.post(
            "/api/v1/routines",
            headers={"Idempotency-Key": COMMAND_ID},
            json={
                "goal_category_id": CATEGORY_ID,
                "personal_action_id": PERSONAL_ACTION_ID,
                "direction": "Drink water every day",
                "minimum_text": "  One careful sip  ",
                "normal_text": "  A full cup  ",
                "frequency_per_week": 4,
                "record_method": "one_line",
            },
        )

    # Then: the RPC receives the overrides and the API preserves persisted values
    assert response.status_code == 201
    request_body = fake_data_api.requests[0].json_body
    assert isinstance(request_body, dict)
    assert request_body["minimum_text"] == "One careful sip"
    assert request_body["normal_text"] == "A full cup"
    assert request_body["frequency_per_week"] == 4
    assert request_body["modality"] == "one_line"
    assert response.json()["minimum_text"] == "One careful sip"
    assert response.json()["normal_text"] == "A full cup"
    assert response.json()["frequency_per_week"] == 4
    assert response.json()["modality"] == "one_line"


@pytest.mark.asyncio
async def test_create_routine_rejects_invalid_behavior_overrides() -> None:
    # Given: invalid behavior overrides that must fail before the RPC boundary
    fake_data_api = FakeDataApi(_routine_payload())

    # When: the caller submits an out-of-range frequency and unknown record method
    async with _client(fake_data_api) as client:
        response = await client.post(
            "/api/v1/routines",
            headers={"Idempotency-Key": COMMAND_ID},
            json={
                "goal_category_id": CATEGORY_ID,
                "personal_action_id": PERSONAL_ACTION_ID,
                "minimum_text": "One careful sip",
                "normal_text": "A full cup",
                "frequency_per_week": 8,
                "record_method": "voice_note",
            },
        )

    # Then: FastAPI rejects the request without touching Supabase
    assert response.status_code == 422
    assert fake_data_api.requests == []


@pytest.mark.asyncio
async def test_create_routine_accepts_discriminated_opportunities_and_echoes_key() -> (
    None
):
    # Given: a valid nested opportunity contract and a command key
    fake_data_api = FakeDataApi(_routine_payload())

    # When: the caller creates a routine with typed primary and alternative cues
    async with _client(fake_data_api) as client:
        response = await client.post(
            "/api/v1/routines",
            headers={"Idempotency-Key": COMMAND_ID},
            json={
                "goal_category_id": CATEGORY_ID,
                "personal_action_id": PERSONAL_ACTION_ID,
                "opportunities": [
                    {
                        "role": "primary",
                        "type": "time_window",
                        "weekday": 1,
                        "local_time": "20:00:00",
                        "window_minutes": 30,
                    },
                    {
                        "role": "alternative",
                        "type": "context",
                        "label": "At work",
                        "context": "After sitting down",
                    },
                ],
            },
        )

    # Then: the key is echoed and the typed union is flattened only at the RPC boundary
    assert response.status_code == 201
    assert response.headers["Idempotency-Key"] == COMMAND_ID
    request_body = fake_data_api.requests[0].json_body
    assert isinstance(request_body, dict)
    assert request_body["primary_opportunity_type"] == "time_window"
    assert request_body["alternative_opportunity_type"] == "context"


@pytest.mark.asyncio
async def test_create_routine_rejects_server_owned_fields() -> None:
    # Given: a client attempts to supply a server-owned lifecycle snapshot
    fake_data_api = FakeDataApi(_routine_payload())

    # When: it submits the create request
    async with _client(fake_data_api) as client:
        response = await client.post(
            "/api/v1/routines",
            headers={"Idempotency-Key": COMMAND_ID},
            json={
                "goal_category_id": CATEGORY_ID,
                "personal_action_id": PERSONAL_ACTION_ID,
                "trial_started_at": "2026-07-27T00:00:00+09:00",
            },
        )

    # Then: FastAPI rejects it before the RPC boundary
    assert response.status_code == 422
    assert fake_data_api.requests == []
