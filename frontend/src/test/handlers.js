import { http, HttpResponse } from "msw";

const api_origin = "http://localhost:8000";
const request_id = "00000000-0000-4000-8000-000000000002";
const profile_response = {
  user_id: "00000000-0000-4000-8000-000000000001",
  timezone: "Asia/Seoul",
};

function error_response(error, status) {
  return HttpResponse.json({ error }, { status });
}

function validation_error_response() {
  return error_response({
    code: "validation_error",
    message: "The request could not be validated.",
    details: {},
    retryable: false,
    request_id,
  }, 422);
}

export const base_handlers = [
  http.get(`${api_origin}/health`, () => HttpResponse.json({ status: "ok" })),
  http.get(`${api_origin}/api/v1/profile`, () => HttpResponse.json(profile_response)),
  http.patch(`${api_origin}/api/v1/profile`, async ({ request }) => {
    let payload;

    try {
      payload = await request.json();
    } catch {
      return validation_error_response();
    }

    if (
      payload === null
      || typeof payload !== "object"
      || !("timezone" in payload)
      || typeof payload.timezone !== "string"
      || payload.timezone.length === 0
    ) {
      return validation_error_response();
    }

    return HttpResponse.json({ ...profile_response, timezone: payload.timezone });
  }),
  http.all(`${api_origin}/error`, () => error_response({
    code: "upstream_unavailable",
    message: "The data service is unavailable.",
    details: {},
    retryable: true,
    request_id,
  }, 502)),
];
