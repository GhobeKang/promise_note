import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AuthContext } from "./auth_context.js";
import { LogoutButton } from "./LogoutButton.jsx";

describe("LogoutButton", () => {
  it("opens a native confirmation dialog when local work needs confirmation", () => {
    const show_modal = vi.fn(function show_modal() {
      this.open = true;
    });
    HTMLDialogElement.prototype.showModal = show_modal;
    const auth_value = {
      logout: vi.fn(),
      needs_logout_confirmation: () => true,
    };

    render(
      <AuthContext.Provider value={auth_value}>
        <LogoutButton />
      </AuthContext.Provider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(show_modal).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog", { name: "Discard local work before signing out?" })).toBeInTheDocument();
  });
});
