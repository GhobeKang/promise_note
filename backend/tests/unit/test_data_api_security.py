from uuid import UUID

import anyio
import anyio.lowlevel
import httpx
import pytest
from fastapi import FastAPI
from starlette.requests import Request

from promise_archive.api.dependencies import get_verifier
from promise_archive.config import Settings
from promise_archive.core.errors import map_postgrest_error, redact_text
from promise_archive.core.request_context import RequestContext
from promise_archive.integrations.supabase_data_api import SupabaseDataApi
from promise_archive.main import create_app


def test_map_postgrest_error_redacts_unknown_upstream_payload() -> None:
    # Given: an upstream error body containing credential and schema diagnostics
    payload = {
        "message": "app_private.routines failed for Bearer sensitive-token",
        "hint": "email@example.com",
    }

    # When: the adapter converts an unapproved upstream shape
    error = map_postgrest_error(500, payload)

    # Then: only the stable redacted 502 contract is exposed
    assert error.code == "upstream_unavailable"
    assert error.status_code == 502
    assert error.message == "The data service is unavailable."
    assert error.details is None


def test_map_postgrest_error_maps_only_approved_identifier() -> None:
    # Given: a stable database function identifier
    payload = {"message": "routine_not_found: internal context"}

    # When: the adapter maps the response
    error = map_postgrest_error(400, payload)

    # Then: the public contract is a stable not-found response
    assert error.code == "not_found"
    assert error.status_code == 404
    assert error.message == "The requested operation could not be completed."


def test_redact_text_hides_signed_url_credentials_and_email() -> None:
    # Given: sensitive diagnostic inputs
    signed_url = "https://example.test/object?sig=super-secret"

    # When: diagnostics are sanitized
    redacted_url = redact_text(signed_url)
    redacted_email = redact_text("member@example.com")

    # Then: no credential or email material remains
    assert redacted_url == "[redacted]"
    assert redacted_email == "[redacted]"


@pytest.mark.asyncio
async def test_data_api_keeps_parallel_bearer_headers_request_scoped() -> None:
    # Given: one shared HTTP client and two different validated request contexts
    received_headers: dict[str, str] = {}

    async def downstream_handler(request: httpx.Request) -> httpx.Response:
        user_filter = request.url.params["user_id"]
        received_headers[user_filter] = request.headers["authorization"]
        await anyio.lowlevel.checkpoint()
        return httpx.Response(200, json=[])

    alpha_context = RequestContext("request-a", "token-a", "user-a", "authenticated")
    beta_context = RequestContext("request-b", "token-b", "user-b", "authenticated")
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(downstream_handler)
    ) as http_client:
        data_api = SupabaseDataApi(
            "https://project.supabase.co", "publishable-key", http_client
        )

        async def forward(context: RequestContext, user_id: str) -> None:
            await data_api.request(
                "GET", "routines", context, query={"user_id": user_id}
            )

        # When: the shared client forwards both users concurrently
        async with anyio.create_task_group() as task_group:
            task_group.start_soon(forward, alpha_context, "alpha")
            task_group.start_soon(forward, beta_context, "beta")

        # Then: each downstream call received only its own bearer token and api schema
        assert received_headers == {"alpha": "Bearer token-a", "beta": "Bearer token-b"}
        assert "authorization" not in http_client.headers
        assert "apikey" not in http_client.headers


@pytest.mark.asyncio
async def test_data_api_uses_content_profile_for_rpc_without_accept_profile() -> None:
    # Given: an authenticated mutation request
    received_headers: dict[str, str] = {}

    async def downstream_handler(request: httpx.Request) -> httpx.Response:
        received_headers.update(request.headers)
        return httpx.Response(200, json={})

    context = RequestContext("request-a", "token-a", "user-a", "authenticated")
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(downstream_handler)
    ) as http_client:
        data_api = SupabaseDataApi(
            "https://project.supabase.co", "publishable-key", http_client
        )

        # When: an RPC is forwarded
        await data_api.request("POST", "rpc/create_routine", context, rpc=True)

    # Then: writes name only the permitted api content schema
    assert received_headers["content-profile"] == "api"
    assert "accept-profile" not in received_headers
    assert received_headers["authorization"] == "Bearer token-a"


@pytest.mark.asyncio
async def test_cors_rejects_unlisted_origin_and_allows_documented_origin() -> None:
    # Given: the application CORS middleware
    application = create_app()
    transport = httpx.ASGITransport(app=application)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # When: preflight requests use an approved and an unapproved origin
        approved = await client.options(
            "/health",
            headers={
                "Origin": "capacitor://localhost",
                "Access-Control-Request-Method": "GET",
            },
        )
        rejected = await client.options(
            "/health",
            headers={
                "Origin": "https://untrusted.example",
                "Access-Control-Request-Method": "GET",
            },
        )

    # Then: only the documented origin receives permission
    assert approved.headers["access-control-allow-origin"] == "capacitor://localhost"
    assert "access-control-allow-origin" not in rejected.headers


@pytest.mark.asyncio
async def test_framework_404_and_uuid_validation_use_redacted_envelopes() -> None:
    # Given: the complete application and a caller-supplied request correlation id
    application = create_app()

    @application.get("/qa/uuid/{item_id}")
    async def validate_uuid(item_id: UUID) -> str:
        return str(item_id)

    transport = httpx.ASGITransport(app=application)
    headers = {"X-Request-Id": "qa-request-id"}
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # When: routing and UUID validation reject malformed external requests
        missing_route = await client.get("/missing?token=secret-value", headers=headers)
        invalid_uuid = await client.get(
            "/qa/uuid/not-a-uuid?token=secret-value", headers=headers
        )

    # Then: neither framework response exposes raw detail or request-sensitive input
    for response, expected_status, expected_code in (
        (missing_route, 404, "not_found"),
        (invalid_uuid, 422, "validation_error"),
    ):
        body = response.json()
        assert response.status_code == expected_status
        assert body["error"]["code"] == expected_code
        assert body["error"]["request_id"] == "qa-request-id"
        assert body["error"]["details"] == {}
        assert "detail" not in body
        assert "secret-value" not in response.text
        assert "not-a-uuid" not in response.text


def test_get_verifier_reuses_app_scoped_jwks_cache_instance() -> None:
    # Given: one application HTTP client and stable Supabase verifier settings
    application = FastAPI()
    http_client = httpx.AsyncClient()
    application.state.http_client = http_client
    request = Request({"type": "http", "headers": [], "app": application})
    settings = Settings(
        supabase_url="https://project.supabase.co",
        supabase_publishable_key="publishable-key",
    )

    try:
        # When: two requests resolve the authentication dependency
        first_verifier = get_verifier(request, settings)
        second_verifier = get_verifier(request, settings)
    finally:
        anyio.run(http_client.aclose)

    # Then: both requests share one verifier/JWKS cache but no user token state
    assert first_verifier is second_verifier
    assert "access_token" not in vars(first_verifier)
