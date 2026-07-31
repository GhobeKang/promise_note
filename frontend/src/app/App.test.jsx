import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { App } from "./App.jsx";
import { app_router } from "./router.jsx";

async function render_app_route(route_path) {
  await app_router.navigate(route_path);
  render(<App />);
  await screen.findByRole("heading", { name: "Promise Archive" });
}

describe("App", () => {
  it.each(["/", "/missing-route"])(
    "renders the email OTP entry shell at %s",
    async (route_path) => {
      await render_app_route(route_path);

      expect(screen.getAllByRole("main")).toHaveLength(1);
      expect(screen.getByText("A private place for small promises")).toBeInTheDocument();
      expect(screen.getByLabelText("Email address")).toHaveAttribute("autocomplete", "email");
      expect(screen.getByRole("button", { name: "Send a code" })).toBeDisabled();
    },
  );
});
