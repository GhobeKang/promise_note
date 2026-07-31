"""Application service for execution records."""

import base64
import binascii
from typing import Final
from uuid import UUID

from promise_archive.core.errors import ApiError
from promise_archive.core.request_context import RequestContext
from promise_archive.integrations.supabase_data_api import SupabaseDataApi
from promise_archive.schemas.record import ExecutionRecord, RecordPage

RECORD_CURSOR_PREFIX: Final = "record_offset:"


def encode_record_cursor(record_offset: int) -> str:
    cursor_text = f"{RECORD_CURSOR_PREFIX}{record_offset}"
    return base64.urlsafe_b64encode(cursor_text.encode()).decode().rstrip("=")


def decode_record_cursor(cursor: str | None) -> int:
    if cursor is None:
        return 0
    padded_cursor = cursor + ("=" * (-len(cursor) % 4))
    try:
        decoded_cursor = base64.urlsafe_b64decode(padded_cursor.encode()).decode()
    except (binascii.Error, UnicodeDecodeError) as error:
        raise ApiError("validation_error", "Records cursor is invalid.", 422) from error
    if not decoded_cursor.startswith(RECORD_CURSOR_PREFIX):
        raise ApiError("validation_error", "Records cursor is invalid.", 422)
    offset_text = decoded_cursor.removeprefix(RECORD_CURSOR_PREFIX)
    if not offset_text.isdecimal():
        raise ApiError("validation_error", "Records cursor is invalid.", 422)
    return int(offset_text)


def _record_payloads(response: object) -> list[dict[str, object]]:
    if not isinstance(response, list):
        return []
    return [item for item in response if isinstance(item, dict)]


def _model_payload(response: object) -> dict[str, object]:
    if isinstance(response, list):
        return _model_payload(response[0]) if response else {}
    return response if isinstance(response, dict) else {}


class RecordService:
    """Call owner-scoped execution record RPCs."""

    def __init__(self, data_api: SupabaseDataApi) -> None:
        self._data_api = data_api

    async def list_records(
        self, context: RequestContext, page_size: int, cursor: str | None
    ) -> RecordPage:
        record_offset = decode_record_cursor(cursor)
        fetch_limit = page_size + 1
        response = await self._data_api.request(
            "POST",
            "rpc/list_execution_records",
            context,
            json_body={
                "record_limit": fetch_limit,
                "record_offset": record_offset,
            },
            rpc=True,
        )
        records = [
            ExecutionRecord.model_validate(item)
            for item in _record_payloads(response.json())
        ]
        visible_records = records[:page_size]
        next_cursor = (
            encode_record_cursor(record_offset + page_size)
            if len(records) > page_size
            else None
        )
        return RecordPage(items=visible_records, next_cursor=next_cursor)

    async def get_record(
        self, context: RequestContext, execution_id: UUID
    ) -> ExecutionRecord:
        response = await self._data_api.request(
            "POST",
            "rpc/get_execution_record",
            context,
            json_body={"execution_id": str(execution_id)},
            rpc=True,
        )
        payload = _model_payload(response.json())
        if not payload:
            raise ApiError("not_found", "The requested record was not found.", 404)
        return ExecutionRecord.model_validate(payload)
