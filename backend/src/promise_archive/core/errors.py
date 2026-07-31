"""Stable, redacted HTTP errors for the API boundary."""

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Final
from uuid import UUID

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHttpException


@dataclass(frozen=True, slots=True)
class ApiError(Exception):
    """An error safe to expose to API callers."""

    code: str
    message: str
    status_code: int
    retryable: bool = False
    details: dict[str, str] | None = None


KNOWN_POSTGREST_ERRORS: Final[dict[str, tuple[str, int]]] = {
    "active_execution_exists": ("conflict", 409),
    "category not found": ("not_found", 404),
    "category template/custom xor required": ("validation_error", 422),
    "command receipt required": ("idempotency_required", 422),
    "command replay conflict": ("conflict", 409),
    "custom category reason required": ("validation_error", 422),
    "duplicate personal action conflicts": ("conflict", 409),
    "evidence_not_found": ("not_found", 404),
    "execution_not_found": ("not_found", 404),
    "idempotency_conflict": ("conflict", 409),
    "invalid category state": ("validation_error", 422),
    "invalid timezone": ("invalid_timezone", 422),
    "invalid_state_transition": ("validation_error", 422),
    "invalid_timezone": ("invalid_timezone", 422),
    "open execution blocks category archive": ("conflict", 409),
    "open execution blocks category state transition": ("conflict", 409),
    "photo_object_not_found": ("not_found", 404),
    "photo_requires_reservation": ("validation_error", 422),
    "profile_not_found": ("not_found", 404),
    "review_required": ("review_required", 409),
    "review_not_due": ("review_not_due", 409),
    "routine_not_found": ("not_found", 404),
    "timezone must not be blank": ("validation_error", 422),
}

POSTGREST_ERROR_MESSAGES: Final[dict[str, str]] = {
    "review_required": "Routine review is required before behavioral edits.",
}

HTTP_STATUS_ERRORS: Final[dict[int, tuple[str, str]]] = {
    401: ("authentication_required", "Authentication is required."),
    403: ("forbidden", "Insufficient permissions."),
    404: ("not_found", "The requested resource was not found."),
    409: ("conflict", "The requested operation could not be completed."),
    422: ("validation_error", "The request could not be validated."),
    429: ("rate_limited", "Too many requests. Please try again later."),
}


def request_id_from_request(request: Request) -> str:
    """Return the middleware-assigned request identifier."""
    value = getattr(request.state, "request_id", None)
    return value if isinstance(value, str) else "unknown"


def error_payload(error: ApiError, request_id: str) -> dict[str, dict[str, object]]:
    """Build the public redacted error envelope."""
    return {
        "error": {
            "code": error.code,
            "message": error.message,
            "details": {
                key: redact_text(value) for key, value in (error.details or {}).items()
            },
            "retryable": error.retryable,
            "request_id": request_id,
        }
    }


async def api_error_handler(request: Request, error: ApiError) -> JSONResponse:
    """Render a typed API error."""
    return JSONResponse(
        status_code=error.status_code,
        content=error_payload(error, request_id_from_request(request)),
    )


async def http_exception_handler(request: Request, error: Exception) -> JSONResponse:
    """Render framework HTTP exceptions through the public error contract."""
    if not isinstance(error, StarletteHttpException):
        return JSONResponse(
            status_code=500,
            content=error_payload(
                ApiError("internal_error", "The service encountered an error.", 500),
                request_id_from_request(request),
            ),
        )
    code, message = HTTP_STATUS_ERRORS.get(
        error.status_code, ("request_failed", "The request could not be completed.")
    )
    return JSONResponse(
        status_code=error.status_code,
        content=error_payload(
            ApiError(code, message, error.status_code), request_id_from_request(request)
        ),
    )


async def request_validation_error_handler(
    request: Request, error: Exception
) -> JSONResponse:
    """Redact validation diagnostics behind the stable 422 envelope."""
    del error
    return JSONResponse(
        status_code=422,
        content=error_payload(
            ApiError("validation_error", "The request could not be validated.", 422),
            request_id_from_request(request),
        ),
    )


def map_postgrest_error(
    status_code: int, payload: Mapping[str, str] | None
) -> ApiError:
    """Map only allowlisted PostgREST function identifiers."""
    identifier = ""
    if payload is not None:
        raw = payload.get("message") or payload.get("code") or payload.get("hint")
        if raw is not None:
            identifier = raw.split(":", maxsplit=1)[0].strip().lower()
    known = KNOWN_POSTGREST_ERRORS.get(identifier)
    if known is not None:
        code, mapped_status = known
        return ApiError(
            code,
            POSTGREST_ERROR_MESSAGES.get(
                identifier, "The requested operation could not be completed."
            ),
            mapped_status,
        )
    retryable = status_code in {408, 429, 500, 502, 503, 504}
    return ApiError(
        "upstream_unavailable", "The data service is unavailable.", 502, retryable
    )


def redact_text(value: str) -> str:
    """Redact tokens, emails, keys, and signed URLs from diagnostics."""
    lowered = value.lower()
    if (
        "bearer " in lowered
        or "token" in lowered
        or "secret" in lowered
        or "key=" in lowered
    ):
        return "[redacted]"
    if "@" in value:
        return "[redacted]"
    if "signature=" in lowered or "token=" in lowered or "sig=" in lowered:
        return "[redacted]"
    return value


def is_uuid(value: str) -> bool:
    """Return whether a request identifier is a UUID."""
    try:
        UUID(value)
    except ValueError:
        return False
    return True
