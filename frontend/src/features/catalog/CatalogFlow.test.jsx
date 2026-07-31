import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CatalogFlow } from "./CatalogFlow.jsx";

const category_id = "11111111-1111-4111-8111-111111111111";

function render_catalog(client_overrides = {}) {
  const client = {
    get_category_templates: vi.fn().mockResolvedValue([{ id: 1, name: "Body", reason: "A steady base" }]),
    search_catalog_actions: vi.fn().mockResolvedValue([]),
    create_goal_category: vi.fn().mockResolvedValue({ id: category_id, state: "active" }),
    create_personal_action: vi.fn().mockResolvedValue({}),
    ...client_overrides,
  };
  const test_query_client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={test_query_client}><CatalogFlow client={client} /></QueryClientProvider>);
  return client;
}

describe("CatalogFlow", () => {
  it("creates a template category then offers private action creation when search has no result", async () => {
    const user = userEvent.setup();
    const client = render_catalog();

    await user.click(await screen.findByRole("button", { name: /Body/ }));
    await user.click(screen.getByRole("button", { name: "Continue with this area" }));
    await screen.findByRole("heading", { name: "Choose a small action" });

    expect(client.create_goal_category.mock.calls[0][0]).toEqual({ category_template_id: 1 });
    expect(await screen.findByText("No close match. You can keep a private action instead.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Action"), "Open a window");
    await user.type(screen.getByLabelText("Smallest version"), "Open it");
    await user.type(screen.getByLabelText("Usual version"), "Open it for ten minutes");
    await user.click(screen.getByRole("button", { name: "Save private action" }));

    await waitFor(() => expect(client.create_personal_action.mock.calls[0][0]).toEqual({
      category_id,
      name: "Open a window",
      minimum_text: "Open it",
      normal_text: "Open it for ten minutes",
      modality: "simple_confirm",
    }));
  });

  it("keeps custom-category text available after a save failure", async () => {
    const user = userEvent.setup();
    const client = render_catalog({ create_goal_category: vi.fn().mockRejectedValue(new Error("offline")) });

    await user.type(await screen.findByLabelText("Area name"), "A private corner");
    await user.type(screen.getByLabelText("Why it matters"), "A quiet place to return to");
    await user.click(screen.getByRole("button", { name: "Use this private area" }));

    expect(await screen.findByText(/could not be saved/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Area name")).toHaveValue("A private corner");
    expect(client.create_goal_category.mock.calls[0][0]).toEqual({
      custom_name: "A private corner",
      custom_reason: "A quiet place to return to",
    });
  });
});
