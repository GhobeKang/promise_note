"""Top-level HTTP routing."""

from fastapi import APIRouter

from promise_archive.schemas.health import HealthResponse

router = APIRouter()


@router.get("/health", tags=["health"])
async def get_health() -> HealthResponse:
    """Return the unauthenticated service health contract."""
    return HealthResponse()
