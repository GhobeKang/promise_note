"""Top-level HTTP routing."""

from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query, Response, status

from promise_archive.api.dependencies import (
    get_data_api,
    get_request_context,
    parse_idempotency_key,
)
from promise_archive.core.request_context import RequestContext
from promise_archive.integrations.supabase_data_api import SupabaseDataApi
from promise_archive.schemas.action import (
    CatalogAction,
    PersonalAction,
    PersonalActionCreate,
)
from promise_archive.schemas.category import (
    CategoryTemplate,
    GoalCategory,
    GoalCategoryCreate,
    GoalCategoryStateUpdate,
)
from promise_archive.schemas.health import HealthResponse
from promise_archive.schemas.profile import ProfileResponse, ProfileUpdate
from promise_archive.services.catalog_service import CatalogService

router = APIRouter()


@router.get("/health", tags=["health"])
async def get_health() -> HealthResponse:
    """Return the unauthenticated service health contract."""
    return HealthResponse()


@router.get("/api/v1/profile", response_model=ProfileResponse, tags=["profile"])
async def get_profile(
    timezone: str = Query(default="Asia/Seoul", min_length=1),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> ProfileResponse:
    """Return the profile."""
    response = await data_api.request(
        "POST",
        "rpc/ensure_profile",
        context,
        json_body={"p_timezone": timezone},
        rpc=True,
    )
    return ProfileResponse.model_validate(response.json()[0])


@router.patch("/api/v1/profile", response_model=ProfileResponse, tags=["profile"])
async def update_profile(
    payload: ProfileUpdate,
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> ProfileResponse:
    """Update the profile timezone."""
    response = await data_api.request(
        "POST",
        "rpc/update_profile_timezone",
        context,
        json_body={"p_timezone": payload.timezone},
        rpc=True,
    )
    return ProfileResponse.model_validate(response.json()[0])


catalog_router = APIRouter(prefix="/api/v1", tags=["catalog"])


def _service(data_api: SupabaseDataApi) -> CatalogService:
    return CatalogService(data_api)


@catalog_router.get("/category-templates", response_model=list[CategoryTemplate])
async def get_category_templates(
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> list[CategoryTemplate]:
    """Return category templates."""
    return await _service(data_api).list_templates(context)


@catalog_router.get("/goal-categories", response_model=list[GoalCategory])
async def get_goal_categories(
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> list[GoalCategory]:
    """Return the current goal categories."""
    return await _service(data_api).list_categories(context)


@catalog_router.post(
    "/goal-categories", response_model=GoalCategory, status_code=status.HTTP_201_CREATED
)
async def create_goal_category(
    payload: GoalCategoryCreate,
    response: Response,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> GoalCategory:
    """Create a goal category."""
    command_id = parse_idempotency_key(idempotency_key)
    response.headers["Idempotency-Key"] = str(command_id)
    return await _service(data_api).create_category(context, payload, command_id)


@catalog_router.patch("/goal-categories/{category_id}", response_model=GoalCategory)
async def update_goal_category(
    category_id: UUID,
    payload: GoalCategoryStateUpdate,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> GoalCategory:
    """Update a goal category state."""
    return await _service(data_api).set_category_state(
        context, category_id, payload.state, parse_idempotency_key(idempotency_key)
    )


@catalog_router.post(
    "/goal-categories/{category_id}/archive", response_model=GoalCategory
)
async def archive_goal_category(
    category_id: UUID,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> GoalCategory:
    """Archive a goal category."""
    return await _service(data_api).set_category_state(
        context, category_id, "archived", parse_idempotency_key(idempotency_key)
    )


@catalog_router.post(
    "/goal-categories/{category_id}/restore", response_model=GoalCategory
)
async def restore_goal_category(
    category_id: UUID,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> GoalCategory:
    """Restore a goal category."""
    return await _service(data_api).set_category_state(
        context, category_id, "active", parse_idempotency_key(idempotency_key)
    )


@catalog_router.get("/actions", response_model=list[CatalogAction])
async def search_actions(
    q: str = Query(default="", max_length=120),
    goal_category_id: UUID | None = None,
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> list[CatalogAction]:
    """Search catalog actions."""
    return await _service(data_api).search_actions(
        context, q.strip(), str(goal_category_id) if goal_category_id else None
    )


@catalog_router.post(
    "/personal-actions",
    response_model=PersonalAction,
    status_code=status.HTTP_201_CREATED,
)
async def create_personal_action(
    payload: PersonalActionCreate,
    response: Response,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    context: RequestContext = Depends(get_request_context),
    data_api: SupabaseDataApi = Depends(get_data_api),
) -> PersonalAction:
    """Create a personal action."""
    command_id = parse_idempotency_key(idempotency_key)
    response.headers["Idempotency-Key"] = str(command_id)
    return await _service(data_api).create_action(context, payload, command_id)
