import { render, screen } from "@testing-library/react";
import user_event from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { App } from "./App.jsx";

describe("App", () => {
  it("renders the minimal route shell", () => {
    const user = user_event.setup();

    render(<App />);

    expect(screen.getByRole("heading", { name: "Promise Archive" })).toBeInTheDocument();
    return user.keyboard("{Tab}");
  });
});
