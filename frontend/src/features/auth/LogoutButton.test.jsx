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

    fireEvent.click(screen.getByRole("button", { name: "로그아웃" }));

    expect(show_modal).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog", { name: "이 기기의 작업을 버릴까요?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "계속 작업하기" })).toHaveFocus();
  });

  it("keeps the existing logout action in the styled confirmation dialog", () => {
    HTMLDialogElement.prototype.showModal = vi.fn(function show_modal() {
      this.open = true;
    });
    const auth_value = {
      logout: vi.fn(),
      needs_logout_confirmation: () => true,
    };

    render(
      <AuthContext.Provider value={auth_value}>
        <LogoutButton />
      </AuthContext.Provider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "로그아웃" }));
    fireEvent.click(screen.getByRole("button", { name: "버리고 로그아웃" }));

    expect(auth_value.logout).toHaveBeenCalledTimes(1);
  });
});
