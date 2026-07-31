"""FastAPI application factory."""

from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHttpException
from starlette.responses import Response

from promise_archive.api import router
from promise_archive.api.domain_router import app_router
from promise_archive.api.execution_routes import execution_router
from promise_archive.api.insight_routes import insight_router
from promise_archive.api.router import catalog_router
from promise_archive.config import get_settings
from promise_archive.core.errors import (
    ApiError,
    api_error_handler,
    error_payload,
    http_exception_handler,
    request_id_from_request,
    request_validation_error_handler,
)
from promise_archive.core.lifespan import application_lifespan
from promise_archive.core.request_context import new_request_id


def create_app() -> FastAPI:
    """Build the HTTP application with its public route contract."""
    settings = get_settings()
    application = FastAPI(title=settings.app_name, lifespan=application_lifespan)

    async def handle_api_error(request: Request, error: Exception) -> Response:
        if isinstance(error, ApiError):
            return await api_error_handler(request, error)
        return JSONResponse(
            status_code=500,
            content=error_payload(
                ApiError("internal_error", "The service encountered an error.", 500),
                request_id_from_request(request),
            ),
        )

    application.add_exception_handler(ApiError, handle_api_error)
    application.add_exception_handler(StarletteHttpException, http_exception_handler)
    application.add_exception_handler(
        RequestValidationError, request_validation_error_handler
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://localhost:5173",
            "http://localhost",
            "capacitor://localhost",
        ],
        allow_credentials=True,
        allow_methods=["DELETE", "GET", "OPTIONS", "PATCH", "POST", "PUT"],
        allow_headers=[
            "Authorization",
            "Content-Type",
            "Idempotency-Key",
            "X-Request-Id",
        ],
    )

    @application.middleware("http")
    async def request_id_middleware(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        request.state.request_id = (
            request.headers.get("x-request-id") or new_request_id()
        )
        response = await call_next(request)
        response.headers["x-request-id"] = request.state.request_id
        return response

    application.include_router(router)
    application.include_router(catalog_router)
    application.include_router(app_router)
    application.include_router(execution_router)
    application.include_router(insight_router)
    return application


app = create_app()
