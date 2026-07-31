"""FastAPI dependencies for authenticated Supabase requests."""

from typing import Annotated
from uuid import UUID

import httpx
from fastapi import Depends, Request

from promise_archive.config import Settings, get_settings
from promise_archive.core.errors import ApiError
from promise_archive.core.request_context import RequestContext
from promise_archive.core.security import authenticate_request
from promise_archive.integrations.supabase_data_api import SupabaseDataApi
from promise_archive.integrations.supabase_jwt_verifier import SupabaseJwtVerifier


def _http_client(request: Request) -> httpx.AsyncClient:
    client = getattr(request.app.state, "http_client", None)
    if not isinstance(client, httpx.AsyncClient):
        raise ApiError(
            "upstream_unavailable", "The data service is unavailable.", 503, True
        )
    return client


def get_verifier(
    request: Request, settings: Annotated[Settings, Depends(get_settings)]
) -> SupabaseJwtVerifier:
    """Reuse an app-scoped verifier without retaining a user bearer token."""
    if settings.supabase_url is None or settings.supabase_publishable_key is None:
        raise ApiError(
            "auth_not_configured", "Authentication is unavailable.", 503, True
        )
    http_client = _http_client(request)
    verifier_key = (
        id(http_client),
        str(settings.supabase_url),
        settings.supabase_publishable_key,
        settings.supabase_jwt_issuer or "",
        settings.supabase_jwt_audience,
        settings.supabase_allow_legacy_hs256,
    )
    cached_key = getattr(request.app.state, "supabase_jwt_verifier_key", None)
    cached_verifier = getattr(request.app.state, "supabase_jwt_verifier", None)
    if cached_key == verifier_key and isinstance(cached_verifier, SupabaseJwtVerifier):
        return cached_verifier
    verifier = SupabaseJwtVerifier(
        str(settings.supabase_url),
        settings.supabase_publishable_key,
        http_client,
        issuer=getattr(settings, "supabase_jwt_issuer", None),
        audience=getattr(settings, "supabase_jwt_audience", "authenticated"),
        allow_legacy_hs256=getattr(settings, "supabase_allow_legacy_hs256", False),
    )
    request.app.state.supabase_jwt_verifier_key = verifier_key
    request.app.state.supabase_jwt_verifier = verifier
    return verifier


async def get_request_context(
    request: Request, verifier: Annotated[SupabaseJwtVerifier, Depends(get_verifier)]
) -> RequestContext:
    """Authenticate the current request."""
    return await authenticate_request(request, verifier)


async def get_data_api(
    request: Request, settings: Annotated[Settings, Depends(get_settings)]
) -> SupabaseDataApi:
    """Provide the per-request Data API adapter."""
    if settings.supabase_url is None or settings.supabase_publishable_key is None:
        raise ApiError(
            "data_api_not_configured", "The data service is unavailable.", 503, True
        )
    return SupabaseDataApi(
        str(settings.supabase_url),
        settings.supabase_publishable_key,
        _http_client(request),
    )


def parse_idempotency_key(value: str | None) -> UUID:
    """Parse the required idempotency key as a UUID command identifier."""
    if value is None or not value.strip():
        raise ApiError("idempotency_required", "Idempotency-Key is required.", 422)
    try:
        return UUID(value.strip())
    except ValueError as error:
        raise ApiError(
            "validation_error", "Idempotency-Key must be a UUID.", 422
        ) from error
