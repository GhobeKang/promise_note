import httpx
import pytest

from promise_archive.main import create_app


@pytest.mark.asyncio
async def test_health_returns_ok_without_authentication() -> None:
    # Given: a new application without authentication configuration
    application = create_app()

    # When: an unauthenticated caller requests health
    transport = httpx.ASGITransport(app=application)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/health")

    # Then: the public health contract is stable
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.asyncio
async def test_lifespan_closes_the_shared_http_client() -> None:
    # Given: a new application
    application = create_app()

    # When: its lifespan completes
    async with application.router.lifespan_context(application):
        shared_client = application.state.http_client

    # Then: the shared client is closed
    assert shared_client.is_closed
