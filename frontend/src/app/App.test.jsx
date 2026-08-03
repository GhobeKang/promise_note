import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App.jsx";
import { app_router } from "./router.jsx";

async function render_app_route(route_path) {
  await app_router.navigate(route_path);
  render(<App />);
  await screen.findByRole("heading", { name: "약속 기록실" });
}

describe("App", () => {
  it.each(["/", "/missing-route"])("renders the email OTP entry shell at %s", async (route_path) => {
    await render_app_route(route_path);
    expect(screen.getByText("작은 시작을 기록하는 곳")).toBeInTheDocument();
    expect(screen.getByText("이메일로 받은 인증 코드를 입력해 기록실에 들어오세요.")).toBeInTheDocument();
    expect(screen.getByLabelText("이메일 주소")).toHaveAttribute("autocomplete", "email");
    expect(screen.getByRole("button", { name: "인증 코드 보내기" })).toBeDisabled();
  });
});
