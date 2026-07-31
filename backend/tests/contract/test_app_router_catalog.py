"""Application router and catalog smoke tests."""

from dataclasses import dataclass

import httpx
import pytest

from promise_archive.api.dependencies import get_data_api, get_request_context
from promise_archive.core.request_context import RequestContext
from promise_archive.main import create_app

type JsonScalar = str | int | float | bool | None
type JsonValue = JsonScalar | dict[str, JsonValue] | list[JsonValue]

USER_ID = "11111111-1111-4111-8111-111111111111"
COMMAND_ID = "22222222-2222-4222-8222-222222222222"
ACCESS_TOKEN = USER_ID.replace("1", "a")
GOAL_CATEGORY_ID = "33333333-3333-4333-8333-333333333333"


@dataclass(frozen=True, slots=True)
class StubResponse:
    payload: JsonValue

    def json(self) -> JsonValue:
        return self.payload


@dataclass(frozen=True, slots=True)
class DataApiCall:
    method: str
    path: str
    query: dict[str, str] | None
    json_body: JsonValue | None
    rpc: bool


class StubDataApi:
    """Record the Supabase boundary for catalog route smoke tests."""

    def __init__(self, responses: list[JsonValue]) -> None:
        self._responses = responses
        self.calls: list[DataApiCall] = []

    async def request(
        self,
        method: str,
        path: str,
        _context: RequestContext,
        *,
        query: dict[str, str] | None = None,
        json_body: JsonValue | None = None,
        rpc: bool = False,
    ) -> StubResponse:
        self.calls.append(DataApiCall(method, path, query, json_body, rpc))
        return StubResponse(self._responses.pop(0))


def _client(fake_data_api: StubDataApi) -> httpx.AsyncClient:
    application = create_app()

    async def request_context_override() -> RequestContext:
        return RequestContext(
            request_id="request-1",
            access_token=ACCESS_TOKEN,
            user_id=USER_ID,
            role="authenticated",
        )

    async def data_api_override() -> StubDataApi:
        return fake_data_api

    application.dependency_overrides[get_request_context] = request_context_override
    application.dependency_overrides[get_data_api] = data_api_override
    return httpx.AsyncClient(
        transport=httpx.ASGITransport(app=application),
        base_url="http://test",
    )


def test_create_app_registers_domain_routes_once() -> None:
    # Given: the production application factory
    application = create_app()

    # When: its OpenAPI contract is inspected
    openapi_paths = application.openapi()["paths"]
    route_keys = [
        (route.path, method)
        for route in application.routes
        for method in getattr(route, "methods", set())
    ]

    # Then: split domain routers are present without duplicate method/path entries
    assert "/api/v1/routines/{routine_id}/executions" in openapi_paths
    assert "/api/v1/profile" in openapi_paths
    assert "/api/v1/executions/{execution_id}" in openapi_paths
    assert "/api/v1/executions/{execution_id}/minimum-complete" in openapi_paths
    assert "/api/v1/executions/{execution_id}/evidence" in openapi_paths
    assert "/api/v1/routines/{routine_id}/review" in openapi_paths
    assert "/api/v1/records" in openapi_paths
    assert len(route_keys) == len(set(route_keys))


@pytest.mark.asyncio
async def test_profile_bootstrap_forwards_the_device_timezone() -> None:
    # Given: the profile RPC returns an authenticated profile
    fake_data_api = StubDataApi(
        [[{"user_id": USER_ID, "timezone": "America/New_York"}]]
    )

    # When: the frontend bootstrap sends its valid IANA timezone
    async with _client(fake_data_api) as client:
        response = await client.get("/api/v1/profile?timezone=America/New_York")

    # Then: the API creates or reads the profile using only that timezone input
    assert response.status_code == 200
    assert response.json()["timezone"] == "America/New_York"
    assert fake_data_api.calls == [
        DataApiCall(
            "POST",
            "rpc/ensure_profile",
            None,
            {"p_timezone": "America/New_York"},
            True,
        )
    ]


@pytest.mark.asyncio
async def test_catalog_returns_templates_and_searches_goal_category_actions() -> None:
    # Given: the catalog RPCs return one template and one action
    fake_data_api = StubDataApi(
        [
            [
                {
                    "id": 1,
                    "name": "Body and health",
                    "reason": "Base health promise",
                    "state": "active",
                    "sort_order": 10,
                }
            ],
            [
                {
                    "source": "template",
                    "action_id": "1",
                    "category_id": 1,
                    "category_slug": "body-health",
                    "action_slug": "walk",
                    "action_name": "Walk",
                    "minimum_text": "Walk for one minute",
                    "normal_text": "Walk for ten minutes",
                    "modality": "timer",
                    "frequency_per_week": 3,
                }
            ],
        ]
    )

    # When: a caller reads templates and searches by selected goal category UUID
    async with _client(fake_data_api) as client:
        templates_response = await client.get("/api/v1/category-templates")
        actions_response = await client.get(
            f"/api/v1/actions?q=walk&goal_category_id={GOAL_CATEGORY_ID}"
        )

    # Then: responses are typed and the SQL RPC receives the UUID text filter
    assert templates_response.status_code == 200
    assert templates_response.json()[0]["sort_order"] == 10
    assert actions_response.status_code == 200
    assert actions_response.json()[0]["action_name"] == "Walk"
    assert fake_data_api.calls == [
        DataApiCall(
            "GET",
            "category_templates",
            {"select": "*", "order": "sort_order"},
            None,
            False,
        ),
        DataApiCall(
            "POST",
            "rpc/search_catalog_actions",
            None,
            {"p_search_query": "walk", "p_category_slug": GOAL_CATEGORY_ID},
            True,
        ),
    ]


@pytest.mark.asyncio
async def test_catalog_create_rejects_missing_idempotency_key() -> None:
    # Given: a valid personal action payload without a command key
    fake_data_api = StubDataApi([])

    # When: the caller creates a personal action without Idempotency-Key
    async with _client(fake_data_api) as client:
        response = await client.post(
            "/api/v1/personal-actions",
            json={
                "category_id": GOAL_CATEGORY_ID,
                "name": "Walk",
                "minimum_text": "Walk for one minute",
                "normal_text": "Walk for ten minutes",
                "modality": "timer",
            },
        )

    # Then: the boundary rejects the unsafe command before upstream work
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "idempotency_required"
    assert fake_data_api.calls == []


@pytest.mark.asyncio
async def test_catalog_creations_echo_the_idempotency_key() -> None:
    # Given: category and personal-action RPC responses
    fake_data_api = StubDataApi(
        [
            {"id": GOAL_CATEGORY_ID, "state": "active"},
            {
                "id": "44444444-4444-4444-8444-444444444444",
                "goal_category_id": GOAL_CATEGORY_ID,
                "name": "Walk",
                "minimum_text": "Walk for one minute",
                "normal_text": "Walk for ten minutes",
                "modality": "timer",
                "frequency_per_week": 3,
            },
        ]
    )

    # When: the caller creates both catalog-owned resources
    async with _client(fake_data_api) as client:
        category_response = await client.post(
            "/api/v1/goal-categories",
            headers={"Idempotency-Key": COMMAND_ID},
            json={"category_template_id": 1},
        )
        action_response = await client.post(
            "/api/v1/personal-actions",
            headers={"Idempotency-Key": COMMAND_ID},
            json={
                "category_id": GOAL_CATEGORY_ID,
                "name": "Walk",
                "minimum_text": "Walk for one minute",
                "normal_text": "Walk for ten minutes",
                "modality": "timer",
            },
        )

    # Then: a retry-safe client receives its command key on both responses
    assert category_response.status_code == 201
    assert category_response.headers["Idempotency-Key"] == COMMAND_ID
    assert action_response.status_code == 201
    assert action_response.headers["Idempotency-Key"] == COMMAND_ID
