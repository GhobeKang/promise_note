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

describe("RoutineManager", () => {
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
    expect(within(reading_group).getByRole("button", { name: /Read before bed/ })).toBeInTheDocument();

    await user.click(within(reading_group).getByRole("button", { name: /Read before bed/ }));

    expect(await screen.findByRole("heading", { name: "Routine detail" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("Read before bed")).toBeInTheDocument();
  });

  it("links routine detail to inline recent records from the routine payload", async () => {
    const user = userEvent.setup();
    render_manager({
      get_routine: vi.fn().mockResolvedValue({ ...routine, executions: [finished_execution] }),
    });

    await user.click(await screen.findByRole("button", { name: /Drink water after breakfast/ }));
    await screen.findByRole("heading", { name: "Routine detail" });

    const recent_records_link = screen.getByRole("link", { name: "Recent records" });
    expect(recent_records_link).toHaveAttribute("href", "#routine-recent-records");

    const records_region = screen.getByRole("region", { name: "Recent records" });
    expect(within(records_region).getByRole("link", { name: "Open record from 2026-07-30 09:15" })).toHaveAttribute(
      "href",
      "#routine-record-77777777-7777-4777-8777-777777777777",
    );
    expect(within(records_region).getByText("continued / minimum kept")).toBeVisible();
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

    await user.click(within(body_group).getByRole("button", { name: "Rest category" }));
    await waitFor(() => expect(client.update_goal_category_state).toHaveBeenCalledWith(body_category.id, "resting"));
    await user.click(within(body_group).getByRole("button", { name: "Activate category" }));
    await waitFor(() => expect(client.update_goal_category_state).toHaveBeenCalledWith(body_category.id, "active"));
    await user.click(within(body_group).getByRole("button", { name: "Archive category" }));

    await waitFor(() => expect(client.update_goal_category_state).toHaveBeenCalledWith(body_category.id, "archived"));
    expect(client.archive_routine).not.toHaveBeenCalled();
    expect(client.restore_routine).not.toHaveBeenCalled();
  });

  it("loads detail, edits frequency, archives, and restores a routine", async () => {
    const user = userEvent.setup();
    const { client, query_client } = render_manager();

    await user.click(await screen.findByRole("button", { name: /Drink water after breakfast/ }));
    await screen.findByRole("heading", { name: "Routine detail" });
    await user.clear(screen.getByLabelText("Frequency per week"));
    await user.type(screen.getByLabelText("Frequency per week"), "5");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(client.update_routine).toHaveBeenCalledWith(routine_id, {
      direction: "Drink water after breakfast",
      minimum_text: "One sip",
      normal_text: "One cup",
      frequency_per_week: 5,
    }));
    expect_routine_queries_invalidated(query_client, 2);

    await user.click(screen.getByRole("button", { name: "Archive routine" }));
    await waitFor(() => expect(client.archive_routine).toHaveBeenCalledWith(routine_id));
    expect_routine_queries_invalidated(query_client, 4);
    await user.click(screen.getByRole("button", { name: "Restore routine" }));
    await waitFor(() => expect(client.restore_routine).toHaveBeenCalledWith(routine_id));
    expect_routine_queries_invalidated(query_client, 6);
  });

  it("starts an active routine and moves it through rest and activation", async () => {
    const user = userEvent.setup();
    const { client, query_client } = render_manager();

    await user.click(await screen.findByRole("button", { name: /Drink water after breakfast/ }));
    await screen.findByRole("heading", { name: "Routine detail" });

    await user.click(screen.getByRole("button", { name: "Start execution" }));
    await waitFor(() => expect(client.start_routine_execution).toHaveBeenCalledWith(routine_id));
    expect_routine_queries_invalidated(query_client, 2);
    expect(screen.getByText("Execution started. Complete or abandon it before changing this routine.")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Rest routine" }));
    await waitFor(() => expect(client.rest_routine).toHaveBeenCalledWith(routine_id));
    expect_routine_queries_invalidated(query_client, 4);
    expect(screen.getByRole("button", { name: "Start execution" })).toBeDisabled();
    expect(screen.getByText("Resting routines cannot be started. Activate this routine before starting a new execution.")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Activate routine" }));
    await waitFor(() => expect(client.activate_routine).toHaveBeenCalledWith(routine_id));
    expect_routine_queries_invalidated(query_client, 6);
    expect(screen.getByRole("button", { name: "Start execution" })).toBeEnabled();
  });

  it("keeps archived routines visibly blocked from starting", async () => {
    const user = userEvent.setup();
    render_manager({
      get_routine: vi.fn().mockResolvedValue({ ...routine, state: "archived" }),
    });

    await user.click(await screen.findByRole("button", { name: /Drink water after breakfast/ }));
    await screen.findByRole("heading", { name: "Routine detail" });

    expect(screen.getByRole("button", { name: "Start execution" })).toBeDisabled();
    expect(screen.getByText("Archived routines cannot be started. Restore this routine before starting a new execution.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Restore routine" })).toBeEnabled();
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
    await screen.findByRole("heading", { name: "Routine detail" });

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    const review_error_status = await screen.findByText("루틴을 다시 검토한 후 변경을 시도하세요.");
    expect(review_error_status).toHaveAttribute("role", "status");

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    const conflict_error_status = await screen.findByText("진행 중인 실행을 완료하거나 포기한 후 다시 시도하세요.");
    expect(conflict_error_status).toHaveAttribute("role", "status");
  });

  it("hands the unsaved edit draft to the archive review flow when an update needs review", async () => {
    const user = userEvent.setup();
    const on_review_required = vi.fn();
    const review_error = Object.assign(new Error("review required"), { error_code: "review_required" });
    render_manager({ update_routine: vi.fn().mockRejectedValue(review_error) }, { on_review_required });

    await user.click(await screen.findByRole("button", { name: /Drink water after breakfast/ }));
    await screen.findByRole("heading", { name: "Routine detail" });
    await user.clear(screen.getByLabelText("Minimum promise"));
    await user.type(screen.getByLabelText("Minimum promise"), "Two sips");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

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
    await screen.findByRole("heading", { name: "Routine detail" });
    await user.click(screen.getByRole("button", { name: "Archive routine" }));

    const conflict_error_status = await screen.findByText("진행 중인 실행을 완료하거나 포기한 후 다시 시도하세요.");
    expect(conflict_error_status).toHaveAttribute("role", "status");
  });

  it("blocks saving when weekly frequency is higher than the backend limit", async () => {
    const user = userEvent.setup();
    const { client } = render_manager();

    await user.click(await screen.findByRole("button", { name: /Drink water after breakfast/ }));
    await screen.findByRole("heading", { name: "Routine detail" });
    const frequency_input = screen.getByRole("spinbutton", { name: "Frequency per week" });

    await user.clear(frequency_input);
    await user.type(frequency_input, "8");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(client.update_routine).not.toHaveBeenCalled();
    expect(frequency_input).toHaveAttribute("aria-invalid", "true");
    expect(frequency_input).toHaveAccessibleDescription("Frequency per week must be between 1 and 7.");
    expect(screen.getByText("Frequency per week must be between 1 and 7.")).toBeVisible();
  });
});
