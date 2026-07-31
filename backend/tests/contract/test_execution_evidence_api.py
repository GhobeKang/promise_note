from collections.abc import Mapping
from datetime import UTC, datetime

import httpx
import pytest
from fastapi import FastAPI, Request
from starlette.responses import Response

from promise_archive.api.dependencies import get_data_api, get_request_context
from promise_archive.api.execution_routes import execution_router
from promise_archive.core.errors import ApiError, api_error_handler, map_postgrest_error
from promise_archive.core.request_context import RequestContext

type JsonScalar = str | int | float | bool | None
type JsonValue = JsonScalar | dict[str, JsonValue] | list[JsonValue]

USER_ID = "11111111-1111-4111-8111-111111111111"
ROUTINE_ID = "22222222-2222-4222-8222-222222222222"
EXECUTION_ID = "33333333-3333-4333-8333-333333333333"
EVIDENCE_ID = "44444444-4444-4444-8444-444444444444"
COMMAND_ID = "55555555-5555-4555-8555-555555555555"
ACCESS_TOKEN = USER_ID.replace("1", "a")
STARTED_AT = datetime(2026, 7, 27, 9, 0, tzinfo=UTC).isoformat()


class StubResponse:
    def __init__(self, payload: JsonValue) -> None:
        self._payload = payload

    def json(self) -> JsonValue:
        return self._payload


class StubDataApi:
    def __init__(self) -> None:
        self.calls: list[dict[str, JsonValue]] = []

    async def request(
        self,
        method: str,
        path: str,
        context: RequestContext,
        *,
        query: Mapping[str, str] | None = None,
        json_body: JsonValue | None = None,
        rpc: bool = False,
    ) -> StubResponse:
        self.calls.append(
            {
                "method": method,
                "path": path,
                "query": dict(query or {}),
                "json_body": json_body,
                "rpc": rpc,
                "user_id": context.user_id,
            }
        )
        payload = self._payloads().get(path)
        if payload is None:
            pytest.fail(f"unexpected RPC path: {path}")
        return StubResponse(payload)

    def _payloads(self) -> dict[str, JsonValue]:
        execution_payload: dict[str, JsonValue] = {
            "id": EXECUTION_ID,
            "routine_id": ROUTINE_ID,
            "opportunity_id": None,
            "started_at": STARTED_AT,
            "ended_at": None,
            "minimum_completed_at": None,
            "outcome": None,
            "context": "manual start",
        }
        completed_payload = {
            **execution_payload,
            "minimum_completed_at": STARTED_AT,
        }
        evidence_payload: dict[str, JsonValue] = {
            "id": EVIDENCE_ID,
            "execution_id": EXECUTION_ID,
            "modality": "timer",
            "note": "steady pace",
            "status": "captured",
            "object_path": None,
            "captured_at": STARTED_AT,
            "timer_seconds": 120,
            "number_value": None,
            "unit": None,
            "confirmed": None,
        }
        photo_payload: dict[str, JsonValue] = {
            "id": EVIDENCE_ID,
            "execution_id": EXECUTION_ID,
            "modality": "photo",
            "note": "receipt photo",
            "status": "pending_upload",
            "object_path": f"{USER_ID}/{EXECUTION_ID}/{EVIDENCE_ID}.jpg",
            "captured_at": None,
            "timer_seconds": None,
            "number_value": None,
            "unit": None,
            "confirmed": None,
        }
        return {
            "rpc/start_execution": execution_payload,
            "rpc/complete_execution_minimum": completed_payload,
            "rpc/record_execution_evidence": evidence_payload,
            "rpc/get_execution_detail": {
                **completed_payload,
                "evidence": [evidence_payload],
            },
            "rpc/finish_execution": {
                **completed_payload,
                "ended_at": STARTED_AT,
                "outcome": "continued",
            },
            "rpc/reserve_photo_evidence": photo_payload,
            "rpc/link_photo_evidence": {
                **photo_payload,
                "status": "linked",
                "captured_at": STARTED_AT,
            },
            "rpc/abandon_execution": {
                **execution_payload,
                "context": None,
                "ended_at": STARTED_AT,
                "outcome": "abandoned",
            },
        }


@pytest.fixture
def stub_data_api() -> StubDataApi:
    return StubDataApi()


@pytest.fixture
def application(stub_data_api: StubDataApi) -> FastAPI:
    app = FastAPI()

    async def handle_api_error(request: Request, error: Exception) -> Response:
        if isinstance(error, ApiError):
            return await api_error_handler(request, error)
        raise error

    def context_override() -> RequestContext:
        return RequestContext(
            request_id="request-1",
            access_token=ACCESS_TOKEN,
            user_id=USER_ID,
            role="authenticated",
        )

    def data_api_override() -> StubDataApi:
        return stub_data_api

    app.add_exception_handler(ApiError, handle_api_error)
    app.include_router(execution_router)
    app.dependency_overrides[get_request_context] = context_override
    app.dependency_overrides[get_data_api] = data_api_override
    return app


@pytest.mark.asyncio
async def test_execution_flow_when_valid_commands(
    application: FastAPI, stub_data_api: StubDataApi
) -> None:
    # Given: the execution router is mounted with a Supabase RPC stub
    transport = httpx.ASGITransport(app=application)

    # When: a caller performs the core execution and evidence flow
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        start_response = await client.post(
            f"/api/v1/routines/{ROUTINE_ID}/executions",
            headers={"Idempotency-Key": COMMAND_ID},
            json={"context": "manual start"},
        )
        minimum_response = await client.post(
            f"/api/v1/executions/{EXECUTION_ID}/minimum-complete",
            headers={"Idempotency-Key": COMMAND_ID},
        )
        evidence_response = await client.post(
            f"/api/v1/executions/{EXECUTION_ID}/evidence",
            headers={"Idempotency-Key": COMMAND_ID},
            json={"modality": "timer", "note": "steady pace", "timer_seconds": 120},
        )
        detail_response = await client.get(f"/api/v1/executions/{EXECUTION_ID}")
        finish_response = await client.post(
            f"/api/v1/executions/{EXECUTION_ID}/finish",
            headers={"Idempotency-Key": COMMAND_ID},
            json={"outcome": "continued"},
        )

    # Then: every endpoint succeeds and forwards the expected RPC contract
    assert start_response.status_code == 201
    assert minimum_response.status_code == 200
    assert evidence_response.status_code == 201
    assert detail_response.json()["evidence"][0]["id"] == EVIDENCE_ID
    assert finish_response.json()["outcome"] == "continued"
    assert [call["path"] for call in stub_data_api.calls] == [
        "rpc/start_execution",
        "rpc/complete_execution_minimum",
        "rpc/record_execution_evidence",
        "rpc/get_execution_detail",
        "rpc/finish_execution",
    ]
    assert stub_data_api.calls[0]["json_body"] == {
        "routine_id": ROUTINE_ID,
        "opportunity_id": None,
        "start_context": "manual start",
        "command_id": COMMAND_ID,
        "command_hash": stub_data_api.calls[0]["json_body"]["command_hash"],
    }
    assert stub_data_api.calls[2]["json_body"] == {
        "execution_id": EXECUTION_ID,
        "evidence_modality": "timer",
        "evidence_note": "steady pace",
        "timer_seconds": 120,
        "number_value": None,
        "evidence_unit": None,
        "confirmed": None,
        "command_id": COMMAND_ID,
        "command_hash": stub_data_api.calls[2]["json_body"]["command_hash"],
    }


@pytest.mark.asyncio
async def test_photo_flow_when_valid_commands(
    application: FastAPI, stub_data_api: StubDataApi
) -> None:
    # Given: the execution router is mounted with a Supabase RPC stub
    transport = httpx.ASGITransport(app=application)

    # When: a caller reserves, links, and abandons a photo execution
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        reserve_response = await client.post(
            f"/api/v1/executions/{EXECUTION_ID}/evidence/photo-reservation",
            headers={"Idempotency-Key": COMMAND_ID},
            json={"note": "receipt photo"},
        )
        link_response = await client.post(
            f"/api/v1/evidence/{EVIDENCE_ID}/photo-link",
            headers={"Idempotency-Key": COMMAND_ID},
        )
        abandon_response = await client.post(
            f"/api/v1/executions/{EXECUTION_ID}/abandon",
            headers={"Idempotency-Key": COMMAND_ID},
        )

    # Then: photo endpoints use the storage reservation/link contracts
    assert reserve_response.json()["status"] == "pending_upload"
    assert link_response.json()["status"] == "linked"
    assert abandon_response.json()["outcome"] == "abandoned"
    assert [call["path"] for call in stub_data_api.calls] == [
        "rpc/reserve_photo_evidence",
        "rpc/link_photo_evidence",
        "rpc/abandon_execution",
    ]


@pytest.mark.asyncio
async def test_start_execution_when_idempotency_key_missing(
    application: FastAPI,
) -> None:
    # Given: the execution router is mounted
    transport = httpx.ASGITransport(app=application, raise_app_exceptions=False)

    # When: a caller starts an execution without an idempotency key
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(f"/api/v1/routines/{ROUTINE_ID}/executions")

    # Then: the boundary rejects the unsafe command
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "idempotency_required"


@pytest.mark.parametrize(
    ("payload", "expected_code", "expected_status_code"),
    [
        ({"message": "photo_requires_reservation"}, "validation_error", 422),
        ({"message": "photo_object_not_found"}, "not_found", 404),
        ({"message": "review_not_due"}, "review_not_due", 409),
        ({"message": "command replay conflict"}, "conflict", 409),
        ({"message": "invalid timezone: Mars/Base"}, "invalid_timezone", 422),
    ],
)
def test_postgrest_domain_errors_when_function_raises(
    payload: dict[str, str], expected_code: str, expected_status_code: int
) -> None:
    # Given: PostgREST returned a database domain error payload

    # When: the API boundary maps the upstream error
    error = map_postgrest_error(400, payload)

    # Then: the public error keeps the intended client status, not a 502
    assert error.code == expected_code
    assert error.status_code == expected_status_code
