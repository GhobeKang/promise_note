"""Authentication boundary helpers."""

from fastapi import Request

from promise_archive.core.errors import ApiError
from promise_archive.core.request_context import (
    RequestContext,
    new_request_id,
    set_request_context,
)
from promise_archive.integrations.supabase_jwt_verifier import SupabaseJwtVerifier


def bearer_token(request: Request) -> str:
    """Extract a bearer token."""
    authorization = request.headers.get("authorization", "")
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise ApiError("authentication_required", "Authentication is required.", 401)
    return token.strip()


async def authenticate_request(
    request: Request, verifier: SupabaseJwtVerifier
) -> RequestContext:
    """Verify and store the current request identity."""
    verified = await verifier.verify(bearer_token(request))
    request_id = getattr(request.state, "request_id", None)
    context = RequestContext(
        request_id if isinstance(request_id, str) else new_request_id(),
        verified.access_token,
        verified.subject,
        verified.role,
    )
    set_request_context(context)
    return context
