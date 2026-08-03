import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { RoutineManager } from "./components/RoutineManager.jsx";

const routine_id = "33333333-3333-4333-8333-333333333333";
const routine = {
  id: routine_id,
  goal_category_id: "11111111-1111-4111-8111-111111111111",
  personal_action_id: "22222222-2222-4222-8222-222222222222",
  action_template_id: null,
  action_source: "personal",
  action_name: "Drink water",
  direction: "Drink water after breakfast",
  minimum_text: "One sip",
  normal_text: "One cup",
  modality: "simple_confirm",
  timezone: "Asia/Seoul",
  frequency_per_week: 3,
  trial_started_at: "2026-07-29T00:00:00+09:00",
  trial_ends_at: "2026-08-12T00:00:00+09:00",
  state: "active",
  opportunities: [],
};
const finished_execution = {
  id: "77777777-7777-4777-8777-777777777777",
  routine_id,
  started_at: "2026-07-30T09:15:00+09:00",
  ended_at: "2026-07-30T09:20:00+09:00",
  minimum_completed_at: "2026-07-30T09:16:00+09:00",
  outcome: "continued",
  context: "Kitchen counter",
};
const reading_routine = {
  ...routine,
  id: "44444444-4444-4444-8444-444444444444",
  goal_category_id: "55555555-5555-4555-8555-555555555555",
  direction: "Read before bed",
  minimum_text: "Open the book",
  normal_text: "Read ten pages",
  state: "resting",
};
const archived_routine = {
  ...routine,
  id: "88888888-8888-4888-8888-888888888888",
  direction: "Write one line",
  minimum_text: "Open notes",
  normal_text: "Write a short reflection",
  state: "archived",
};
const body_category = {
  id: routine.goal_category_id,
  category_template_id: 1,
  custom_name: null,
  custom_reason: null,
  state: "active",
};
const reading_category = {
  id: reading_routine.goal_category_id,
  category_template_id: null,
  custom_name: "Reading",
  custom_reason: "Quiet pages",
  state: "resting",
};
const category_templates = [{ id: 1, name: "Body", reason: "A steady base" }];

function render_manager(client_overrides = {}, manager_props = {}) {
  const client = {
    get_category_templates: vi.fn().mockResolvedValue(category_templates),
    list_goal_categories: vi.fn().mockResolvedValue([body_category]),
    list_routines: vi.fn().mockResolvedValue([routine]),
    get_routine: vi.fn().mockResolvedValue(routine),
    update_goal_category_state: vi.fn().mockResolvedValue({ ...body_category, state: "resting" }),
    update_routine: vi.fn().mockResolvedValue({ ...routine, frequency_per_week: 5 }),
    activate_routine: vi.fn().mockResolvedValue({ ...routine, state: "active" }),
    archive_routine: vi.fn().mockResolvedValue({ ...routine, state: "archived" }),
    rest_routine: vi.fn().mockResolvedValue({ ...routine, state: "resting" }),
    restore_routine: vi.fn().mockResolvedValue({ ...routine, state: "active" }),
    start_routine_execution: vi.fn().mockResolvedValue({
      id: "66666666-6666-4666-8666-666666666666",
      routine_id,
      started_at: "2026-07-30T09:00:00+09:00",
      ended_at: null,
      minimum_completed_at: null,
      outcome: null,
      context: null,
    }),
    ...client_overrides,
  };
  const query_client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.spyOn(query_client, "invalidateQueries");
  render(<QueryClientProvider client={query_client}><RoutineManager client={client} {...manager_props} /></QueryClientProvider>);
  return { client, query_client };
}

function expect_routine_queries_invalidated(query_client, expected_call_count) {
  expect(query_client.invalidateQueries).toHaveBeenCalledTimes(expected_call_count);
  expect(query_client.invalidateQueries).toHaveBeenNthCalledWith(expected_call_count - 1, { queryKey: ["routines"], refetchType: "none" });
  expect(query_client.invalidateQueries).toHaveBeenNthCalledWith(expected_call_count, { queryKey: ["routine", routine_id], refetchType: "none" });
}

function create_deferred() {
  let reject_promise;
  let resolve_promise;
  const promise = new Promise((resolve, reject) => {
    reject_promise = reject;
    resolve_promise = resolve;
  });

  return { promise, reject: reject_promise, resolve: resolve_promise };
}

describe("RoutineManager", () => {
  it("summarizes active, resting, and archived promises in the archive evidence panel", async () => {
    render_manager({
      list_routines: vi.fn().mockResolvedValue([routine, reading_routine, archived_routine]),
    });

    const summary_region = await screen.findByRole("region", { name: "기록실 요약" });

    expect(within(summary_region).getByText("지금까지 남긴 약속")).toBeVisible();
    expect(await within(summary_region).findByText("3")).toBeVisible();
    await waitFor(() => expect(within(summary_region).getAllByText("1")).toHaveLength(3));
    expect(within(summary_region).getByText("지금 시작 가능")).toBeVisible();
    expect(within(summary_region).getByText("쉬는 중")).toBeVisible();
    expect(within(summary_region).getByText("보관됨")).toBeVisible();
    expect(within(summary_region).getByText("바로 이어갈 수 있는 약속이 1개 있어요.")).toBeVisible();
  });

  it("keeps the archive evidence panel useful when no promises exist", async () => {
    render_manager({
      list_routines: vi.fn().mockResolvedValue([]),
    });

    const summary_region = await screen.findByRole("region", { name: "기록실 요약" });

    expect(within(summary_region).getAllByText("0")).toHaveLength(4);
    expect(within(summary_region).getByText("쉬는 약속도 기록실에 남아 다시 꺼낼 수 있어요.")).toBeVisible();
  });

  it("shows Korean loading, empty, error, and retry states", async () => {
    const user = userEvent.setup();
    const deferred_routines = create_deferred();
    const list_goal_categories = vi.fn()
      .mockRejectedValueOnce(new Error("category load failed"))
      .mockResolvedValueOnce([]);
    const get_category_templates = vi.fn()
      .mockRejectedValueOnce(new Error("template load failed"))
      .mockResolvedValueOnce([]);
    const list_routines = vi.fn()
      .mockReturnValueOnce(deferred_routines.promise)
      .mockResolvedValueOnce([]);
    render_manager({ get_category_templates, list_goal_categories, list_routines });

    expect(await screen.findByText("분류를 불러오고 있습니다.")).toBeVisible();
    expect(screen.getByText("약속을 불러오고 있습니다.")).toBeVisible();

    deferred_routines.reject(new Error("routine load failed"));
    expect(await screen.findByText("분류 목록을 불러오지 못했습니다.")).toBeVisible();
    expect(screen.getByText("분류 이름을 불러오지 못했습니다.")).toBeVisible();
    expect(await screen.findByText("약속 목록을 불러오지 못했습니다.")).toBeVisible();

    const retry_buttons = screen.getAllByRole("button", { name: "다시 시도" });
    await user.click(retry_buttons[0]);
    await user.click(retry_buttons[1]);
    await user.click(retry_buttons[2]);

    await waitFor(() => expect(list_goal_categories).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(get_category_templates).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("아직 만든 약속이 없습니다.")).toBeVisible();
    expect(list_routines).toHaveBeenCalledTimes(2);
  });

  it("groups promises by category and keeps routine details inside the Promises view", async () => {
    const user = userEvent.setup();
    render_manager({
      list_goal_categories: vi.fn().mockResolvedValue([body_category, reading_category]),
      list_routines: vi.fn().mockResolvedValue([routine, reading_routine]),
      get_routine: vi.fn().mockResolvedValue(reading_routine),
    });

    const body_group = await screen.findByRole("group", { name: /Body/ });
    const reading_group = await screen.findByRole("group", { name: /Reading/ });

    expect(within(body_group).getByRole("button", { name: /Drink water after breakfast/ })).toBeInTheDocument();
    expect(within(body_group).getByText("A steady base / 활성 / 1개 약속")).toBeVisible();
    expect(within(body_group).getByText("활성 / 주 3회")).toBeVisible();
    expect(within(reading_group).getByRole("button", { name: /Read before bed/ })).toBeInTheDocument();
    expect(within(reading_group).getByText("Quiet pages / 휴식 중 / 1개 약속")).toBeVisible();
    expect(within(reading_group).getByText("휴식 중 / 주 3회")).toBeVisible();

    await user.click(within(reading_group).getByRole("button", { name: /Read before bed/ }));

    expect(await screen.findByRole("heading", { name: "약속 상세" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("Read before bed")).toBeInTheDocument();
  });

  it("links routine detail to inline recent records from the routine payload", async () => {
    const user = userEvent.setup();
    render_manager({
      get_routine: vi.fn().mockResolvedValue({ ...routine, executions: [finished_execution] }),
    });

    await user.click(await screen.findByRole("button", { name: /Drink water after breakfast/ }));
    await screen.findByRole("heading", { name: "약속 상세" });

    const recent_records_link = screen.getByRole("link", { name: "최근 기록" });
    expect(recent_records_link).toHaveAttribute("href", "#routine-recent-records");

    const records_region = screen.getByRole("region", { name: "최근 기록" });
    expect(within(records_region).getByRole("link", { name: "2026-07-30 09:15 기록 열기" })).toHaveAttribute(
      "href",
      "#routine-record-77777777-7777-4777-8777-777777777777",
    );
    expect(within(records_region).getByText("계속 실천함 / 최소 약속 지킴")).toBeVisible();
    expect(within(records_region).getByText("Kitchen counter")).toBeVisible();
  });

  it("moves a category through rest, active, and archive states without touching routine activation", async () => {
    const user = userEvent.setup();
    const { client } = render_manager({
      update_goal_category_state: vi.fn()
        .mockResolvedValueOnce({ ...body_category, state: "resting" })
        .mockResolvedValueOnce({ ...body_category, state: "active" })
        .mockResolvedValueOnce({ ...body_category, state: "archived" }),
    });

    const body_group = await screen.findByRole("group", { name: /Body/ });

    await user.click(within(body_group).getByRole("button", { name: "분류 휴식" }));
    await waitFor(() => expect(client.update_goal_category_state).toHaveBeenCalledWith(body_category.id, "resting"));
    await user.click(within(body_group).getByRole("button", { name: "분류 활성화" }));
    await waitFor(() => expect(client.update_goal_category_state).toHaveBeenCalledWith(body_category.id, "active"));
    await user.click(within(body_group).getByRole("button", { name: "분류 보관" }));

    await waitFor(() => expect(client.update_goal_category_state).toHaveBeenCalledWith(body_category.id, "archived"));
    expect(client.archive_routine).not.toHaveBeenCalled();
    expect(client.restore_routine).not.toHaveBeenCalled();
  });

  it("loads detail, edits frequency, archives, and restores a routine", async () => {
    const user = userEvent.setup();
    const { client, query_client } = render_manager();

    await user.click(await screen.findByRole("button", { name: /Drink water after breakfast/ }));
    await screen.findByRole("heading", { name: "약속 상세" });
    await user.clear(screen.getByLabelText("일주일 횟수"));
    await user.type(screen.getByLabelText("일주일 횟수"), "5");
    await user.click(screen.getByRole("button", { name: "변경 저장" }));
    await waitFor(() => expect(client.update_routine).toHaveBeenCalledWith(routine_id, {
      direction: "Drink water after breakfast",
      minimum_text: "One sip",
      normal_text: "One cup",
      frequency_per_week: 5,
    }));
    expect_routine_queries_invalidated(query_client, 2);

    await user.click(screen.getByRole("button", { name: "약속 보관" }));
    await waitFor(() => expect(client.archive_routine).toHaveBeenCalledWith(routine_id));
    expect_routine_queries_invalidated(query_client, 4);
    await user.click(screen.getByRole("button", { name: "약속 복구" }));
    await waitFor(() => expect(client.restore_routine).toHaveBeenCalledWith(routine_id));
    expect_routine_queries_invalidated(query_client, 6);
  });

  it("starts an active routine and blocks conflicting commands after execution opens", async () => {
    const user = userEvent.setup();
    const { client, query_client } = render_manager();

    await user.click(await screen.findByRole("button", { name: /Drink water after breakfast/ }));
    await screen.findByRole("heading", { name: "약속 상세" });

    await user.click(screen.getByRole("button", { name: "지금 작게 시작하기" }));
    await waitFor(() => expect(client.start_routine_execution).toHaveBeenCalledWith(routine_id));
    expect_routine_queries_invalidated(query_client, 2);
    expect(screen.getByText("약속을 시작했습니다. 완료하거나 포기하기 전까지 이 약속은 바꿀 수 없습니다.")).toBeVisible();

    expect(screen.getByRole("button", { name: "변경 저장" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "지금 작게 시작하기" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "약속 쉬기" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "약속 보관" })).toBeDisabled();
    expect(client.rest_routine).not.toHaveBeenCalled();
    expect(client.activate_routine).not.toHaveBeenCalled();
  });

  it("keeps another routine available after an execution starts", async () => {
    const user = userEvent.setup();
    const active_reading_routine = { ...reading_routine, state: "active" };
    render_manager({
      get_routine: vi.fn((selected_id) => Promise.resolve(
        selected_id === routine_id ? routine : active_reading_routine
      )),
      list_goal_categories: vi.fn().mockResolvedValue([body_category, reading_category]),
      list_routines: vi.fn().mockResolvedValue([routine, active_reading_routine]),
    });

    await user.click(await screen.findByRole("button", { name: /Drink water after breakfast/ }));
    await screen.findByDisplayValue("Drink water after breakfast");
    await user.click(screen.getByRole("button", { name: "지금 작게 시작하기" }));
    expect(await screen.findByText("약속을 시작했습니다. 완료하거나 포기하기 전까지 이 약속은 바꿀 수 없습니다.")).toBeVisible();

    await user.click(screen.getByRole("button", { name: /Read before bed/ }));
    await screen.findByDisplayValue("Read before bed");

    expect(screen.queryByText("약속을 시작했습니다. 완료하거나 포기하기 전까지 이 약속은 바꿀 수 없습니다.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "변경 저장" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "지금 작게 시작하기" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "약속 쉬기" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "약속 보관" })).toBeEnabled();
  });

  it("keeps archived routines visibly blocked from starting", async () => {
    const user = userEvent.setup();
    render_manager({
      get_routine: vi.fn().mockResolvedValue({ ...routine, state: "archived" }),
    });

    await user.click(await screen.findByRole("button", { name: /Drink water after breakfast/ }));
    await screen.findByRole("heading", { name: "약속 상세" });

    expect(screen.getByRole("button", { name: "지금 작게 시작하기" })).toBeDisabled();
    expect(screen.getByText("보관된 약속은 시작할 수 없습니다. 복구한 뒤 실행하세요.")).toBeVisible();
    expect(screen.getByRole("button", { name: "약속 복구" })).toBeEnabled();
  });

  it("explains update conflicts and review-required routine edits", async () => {
    const user = userEvent.setup();
    const review_error = Object.assign(new Error("review required"), { error_code: "review_required" });
    const conflict_error = Object.assign(new Error("conflict"), { error_code: "conflict" });
    render_manager({
      update_routine: vi.fn()
        .mockRejectedValueOnce(review_error)
        .mockRejectedValueOnce(conflict_error),
    });

    await user.click(await screen.findByRole("button", { name: /Drink water after breakfast/ }));
    await screen.findByRole("heading", { name: "약속 상세" });

    await user.click(screen.getByRole("button", { name: "변경 저장" }));
    const review_error_status = await screen.findByText("약속을 다시 검토한 뒤 변경을 시도하세요.");
    expect(review_error_status).toHaveAttribute("role", "status");

    await user.click(screen.getByRole("button", { name: "변경 저장" }));
    const conflict_error_status = await screen.findByText("진행 중인 실행을 완료하거나 포기한 뒤 다시 시도하세요.");
    expect(conflict_error_status).toHaveAttribute("role", "status");
  });

  it("hands the unsaved edit draft to the archive review flow when an update needs review", async () => {
    const user = userEvent.setup();
    const on_review_required = vi.fn();
    const review_error = Object.assign(new Error("review required"), { error_code: "review_required" });
    render_manager({ update_routine: vi.fn().mockRejectedValue(review_error) }, { on_review_required });

    await user.click(await screen.findByRole("button", { name: /Drink water after breakfast/ }));
    await screen.findByRole("heading", { name: "약속 상세" });
    await user.clear(screen.getByLabelText("최소 약속"));
    await user.type(screen.getByLabelText("최소 약속"), "Two sips");
    await user.click(screen.getByRole("button", { name: "변경 저장" }));

    await waitFor(() => expect(on_review_required).toHaveBeenCalledWith({
      routine,
      update_values: {
        direction: "Drink water after breakfast",
        minimum_text: "Two sips",
        normal_text: "One cup",
        frequency_per_week: 3,
      },
    }));
  });

  it("explains archive conflicts while keeping edits visible", async () => {
    const user = userEvent.setup();
    const conflict_error = Object.assign(new Error("conflict"), { error_code: "conflict" });
    render_manager({
      archive_routine: vi.fn().mockRejectedValue(conflict_error),
    });

    await user.click(await screen.findByRole("button", { name: /Drink water after breakfast/ }));
    await screen.findByRole("heading", { name: "약속 상세" });
    await user.click(screen.getByRole("button", { name: "약속 보관" }));

    const conflict_error_status = await screen.findByText("진행 중인 실행을 완료하거나 포기한 뒤 다시 시도하세요.");
    expect(conflict_error_status).toHaveAttribute("role", "status");
  });

  it("blocks saving when weekly frequency is higher than the backend limit", async () => {
    const user = userEvent.setup();
    const { client } = render_manager();

    await user.click(await screen.findByRole("button", { name: /Drink water after breakfast/ }));
    await screen.findByRole("heading", { name: "약속 상세" });
    const frequency_input = screen.getByRole("spinbutton", { name: "일주일 횟수" });

    await user.clear(frequency_input);
    await user.type(frequency_input, "8");
    await user.click(screen.getByRole("button", { name: "변경 저장" }));

    expect(client.update_routine).not.toHaveBeenCalled();
    expect(frequency_input).toHaveAttribute("aria-invalid", "true");
    expect(frequency_input).toHaveAccessibleDescription("일주일 횟수는 1회부터 7회 사이여야 합니다.");
    expect(screen.getByText("일주일 횟수는 1회부터 7회 사이여야 합니다.")).toBeVisible();
  });

  it("disables conflicting routine commands while a lifecycle mutation is pending", async () => {
    const user = userEvent.setup();
    const deferred_archive = create_deferred();
    render_manager({
      archive_routine: vi.fn().mockReturnValue(deferred_archive.promise),
    });

    await user.click(await screen.findByRole("button", { name: /Drink water after breakfast/ }));
    await screen.findByRole("heading", { name: "약속 상세" });
    await user.click(screen.getByRole("button", { name: "약속 보관" }));

    expect(screen.getByRole("button", { name: "변경 저장" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "지금 작게 시작하기" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "약속 쉬기" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "약속 보관" })).toBeDisabled();

    deferred_archive.resolve({ ...routine, state: "archived" });
  });
});
