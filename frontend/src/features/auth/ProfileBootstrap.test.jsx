import { render, screen, waitForElementToBeRemoved, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { get_profile } from "../../lib/profile_client.js";
import { ProfileBootstrap } from "./ProfileBootstrap.jsx";

vi.mock("../../lib/profile_client.js", () => ({
  get_profile: vi.fn(),
}));

vi.mock("../../lib/supabase_client.js", () => ({
  get_supabase_client: vi.fn(() => ({ auth: "test-client" })),
}));

describe("ProfileBootstrap", () => {
  beforeEach(() => {
    get_profile.mockReset();
  });

  it("exposes a Korean page heading while announcing the default loading state", () => {
    get_profile.mockReturnValue(new Promise(() => {}));

    render(<ProfileBootstrap><div>준비됨</div></ProfileBootstrap>);

    const fallback_main = screen.getByRole("main", { name: "나의 기록실" });
    expect(within(fallback_main).getByRole("heading", { level: 1, name: "나의 기록실" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("프로필을 확인하고 있습니다.");
  });

  it("keeps custom alert semantics with a heading inside the fallback main", async () => {
    let reject_profile;
    get_profile.mockReturnValue(new Promise((_, reject) => {
      reject_profile = reject;
    }));

    render(
      <ProfileBootstrap
        error_fallback={(
          <main aria-label="나의 기록실">
            <h1>나의 기록실</h1>
            <p role="alert">프로필을 불러오지 못했습니다. 다시 시도해 주세요.</p>
          </main>
        )}
      >
        <div>준비됨</div>
      </ProfileBootstrap>,
    );

    expect(screen.getByRole("status")).toHaveTextContent("프로필을 확인하고 있습니다.");

    reject_profile(new Error("profile failed"));

    await waitForElementToBeRemoved(() => screen.queryByRole("status"));

    const fallback_main = screen.getByRole("main", { name: "나의 기록실" });
    expect(within(fallback_main).getByRole("heading", { level: 1, name: "나의 기록실" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("프로필을 불러오지 못했습니다. 다시 시도해 주세요.");
  });

  it("lets a custom profile error fallback retry the profile request", async () => {
    const user = userEvent.setup();
    get_profile
      .mockRejectedValueOnce(new Error("profile failed"))
      .mockResolvedValueOnce({});

    render(
      <ProfileBootstrap
        error_fallback={({ on_retry }) => (
          <main aria-label="나의 기록실">
            <h1>나의 기록실</h1>
            <p role="alert">프로필을 불러오지 못했습니다. 다시 시도해 주세요.</p>
            <button onClick={on_retry} type="button">다시 시도</button>
          </main>
        )}
        supabase_client={{ auth: "stable-test-client" }}
      >
        <div>준비됨</div>
      </ProfileBootstrap>,
    );

    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "다시 시도" }));

    expect(await screen.findByText("준비됨")).toBeInTheDocument();
    expect(get_profile).toHaveBeenCalledTimes(2);
  });
});
