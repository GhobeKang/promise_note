"""Application resource lifetime management."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI


@asynccontextmanager
async def application_lifespan(application: FastAPI) -> AsyncIterator[None]:
    """Create and close the HTTP client shared by application requests."""
    timeout = httpx.Timeout(10.0)
    limits = httpx.Limits(max_connections=20, max_keepalive_connections=10)
    async with httpx.AsyncClient(
        follow_redirects=True,
        limits=limits,
        timeout=timeout,
    ) as http_client:
        application.state.http_client = http_client
        yield
