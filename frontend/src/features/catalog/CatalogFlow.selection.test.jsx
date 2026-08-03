import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CatalogFlow } from "./CatalogFlow.jsx";

const category_id = "11111111-1111-4111-8111-111111111111";

function render_catalog(on_action_selected) {
  const client = {
    get_category_templates: vi.fn().mockResolvedValue([{ id: 1, name: "Body", reason: "A steady base" }]),
    search_catalog_actions: vi.fn().mockResolvedValue([{
      source: "template",
      action_id: "7",
      action_name: "Walk",
      minimum_text: "Walk for one minute",
      normal_text: "Walk for ten minutes",
      modality: "timer",
    }]),
    create_goal_category: vi.fn().mockResolvedValue({ id: category_id, state: "active" }),
    create_personal_action: vi.fn(),
  };
  const test_query_client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={test_query_client}>
      <CatalogFlow client={client} on_action_selected={on_action_selected} />
    </QueryClientProvider>,
  );
  return client;
}

describe("CatalogFlow action selection", () => {
  it("emits the selected category and action for the routine builder", async () => {
    const user = userEvent.setup();
    const on_action_selected = vi.fn();
    render_catalog(on_action_selected);

    expect(await screen.findByText("Body")).toBeInTheDocument();
    expect(screen.getByText("A steady base")).toBeInTheDocument();
    await user.click(await screen.findByRole("radio", { name: "Body" }));
    await user.click(screen.getByRole("button", { name: "이 분류로 계속" }));
    const action_button = await screen.findByRole("button", { name: "Walk 선택" });
    expect(action_button).toHaveAccessibleDescription("Walk for one minute");
    expect(screen.getByText("Walk")).toBeInTheDocument();
    expect(screen.getByText("Walk for ten minutes")).toBeInTheDocument();
    await user.click(action_button);

    await waitFor(() => expect(on_action_selected).toHaveBeenCalledWith({
      goal_category_id: category_id,
      action_source: "template",
      action_id: "7",
      action_name: "Walk",
      goal_category_name: "Body",
      goal_category_reason: "A steady base",
      minimum_text: "Walk for one minute",
      normal_text: "Walk for ten minutes",
      modality: "timer",
    }));
  });
});
