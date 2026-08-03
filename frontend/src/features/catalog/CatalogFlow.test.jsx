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

    const category_group = await screen.findByRole("group", { name: "추천 분류" });
    const body_choice = await screen.findByRole("radio", { name: "Body" });
    expect(category_group).toBeInTheDocument();
    await user.click(body_choice);
    expect(body_choice).toBeChecked();
    await user.click(screen.getByRole("button", { name: "이 분류로 계속" }));
    await screen.findByRole("heading", { name: "작은 행동을 고르세요" });

    expect(client.create_goal_category.mock.calls[0][0]).toEqual({ category_template_id: 1 });
    expect(await screen.findByText("가까운 행동이 없습니다. 나만의 행동을 저장할 수 있습니다.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("행동 이름"), "창문 열기");
    await user.type(screen.getByLabelText("가장 작은 실행"), "창문을 연다");
    await user.type(screen.getByLabelText("평소 실행"), "십 분 동안 창문을 열어 둔다");
    await user.click(screen.getByRole("button", { name: "나만의 행동 저장" }));

    await waitFor(() => expect(client.create_personal_action.mock.calls[0][0]).toEqual({
      category_id,
      name: "창문 열기",
      minimum_text: "창문을 연다",
      normal_text: "십 분 동안 창문을 열어 둔다",
      modality: "simple_confirm",
    }));
  });

  it("keeps custom-category text available after a save failure", async () => {
    const user = userEvent.setup();
    const client = render_catalog({ create_goal_category: vi.fn().mockRejectedValue(new Error("offline")) });

    await user.type(await screen.findByLabelText("분류 이름"), "조용한 구석");
    await user.type(screen.getByLabelText("분류를 가까이 두는 이유"), "돌아갈 수 있는 조용한 자리");
    await user.click(screen.getByRole("button", { name: "이 분류 사용" }));

    expect(await screen.findByText("저장하지 못했습니다. 입력한 내용은 그대로 남아 있습니다.")).toBeInTheDocument();
    expect(screen.getByLabelText("분류 이름")).toHaveValue("조용한 구석");
    expect(client.create_goal_category.mock.calls[0][0]).toEqual({
      custom_name: "조용한 구석",
      custom_reason: "돌아갈 수 있는 조용한 자리",
    });
  });

  it("keeps search text and retries when action loading fails", async () => {
    const user = userEvent.setup();
    const search_catalog_actions = vi.fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("still offline"));
    render_catalog({ search_catalog_actions });

    await user.click(await screen.findByRole("radio", { name: "Body" }));
    await user.click(screen.getByRole("button", { name: "이 분류로 계속" }));
    const search_field = await screen.findByLabelText("행동 검색");
    await user.type(search_field, "걷기");

    expect(await screen.findByText("행동을 불러오지 못했습니다. 입력한 검색어는 그대로 남아 있습니다.")).toBeInTheDocument();
    expect(search_field).toHaveValue("걷기");
    await user.click(screen.getByRole("button", { name: "다시 시도" }));

    await waitFor(() => expect(search_catalog_actions).toHaveBeenCalledWith(category_id, "걷기"));
  });

  it("keeps personal-action text available after a save failure", async () => {
    const user = userEvent.setup();
    render_catalog({ create_personal_action: vi.fn().mockRejectedValue(new Error("offline")) });

    await user.click(await screen.findByRole("radio", { name: "Body" }));
    await user.click(screen.getByRole("button", { name: "이 분류로 계속" }));
    await screen.findByText("가까운 행동이 없습니다. 나만의 행동을 저장할 수 있습니다.");
    await user.type(screen.getByLabelText("행동 이름"), "물 마시기");
    await user.type(screen.getByLabelText("가장 작은 실행"), "한 모금 마신다");
    await user.type(screen.getByLabelText("평소 실행"), "컵 한 잔을 천천히 마신다");
    await user.click(screen.getByRole("button", { name: "나만의 행동 저장" }));

    expect(await screen.findByText("나만의 행동을 저장하지 못했습니다. 입력한 내용은 그대로 남아 있습니다.")).toBeInTheDocument();
    expect(screen.getByLabelText("행동 이름")).toHaveValue("물 마시기");
    expect(screen.getByLabelText("가장 작은 실행")).toHaveValue("한 모금 마신다");
    expect(screen.getByLabelText("평소 실행")).toHaveValue("컵 한 잔을 천천히 마신다");
  });
});
