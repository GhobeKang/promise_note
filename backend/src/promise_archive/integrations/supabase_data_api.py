"""Per-request Supabase PostgREST forwarding."""

import httpx

from promise_archive.core.errors import ApiError, map_postgrest_error
from promise_archive.core.request_context import RequestContext


class SupabaseDataApi:
    """Small HTTP adapter that never stores a user bearer token globally."""

    def __init__(
        self, supabase_url: str, publishable_key: str, http_client: httpx.AsyncClient
    ) -> None:
        self._endpoint = f"{supabase_url.rstrip('/')}/rest/v1"
        self._publishable_key = publishable_key
        self._http_client = http_client

    async def request(
        self,
        method: str,
        path: str,
        context: RequestContext,
        *,
        query: dict[str, str] | None = None,
        json_body: dict[str, object] | list[object] | None = None,
        rpc: bool = False,
    ) -> httpx.Response:
        """Forward a request with isolated auth and schema headers."""
        headers = {
            "apikey": self._publishable_key,
            "Authorization": f"Bearer {context.access_token}",
            (
                "Content-Profile"
                if method.upper() in {"POST", "PATCH", "PUT", "DELETE"} or rpc
                else "Accept-Profile"
            ): "api",
        }
        try:
            response = await self._http_client.request(
                method,
                f"{self._endpoint}/{path.lstrip('/')}",
                headers=headers,
                params=query,
                json=json_body,
            )
        except httpx.TimeoutException as error:
            raise ApiError(
                "upstream_timeout", "The data service timed out.", 504, True
            ) from error
        except httpx.HTTPError as error:
            raise ApiError(
                "upstream_unavailable", "The data service is unavailable.", 502, True
            ) from error
        if response.is_error:
            try:
                raw_payload = response.json() if response.content else None
            except ValueError:
                raw_payload = None
            payload = (
                {
                    key: value
                    for key, value in raw_payload.items()
                    if isinstance(key, str) and isinstance(value, str)
                }
                if isinstance(raw_payload, dict)
                else None
            )
            raise map_postgrest_error(response.status_code, payload)
        return response
