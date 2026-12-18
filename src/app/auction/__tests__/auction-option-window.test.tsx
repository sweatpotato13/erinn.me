import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

import { AuctionConditions } from "../auction-conditions";
import { AuctionOptionAutocomplete } from "../auction-option-autocomplete";
import { AuctionOptionWindow } from "../auction-option-window";

it("selects suggestions with keyboard and pointer without submitting, and respects IME", async () => {
    const submit = jest.fn();
    function Form() {
        const [value, setValue] = useState("");
        return (
            <form
                onSubmit={event => {
                    event.preventDefault();
                    submit();
                }}
            >
                <AuctionOptionAutocomplete
                    label="옵션"
                    name="option"
                    value={value}
                    onChange={setValue}
                    options={[
                        { value: "볼트 대미지", label: "볼트 대미지" },
                        { value: "마법 공격력", label: "마법 공격력" },
                    ]}
                />
                <button>적용</button>
            </form>
        );
    }
    const user = userEvent.setup();
    render(<Form />);
    const input = screen.getByRole("combobox");
    await user.type(input, "볼트");
    await user.keyboard("{ArrowDown}");
    fireEvent.compositionStart(input);
    fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
    expect(input).toHaveValue("볼트");
    expect(submit).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input);
    await user.keyboard("{Enter}");
    expect(input).toHaveValue("볼트 대미지");
    expect(submit).not.toHaveBeenCalled();
    await user.clear(input);
    await user.type(input, "마법");
    await user.click(screen.getByRole("option", { name: "마법 공격력" }));
    expect(input).toHaveValue("마법 공격력");
    expect(input).toHaveFocus();
    await user.clear(input);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    await user.type(input, "기준 밖 수동 옵션");
    await user.tab();
    expect(input).toHaveValue("기준 밖 수동 옵션");
    expect(submit).not.toHaveBeenCalled();
});

function renderWindow(
    props: Partial<React.ComponentProps<typeof AuctionOptionWindow>> = {}
) {
    const onSearch = jest.fn<string | null, [unknown, unknown]>(() => null);
    const onClose = jest.fn();
    render(
        <AuctionOptionWindow
            filters={{}}
            ranges={{}}
            onSearch={onSearch}
            onClose={onClose}
            {...props}
        />
    );
    return { onSearch, onClose, user: userEvent.setup() };
}
const kind = (row: number) =>
    screen.getByRole("combobox", { name: `옵션 ${row} 종류` });
const find = () => screen.getByRole("button", { name: "찾기" });

it("searches several options and a range at once, then closes", async () => {
    const { user, onSearch, onClose } = renderWindow();
    await user.selectOptions(kind(1), "세공");
    await user.type(
        screen.getByRole("combobox", { name: "세공 이름" }),
        "기준 밖 옵션"
    );
    await user.type(screen.getByLabelText("최소 레벨"), "10");
    await user.selectOptions(kind(2), "에르그");
    await user.selectOptions(kind(3), "방어");
    await user.type(screen.getByLabelText("최대"), "24");
    expect(onSearch).not.toHaveBeenCalled();
    await user.click(find());
    expect(onSearch.mock.calls).toEqual([
        [
            {
                reforges: [{ optionName: "기준 밖 옵션", minLevel: 10 }],
                erg: {},
            },
            { defense: { max: 24 } },
        ],
    ]);
    expect(onClose).toHaveBeenCalledTimes(1);
});

it("stops at five rows but keeps every row of a longer search", async () => {
    const { user } = renderWindow();
    for (const [index, label] of [
        "접두 인챈트",
        "접미 인챈트",
        "세공",
        "세공",
        "세공",
    ].entries())
        await user.selectOptions(kind(index + 1), label);
    expect(screen.getAllByRole("group", { name: /^옵션 \d$/ })).toHaveLength(5);
    expect(
        within(kind(1)).getByRole("option", { name: "세공" })
    ).toBeDisabled();
    expect(within(kind(5)).getByRole("option", { name: "세공" })).toBeEnabled();
});

it("keeps all six conditions of an old link", async () => {
    const filters = {
        enchantPrefix: "여명",
        enchantSuffix: "명사수",
        reforges: [1, 2, 3].map(level => ({
            optionName: `옵션 ${level}`,
            minLevel: level,
        })),
        erg: { grade: "S" as const },
    };
    const { user, onSearch } = renderWindow({ filters });
    await user.click(find());
    expect(onSearch).toHaveBeenCalledWith(filters, {});
});

it("offers an enchant of either position only to searches that have one", () => {
    const { unmount } = render(
        <AuctionOptionWindow
            filters={{ enchantName: "여명" }}
            ranges={{}}
            onSearch={jest.fn()}
            onClose={jest.fn()}
        />
    );
    expect(kind(1)).toHaveValue("enchantName");
    unmount();
    renderWindow();
    expect(
        screen.queryByRole("option", { name: "인챈트 (위치 무관)" })
    ).not.toBeInTheDocument();
});

it("explains conflicting targets without searching or losing drafts", async () => {
    const { user, onSearch, onClose } = renderWindow({
        filters: {
            echostone: { color: 1 },
            murias: { effectId: 73020, minLevel: 1 },
        },
    });
    await user.click(find());
    expect(screen.getByRole("alert")).toHaveTextContent(
        "함께 적용할 수 없습니다"
    );
    expect(onSearch).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox", { name: "에코스톤 종류" })).toHaveValue(
        "1"
    );
});

it("stays open with the reason when nothing can be searched yet", async () => {
    const { user, onClose } = renderWindow({
        filters: { erg: {} },
        onSearch: () => "아이템 이름이나 카테고리를 먼저 정해주세요.",
    });
    await user.click(find());
    expect(screen.getByRole("alert")).toHaveTextContent(
        "아이템 이름이나 카테고리를 먼저 정해주세요."
    );
    expect(onClose).not.toHaveBeenCalled();
});

it("restricts innate stats by color and shows awakening suggestions on focus", async () => {
    const { user, onSearch } = renderWindow({
        filters: {
            echostone: {
                color: 1,
                awakening: { optionName: "각성", minLevel: 1 },
                innate: { stat: "strength", minValue: 50 },
            },
        },
    });
    const stat = screen.getByRole("combobox", { name: "고유 능력" });
    const color = screen.getByRole("combobox", { name: "에코스톤 종류" });
    for (const [id, key, label] of [
        ["1", "strength", "체력"],
        ["2", "intelligence", "지력"],
        ["3", "dexterity", "솜씨"],
        ["4", "will", "의지"],
        ["5", "vitals", "생명력, 마나, 스태미나"],
    ]) {
        await user.selectOptions(color, id);
        expect(stat).toHaveValue(key);
        expect(
            Array.from((stat as HTMLSelectElement).options).map(
                option => option.text
            )
        ).toEqual(["선택 안 함", label]);
    }
    await user.selectOptions(color, "");
    expect((stat as HTMLSelectElement).options).toHaveLength(6);
    const awakening = screen.getByRole("combobox", {
        name: "에코스톤 각성 이름",
    });
    await user.clear(awakening);
    expect(
        screen.getByRole("listbox", { name: "에코스톤 각성 이름 제안" })
    ).toBeVisible();
    await user.type(awakening, "보우 마스터리 최대 대미지");
    await user.keyboard("{ArrowDown}{Enter}");
    expect(awakening).toHaveValue("보우 마스터리 최대 대미지");
    expect(onSearch).not.toHaveBeenCalled();
});

it("keeps a saved stat that its colour would not offer", async () => {
    const filters = {
        echostone: { color: 1, innate: { stat: "will" as const, minValue: 5 } },
    };
    const { user, onSearch } = renderWindow({ filters });
    expect(screen.getByRole("combobox", { name: "고유 능력" })).toHaveValue(
        "will"
    );
    await user.selectOptions(kind(3), "방어");
    await user.type(screen.getByLabelText("최대"), "24");
    await user.click(find());
    expect(onSearch).toHaveBeenCalledWith(filters, { defense: { max: 24 } });
});

it("removes one applied condition and keeps the others", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const filters = { totem: { maxdamage: 0, strength: 5 } };
    const ranges = { price: { min: 1_000, max: 2_000 }, defense: { min: 7 } };
    render(<AuctionConditions {...{ filters, ranges, onChange }} />);
    await user.click(
        screen.getByRole("button", { name: /토템:.*체력.*조건 제거/ })
    );
    expect(onChange).toHaveBeenLastCalledWith(
        { totem: { maxdamage: 0 } },
        ranges
    );
    await user.click(
        screen.getByRole("button", {
            name: "개당 가격(Gold): 1,000 이상 2,000 이하 조건 제거",
        })
    );
    expect(onChange).toHaveBeenLastCalledWith(filters, {
        defense: { min: 7 },
    });
    await user.click(screen.getByRole("button", { name: "모두 지우기" }));
    expect(onChange).toHaveBeenLastCalledWith({}, {});
});
