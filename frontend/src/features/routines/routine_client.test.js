import { beforeEach, describe, expect, it, vi } from "vitest";

const request_with_session_refresh = vi.fn();

vi.mock("../../lib/runtime_config.js", () => ({
  get_runtime_config: () => ({ VITE_FASTAPI_BASE_URL: "https://api.test" }),
}));

vi.mock("../../lib/session_recovery.js", () => ({
  request_with_session_refresh,
  SessionRequestError: class SessionRequestError extends Error {
    constructor(status_code) {
      super("The authenticated request could not be completed.");
      this.status_code = status_code;
    }
  },
}));

vi.mock("../../lib/supabase_client.js", () => ({
  get_supabase_client: () => ({ auth: {} }),
}));

const ok_response = {
  ok: true,
  json: vi.fn().mockResolvedValue({ id: "result" }),
};

describe("routine client lifecycle", () => {
  beforeEach(() => {
    request_with_session_refresh.mockReset();
    ok_response.json.mockClear();
    window.crypto.randomUUID = vi.fn(() => "command-id");
    request_with_session_refresh.mockResolvedValue(ok_response);
  });

  it("posts lifecycle and execution commands to the routine API", async () => {
    const {
      activate_routine,
      archive_routine,
      rest_routine,
      restore_routine,
      start_routine_execution,
    } = await import("./routine_client.js");

    await activate_routine("routine-1");
    await rest_routine("routine-1");
    await archive_routine("routine-1");
    await restore_routine("routine-1");
    await start_routine_execution("routine-1");

    expect(request_with_session_refresh.mock.calls.map((request_call) => request_call[1])).toEqual([
      "https://api.test/api/v1/routines/routine-1/activate",
      "https://api.test/api/v1/routines/routine-1/rest",
      "https://api.test/api/v1/routines/routine-1/archive",
      "https://api.test/api/v1/routines/routine-1/restore",
      "https://api.test/api/v1/routines/routine-1/executions",
    ]);
    expect(request_with_session_refresh.mock.calls.map((request_call) => request_call[2].headers["Idempotency-Key"])).toEqual([
      "command-id",
      "command-id",
      "command-id",
      "command-id",
      "command-id",
    ]);
  });
});
