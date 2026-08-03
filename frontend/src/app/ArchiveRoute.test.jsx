import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { ArchiveRoute } from "./ArchiveRoute.jsx";

vi.mock("../features/auth/RequireAuth.jsx", () => ({ RequireAuth: ({ children }) => children }));
vi.mock("../features/auth/ProfileBootstrap.jsx", () => ({ ProfileBootstrap: ({ children }) => children }));
vi.mock("../features/auth/LogoutButton.jsx", () => ({ LogoutButton: () => <button type="button">로그아웃</button> }));
vi.mock("../features/routines/components/RoutineManager.jsx", () => ({ RoutineManager: () => <p>약속 목록</p> }));
vi.mock("../features/routines/components/RoutineBuilder.jsx", () => ({ RoutineBuilder: () => <p>약속 작성</p> }));

describe("ArchiveRoute", () => {
  it("renders the three specification tabs and summary first", () => {
    render(<MemoryRouter initialEntries={["/summary"]}><ArchiveRoute /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "요약" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "주요 메뉴" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "요약" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "약속" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "새 약속" })).toBeInTheDocument();
  });

  it("moves from summary to create without a duplicate navigation", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/summary"]}><ArchiveRoute /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "새 약속 만들기" }));
    expect(screen.getByRole("heading", { name: "새 약속" })).toBeInTheDocument();
    expect(screen.getAllByRole("navigation")).toHaveLength(1);
  });
});
