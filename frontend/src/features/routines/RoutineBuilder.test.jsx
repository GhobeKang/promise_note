import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Capacitor } from "@capacitor/core";
import { createMemoryRouter, Link, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RoutineBuilder } from "./components/RoutineBuilder.jsx";
import { routine_builder_draft_key } from "./hooks/useRoutineBuilderDraft.js";

const original_is_native_platform = Capacitor.isNativePlatform;
const original_is_plugin_available = Capacitor.isPluginAvailable;
const original_preferences = Capacitor.Plugins.Preferences;
const review_routine_id = "33333333-3333-4333-8333-333333333333";

const selected_action = {
  goal_category_id: "11111111-1111-4111-8111-111111111111",
  action_source: "personal",
  action_id: "22222222-2222-4222-8222-222222222222",
  action_name: "Drink water",
  minimum_text: "One sip",
  normal_text: "One cup",
  frequency_per_week: 3,
  modality: "simple_confirm",
};

const template_action = {
  goal_category_id: "44444444-4444-4444-8444-444444444444",
  source: "template",
  action_id: "42",
  action_name: "Read",
  minimum_text: "Open the book",
  normal_text: "Read ten pages",
  frequency_per_week: 5,
  modality: "one_line",
};

function render_builder(action = selected_action, client_overrides = {}, builder_props = {}) {
  const client = {
    create_routine: vi.fn().mockResolvedValue({ id: "33333333-3333-4333-8333-333333333333", state: "active" }),
    ...client_overrides,
  };
  const query_client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={query_client}>
      <RoutineBuilder client={client} selected_action={action} {...builder_props} />
    </QueryClientProvider>,
  );
  return client;
}

function render_builder_route(action = selected_action, client_overrides = {}) {
  const client = {
    create_routine: vi.fn().mockResolvedValue({ id: "33333333-3333-4333-8333-333333333333", state: "active" }),
    ...client_overrides,
  };
  const query_client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([
    {
      path: "/archive",
      element: (
        <QueryClientProvider client={query_client}>
          <Link to="/exit">Leave builder</Link>
          <RoutineBuilder client={client} enable_navigation_guard selected_action={action} />
        </QueryClientProvider>
      ),
    },
    { path: "/exit", element: <h1>Outside builder</h1> },
  ], { initialEntries: ["/archive"] });
  render(<RouterProvider router={router} />);
  return { client, router };
}

afterEach(() => {
  window.localStorage.clear();
  Capacitor.isNativePlatform = original_is_native_platform;
  Capacitor.isPluginAvailable = original_is_plugin_available;
  Capacitor.Plugins.Preferences = original_preferences;
});

describe("RoutineBuilder", () => {
  it("selects category and action inside step one while keeping direction on back", async () => {
    const user = userEvent.setup();
    const on_created = vi.fn();
    const catalog_client = {
      get_category_templates: vi.fn().mockResolvedValue([{ id: 1, name: "Body", reason: "A steady base" }]),
      search_catalog_actions: vi.fn().mockResolvedValue([{
        source: "template",
        action_id: "7",
        action_name: "Walk",
        minimum_text: "Walk for one minute",
        normal_text: "Walk for ten minutes",
        modality: "timer",
      }]),
      create_goal_category: vi.fn().mockResolvedValue({ id: selected_action.goal_category_id, state: "active" }),
      create_personal_action: vi.fn(),
    };
    render_builder(null, {}, { catalog_client, on_created });

    expect(await screen.findByRole("heading", { name: "Action direction" })).toBeInTheDocument();
    expect(screen.getByLabelText("Direction")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next step" }));
    expect(await screen.findByText("Choose or create an action first.")).toBeInTheDocument();

    await user.click(await screen.findByRole("button", { name: /Body/ }));
    await user.click(screen.getByRole("button", { name: "Continue with this area" }));
    await user.click(await screen.findByRole("button", { name: /Use Walk/ }));
    expect(screen.getByText("A steady base")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next step" }));
    expect(await screen.findByText("Describe when this promise should happen.")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Direction"), "Walk after lunch");
    await user.click(screen.getByRole("button", { name: "Next step" }));
    expect(await screen.findByDisplayValue("Walk for one minute")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Back/ }));

    expect(screen.getByLabelText("Direction")).toHaveValue("Walk after lunch");
    expect(screen.getByText("Walk")).toBeInTheDocument();
    expect(on_created).not.toHaveBeenCalled();
  });

  it("restores a matching routine_builder_draft_v1 draft and removes it after create", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(routine_builder_draft_key, JSON.stringify({
      version: 1,
      values: {
        selected_action,
        direction: "Drink water after breakfast",
        minimum_text: "One careful sip",
        normal_text: "A full cup",
        frequency_per_week: "4",
        primary_opportunity_type: "time_window",
        primary_weekday: "1",
        primary_local_time: "08:00",
        primary_window_minutes: "30",
        alternative_enabled: true,
        alternative_opportunity_type: "context",
        alternative_opportunity_label: "Office",
        alternative_context: "At the desk",
        record_method: "one_line",
      },
    }));
    const client = render_builder();

    expect(await screen.findByDisplayValue("Drink water after breakfast")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next step" }));
    expect(screen.getByDisplayValue("One careful sip")).toBeInTheDocument();
    expect(screen.getByDisplayValue("A full cup")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next step" }));
    expect(screen.getByDisplayValue("4")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Add an alternative opportunity" })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Next step" }));
    expect(screen.getByLabelText("Record method")).toHaveValue("one_line");
    await user.click(screen.getByRole("button", { name: "Create routine" }));

    await waitFor(() => expect(client.create_routine).toHaveBeenCalledWith({
      goal_category_id: selected_action.goal_category_id,
      personal_action_id: selected_action.action_id,
      direction: "Drink water after breakfast",
      minimum_text: "One careful sip",
      normal_text: "A full cup",
      frequency_per_week: 4,
      modality: "one_line",
      primary_opportunity_type: "time_window",
      primary_weekday: 1,
      primary_local_time: "08:00",
      primary_window_minutes: 30,
      alternative_opportunity_type: "context",
      alternative_opportunity_label: "Office",
      alternative_context: "At the desk",
    }));
    expect(window.localStorage.getItem(routine_builder_draft_key)).toBeNull();
  });

  it("drops stale draft versions and validates the selected action before submit", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(routine_builder_draft_key, JSON.stringify({ version: 0, values: { direction: "stale" } }));
    const client = render_builder(null);

    expect(await screen.findByText("Choose an action before creating a routine.")).toBeInTheDocument();
    expect(window.localStorage.getItem(routine_builder_draft_key)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Next step" }));

    expect(await screen.findByText("Choose or create an action first.")).toBeInTheDocument();
    expect(client.create_routine).not.toHaveBeenCalled();
  });

  it("persists ongoing values and creates from the normalized template source", async () => {
    const user = userEvent.setup();
    const client = render_builder(template_action);

    await user.type(await screen.findByLabelText("Direction"), "Read before bed");
    await waitFor(() => {
      const draft = JSON.parse(window.localStorage.getItem(routine_builder_draft_key));
      expect(draft.values.direction).toBe("Read before bed");
    });

    await user.click(screen.getByRole("button", { name: "Next step" }));
    await user.click(screen.getByRole("button", { name: "Next step" }));
    expect(screen.getByLabelText("Frequency per week")).toHaveValue(5);
    await user.click(screen.getByRole("button", { name: "Next step" }));
    expect(screen.getByLabelText("Record method")).toHaveValue("one_line");
    await user.click(screen.getByRole("button", { name: "Create routine" }));

    await waitFor(() => expect(client.create_routine).toHaveBeenCalledWith({
      goal_category_id: template_action.goal_category_id,
      action_template_id: 42,
      direction: "Read before bed",
      minimum_text: "Open the book",
      normal_text: "Read ten pages",
      frequency_per_week: 5,
      modality: "one_line",
      primary_opportunity_type: "free",
    }));
    expect(client.create_routine.mock.calls[0][0]).not.toHaveProperty("personal_action_id");
    expect(window.localStorage.getItem(routine_builder_draft_key)).toBeNull();
  });

  it("uses Capacitor Preferences for native drafts when the plugin is available", async () => {
    const user = userEvent.setup();
    const preferences_store = new Map();
    const preferences = {
      get: vi.fn(({ key }) => Promise.resolve({ value: preferences_store.get(key) ?? null })),
      remove: vi.fn(({ key }) => {
        preferences_store.delete(key);
        return Promise.resolve();
      }),
      set: vi.fn(({ key, value }) => {
        preferences_store.set(key, value);
        return Promise.resolve();
      }),
    };
    Capacitor.isNativePlatform = () => true;
    Capacitor.isPluginAvailable = (plugin_name) => plugin_name === "Preferences";
    Capacitor.Plugins.Preferences = preferences;
    render_builder();

    await user.type(await screen.findByLabelText("Direction"), "Drink water after breakfast");

    await waitFor(() => {
      expect(preferences.set).toHaveBeenCalledWith({
        key: routine_builder_draft_key,
        value: expect.stringContaining("Drink water after breakfast"),
      });
    });
    expect(window.localStorage.getItem(routine_builder_draft_key)).toBe("__capacitor_preferences__");
  });

  it("restores and clears a native Preferences draft after routine creation succeeds", async () => {
    const user = userEvent.setup();
    const stored_draft = JSON.stringify({
      version: 1,
      values: {
        selected_action,
        direction: "Drink water after breakfast",
        minimum_text: "One careful sip",
        normal_text: "A full cup",
        frequency_per_week: "4",
        primary_opportunity_type: "free",
        record_method: "simple_confirm",
      },
    });
    const preferences_store = new Map([[routine_builder_draft_key, stored_draft]]);
    const preferences = {
      get: vi.fn(({ key }) => Promise.resolve({ value: preferences_store.get(key) ?? null })),
      remove: vi.fn(({ key }) => {
        preferences_store.delete(key);
        return Promise.resolve();
      }),
      set: vi.fn(({ key, value }) => {
        preferences_store.set(key, value);
        return Promise.resolve();
      }),
    };
    Capacitor.isNativePlatform = () => true;
    Capacitor.isPluginAvailable = (plugin_name) => plugin_name === "Preferences";
    Capacitor.Plugins.Preferences = preferences;
    window.localStorage.setItem(routine_builder_draft_key, "__capacitor_preferences__");
    const client = render_builder();

    expect(await screen.findByDisplayValue("Drink water after breakfast")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next step" }));
    await user.click(screen.getByRole("button", { name: "Next step" }));
    await user.click(screen.getByRole("button", { name: "Next step" }));
    await user.click(screen.getByRole("button", { name: "Create routine" }));

    await waitFor(() => expect(client.create_routine).toHaveBeenCalledOnce());
    await waitFor(() => expect(preferences.remove).toHaveBeenCalledWith({ key: routine_builder_draft_key }));
    expect(window.localStorage.getItem(routine_builder_draft_key)).toBeNull();
  });

  it("asks before discarding a dirty builder during route navigation", async () => {
    const user = userEvent.setup();
    render_builder_route();

    await user.type(await screen.findByLabelText("Direction"), "Drink water after breakfast");
    await user.click(screen.getByRole("link", { name: "Leave builder" }));

    expect(await screen.findByRole("heading", { name: "Discard routine draft?" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Outside builder" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Stay here" }));
    expect(screen.queryByRole("heading", { name: "Discard routine draft?" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Leave builder" }));
    await user.click(await screen.findByRole("button", { name: "Discard and leave" }));

    expect(await screen.findByRole("heading", { name: "Outside builder" })).toBeInTheDocument();
    expect(window.localStorage.getItem(routine_builder_draft_key)).toBeNull();
  });

  it("blocks browser unload while the builder is dirty", async () => {
    const user = userEvent.setup();
    render_builder_route();

    await user.type(await screen.findByLabelText("Direction"), "Drink water after breakfast");
    const unload_event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload_event);

    expect(unload_event.defaultPrevented).toBe(true);
  });

  it("rejects an invalid weekly frequency above the creation contract", async () => {
    const user = userEvent.setup();
    render_builder({ ...selected_action, frequency_per_week: 8 });

    await user.type(await screen.findByLabelText("Direction"), "Drink water after breakfast");
    await user.click(screen.getByRole("button", { name: "Next step" }));
    await user.click(screen.getByRole("button", { name: "Next step" }));
    await user.click(screen.getByRole("button", { name: "Next step" }));

    expect(await screen.findByText("Use a weekly frequency from 1 to 7.")).toBeInTheDocument();
  });

  it("preserves values for review-required creation and allows editing before retry", async () => {
    const user = userEvent.setup();
    const review_error = Object.assign(new Error("review required"), { error_code: "review_required" });
    const client = render_builder(selected_action, {
      create_routine: vi.fn()
        .mockRejectedValueOnce(review_error)
        .mockResolvedValueOnce({ id: "33333333-3333-4333-8333-333333333333", state: "active" }),
    });

    await user.type(await screen.findByLabelText("Direction"), "Drink water after breakfast");
    await user.click(screen.getByRole("button", { name: "Next step" }));
    await user.clear(screen.getByLabelText("Minimum promise"));
    await user.type(screen.getByLabelText("Minimum promise"), "One careful sip");
    await user.click(screen.getByRole("button", { name: "Next step" }));
    await user.click(screen.getByRole("button", { name: "Next step" }));
    await user.click(screen.getByRole("button", { name: "Create routine" }));

    expect(await screen.findByRole("heading", { name: "Review routine before retry" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("One careful sip")).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Minimum promise"));
    await user.type(screen.getByLabelText("Minimum promise"), "Two careful sips");
    await user.click(screen.getByRole("button", { name: "Next step" }));
    await user.click(screen.getByRole("button", { name: "Next step" }));
    await user.click(screen.getByRole("button", { name: "Create routine" }));

    await waitFor(() => expect(client.create_routine).toHaveBeenCalledTimes(2));
    expect(client.create_routine.mock.calls[1][0]).toMatchObject({
      direction: "Drink water after breakfast",
      minimum_text: "Two careful sips",
      normal_text: "One cup",
    });
  });

  it("opens an edit draft in review mode and sends the retry through its review submitter", async () => {
    const user = userEvent.setup();
    const on_submit = vi.fn().mockResolvedValue({ id: "33333333-3333-4333-8333-333333333333", state: "active" });
    const on_review_completed = vi.fn();
    const create_routine = vi.fn();
    render_builder(null, { create_routine }, {
      on_review_completed,
      review_context: {
        on_submit,
        routine_id: review_routine_id,
        values: {
          selected_action,
          direction: "Drink water after breakfast",
          minimum_text: "One careful sip",
          normal_text: "One cup",
          frequency_per_week: "3",
          primary_opportunity_type: "free",
          record_method: "simple_confirm",
        },
      },
    });

    expect(await screen.findByRole("heading", { name: "Review routine before retry" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("One careful sip")).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Minimum promise"));
    await user.type(screen.getByLabelText("Minimum promise"), "Two careful sips");
    await user.click(screen.getByRole("button", { name: "Next step" }));
    await user.click(screen.getByRole("button", { name: "Next step" }));
    await user.click(screen.getByRole("button", { name: "Create routine" }));

    await waitFor(() => expect(on_submit).toHaveBeenCalledWith(expect.objectContaining({
      direction: "Drink water after breakfast",
      minimum_text: "Two careful sips",
    })));
    expect(create_routine).not.toHaveBeenCalled();
    expect(on_review_completed).toHaveBeenCalledOnce();
  });

  it("drops a restored draft with an unknown action source", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(routine_builder_draft_key, JSON.stringify({
      version: 1,
      values: {
        selected_action: { ...selected_action, action_source: "external_catalog" },
        direction: "stale direction",
      },
    }));
    const client = render_builder(null);

    expect(await screen.findByText("Choose an action before creating a routine.")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("stale direction")).not.toBeInTheDocument();
    expect(window.localStorage.getItem(routine_builder_draft_key)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Next step" }));

    expect(await screen.findByText("Choose or create an action first.")).toBeInTheDocument();
    expect(client.create_routine).not.toHaveBeenCalled();
  });

  it("drops a restored template action draft when the action id is not a positive integer id", async () => {
    window.localStorage.setItem(routine_builder_draft_key, JSON.stringify({
      version: 1,
      values: {
        selected_action: { ...template_action, action_id: "42.0" },
        direction: "stale template direction",
      },
    }));
    render_builder(null);

    expect(await screen.findByText("Choose an action before creating a routine.")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("stale template direction")).not.toBeInTheDocument();
    expect(window.localStorage.getItem(routine_builder_draft_key)).toBeNull();
  });

  it("drops a restored personal action draft when the action id is not a UUID", async () => {
    window.localStorage.setItem(routine_builder_draft_key, JSON.stringify({
      version: 1,
      values: {
        selected_action: { ...selected_action, action_id: "personal-action-123" },
        direction: "stale personal direction",
      },
    }));
    render_builder(null);

    expect(await screen.findByText("Choose an action before creating a routine.")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("stale personal direction")).not.toBeInTheDocument();
    expect(window.localStorage.getItem(routine_builder_draft_key)).toBeNull();
  });
});
