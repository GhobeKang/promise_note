import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { ChoiceCardGroup } from "./ChoiceCardGroup.jsx";

const routine_options = [
  {
    description: "정해진 시간이 없어도 기록할 수 있어요.",
    label: "언제든지",
    value: "free",
  },
  {
    description: "아침이나 저녁처럼 정해 둔 시간 안에서 고릅니다.",
    label: "시간대 안에서",
    value: "time_window",
  },
  {
    description: "다른 행동이 끝난 뒤 이어서 시작합니다.",
    disabled: true,
    label: "다른 행동 뒤에",
    value: "after_action",
  },
];

function render_choice_card_group(props = {}) {
  const on_change = vi.fn();

  render(
    <ChoiceCardGroup
      id="primary-opportunity"
      legend="언제 약속을 지킬까요?"
      name="primary_opportunity_type"
      on_change={on_change}
      options={routine_options}
      selected="free"
      {...props}
    />,
  );

  return { on_change };
}

describe("ChoiceCardGroup", () => {
  it("exposes a fieldset group and Korean radio option names", () => {
    render_choice_card_group();

    const group = screen.getByRole("group", { name: "언제 약속을 지킬까요?" });
    const selected_radio = within(group).getByRole("radio", { name: "언제든지" });
    const unselected_radio = within(group).getByRole("radio", { name: "시간대 안에서" });

    expect(selected_radio).toBeChecked();
    expect(unselected_radio).not.toBeChecked();
  });

  it("calls on_change with the selected value when a card is clicked", async () => {
    const user = userEvent.setup();
    const { on_change } = render_choice_card_group();

    await user.click(screen.getByRole("radio", { name: "시간대 안에서" }));

    expect(on_change).toHaveBeenCalledTimes(1);
    expect(on_change.mock.calls[0][0]).toBe("time_window");
    expect(on_change.mock.calls[0][1]).toMatchObject({ value: "time_window" });
  });

  it("uses native keyboard radio behavior for Space and Arrow selection", async () => {
    const user = userEvent.setup();
    const on_change = vi.fn();

    function StatefulChoiceCardGroup() {
      const [selected, set_selected] = useState("free");

      return (
        <ChoiceCardGroup
          id="primary-opportunity"
          legend="언제 약속을 지킬까요?"
          name="primary_opportunity_type"
          on_change={(value, option, event) => {
            set_selected(value);
            on_change(value, option, event);
          }}
          options={routine_options}
          selected={selected}
        />
      );
    }

    render(<StatefulChoiceCardGroup />);
    const radios = screen.getAllByRole("radio");

    radios[1].focus();
    await user.keyboard("[Space]");

    expect(radios[1]).toBeChecked();
    expect(on_change).toHaveBeenCalledWith("time_window", expect.objectContaining({ value: "time_window" }), expect.anything());

    await user.keyboard("[ArrowUp]");

    expect(radios[0]).toBeChecked();
    expect(on_change).toHaveBeenLastCalledWith("free", expect.objectContaining({ value: "free" }), expect.anything());
  });

  it("does not call onChange for a disabled option", async () => {
    const user = userEvent.setup();
    const { on_change } = render_choice_card_group();
    const disabled_radio = screen.getByRole("radio", { name: "다른 행동 뒤에" });

    await user.click(disabled_radio);

    expect(disabled_radio).toBeDisabled();
    expect(on_change).not.toHaveBeenCalled();
  });

  it("connects group error text through aria-describedby", () => {
    render_choice_card_group({ error: "기록할 시간을 선택해 주세요." });

    const group = screen.getByRole("group", { name: "언제 약속을 지킬까요?" });
    const error_message = screen.getByText("기록할 시간을 선택해 주세요.");

    expect(group).toHaveAttribute("aria-invalid", "true");
    expect(group).toHaveAccessibleDescription("기록할 시간을 선택해 주세요.");
    expect(error_message.id).toBe("primary-opportunity-error");
  });

  it("renders an optional icon without changing the radio name", () => {
    render_choice_card_group({
      options: [
        {
          icon: <span aria-hidden="true">I</span>,
          label: "작게 시작",
          value: "small",
        },
      ],
      selected: "small",
    });

    expect(screen.getByRole("radio", { name: "작게 시작" })).toBeChecked();
  });

  it("renders compact weekday radios with long Korean labels intact", () => {
    render_choice_card_group({
      id: "weekday",
      is_compact_weekday: true,
      legend: "반복할 요일",
      name: "weekday",
      options: [
        { label: "월요일", value: "1" },
        { label: "화요일에도 잊지 않고 이어가기", value: "2" },
      ],
      selected: "2",
    });

    const group = screen.getByRole("group", { name: "반복할 요일" });
    const long_korean_radio = within(group).getByRole("radio", { name: "화요일에도 잊지 않고 이어가기" });

    expect(long_korean_radio).toBeChecked();
    expect(long_korean_radio).toHaveAttribute("value", "2");
  });
});
