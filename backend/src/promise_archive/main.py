"""FastAPI application factory."""

from fastapi import FastAPI

from promise_archive.api import router
from promise_archive.config import get_settings
from promise_archive.core.lifespan import application_lifespan


def create_app() -> FastAPI:
    """Build the HTTP application with its public route contract."""
    settings = get_settings()
    application = FastAPI(title=settings.app_name, lifespan=application_lifespan)
    application.include_router(router)
    return application


app = create_app()
