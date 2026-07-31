"""Application service for the Home snapshot."""

from promise_archive.core.request_context import RequestContext
from promise_archive.integrations.supabase_data_api import SupabaseDataApi
from promise_archive.schemas.home import HomeSnapshot


def _model_payload(response: object) -> dict[str, object]:
    if isinstance(response, list):
        return _model_payload(response[0]) if response else {}
    return response if isinstance(response, dict) else {}


class HomeService:
    """Call the owner-scoped Home read-model RPC."""

    def __init__(self, data_api: SupabaseDataApi) -> None:
        self._data_api = data_api

    async def get_home_snapshot(self, context: RequestContext) -> HomeSnapshot:
        response = await self._data_api.request(
            "POST", "rpc/get_home_snapshot", context, json_body={}, rpc=True
        )
        return HomeSnapshot.model_validate(_model_payload(response.json()))
