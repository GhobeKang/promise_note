"""Request-scoped identity and correlation context."""

from contextvars import ContextVar
from dataclasses import dataclass
from uuid import uuid4


@dataclass(frozen=True, slots=True)
class RequestContext:
    """Validated request metadata passed to integrations."""

    request_id: str
    access_token: str
    user_id: str
    role: str


_current_context: ContextVar[RequestContext | None] = ContextVar(
    "promise_archive_request_context", default=None
)


def new_request_id() -> str:
    """Create a correlation identifier."""
    return str(uuid4())


def set_request_context(context: RequestContext) -> None:
    """Set context for the current async request."""
    _current_context.set(context)


def get_request_context() -> RequestContext:
    """Get the current request context or fail closed."""
    context = _current_context.get()
    if context is None:
        raise RuntimeError("request context is not set")
    return context
