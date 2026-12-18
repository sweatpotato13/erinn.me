import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
    AuctionComparison,
    prepareComparisonRows,
} from "@/app/auction/auction-comparison";
import type { AuctionItem, ItemOption } from "@/app/auction/types";
import OptionRenderer from "@/components/option-renderer";

function item(
    name: string,
    options: ItemOption[],
    price = 100,
    quantity = 1
): AuctionItem {
    return {
        listingId: `${name}-${price}-${quantity}`,
        item_name: name,
        item_display_name: name,
        item_count: quantity,
        auction_price_per_unit: price,
        date_auction_expire: "2026-08-21T12:00:00Z",
        item_option: options,
    };
}

function option(
    option_type: string,
    option_value: string | null,
    rest: Omit<ItemOption, "option_type" | "option_value"> = {}
): ItemOption {
    return { option_type, option_value, ...rest };
}

function findRow(items: AuctionItem[], label: string) {
    return prepareComparisonRows(items).find(row => row.label === label)!;
}

describe("prepareComparisonRows", () => {
    it("aligns reordered stats, enchants, and reforges", () => {
        const first = item("첫 매물", [
            option("공격", "10", { option_value2: "20" }),
            option("인챈트", "여명", {
                option_sub_type: "접두",
                option_desc: "최대 대미지 10 증가, 수리비 5% 증가",
            }),
            option("세공 옵션", "볼트 대미지(10레벨:대미지 20% 증가)"),
        ]);
        const second = item("둘째 매물", [
            option("세공 옵션", "볼트 대미지(12레벨:대미지 25% 증가)"),
            option("인챈트", "여명", {
                option_sub_type: "접두",
                option_desc: "수리비 7% 증가, 최대 대미지 15 증가",
            }),
            option("공격", "12", { option_value2: "20" }),
        ]);
        const items = [first, second];

        expect(findRow(items, "공격")).toMatchObject({
            emphasizeDifference: true,
        });
        expect(findRow(items, "접두 · 최대 대미지 증가").values).toEqual([
            expect.objectContaining({ text: "최대 대미지 10 증가" }),
            expect.objectContaining({ text: "최대 대미지 15 증가" }),
        ]);
        expect(findRow(items, "세공 옵션 · 볼트 대미지")).toMatchObject({
            emphasizeDifference: true,
        });
    });

    it("keeps missing, null, and unknown options conservative", () => {
        const first = item("첫 매물", [
            option("세공 옵션", null, { option_desc: null }),
            option("기타", "시즌 2 식별자"),
        ]);
        const second = item("둘째 매물", [option("기타", "시즌 3 식별자")]);
        const rows = prepareComparisonRows([first, second]);
        const reforge = rows.find(row => row.label === "세공 옵션")!;

        expect(reforge.values).toEqual([
            expect.objectContaining({ text: "정보 없음" }),
            null,
        ]);
        const unknownRows = rows.filter(row => row.label === "기타");
        expect(unknownRows).toHaveLength(2);
        expect(unknownRows.every(row => !row.emphasizeDifference)).toBe(true);
    });

    it("emphasizes only comparable signed and ranged numbers", () => {
        const items = [
            item("첫 매물", [
                option("크리티컬", "-1.5"),
                option("특별 개조", "7", { option_sub_type: "R" }),
            ]),
            item("둘째 매물", [
                option("크리티컬", "2.5"),
                option("특별 개조", "7", { option_sub_type: "S" }),
            ]),
        ];

        expect(findRow(items, "크리티컬").emphasizeDifference).toBe(true);
        expect(
            prepareComparisonRows(items)
                .filter(row => row.label.startsWith("특별 개조"))
                .every(row => !row.emphasizeDifference)
        ).toBe(true);
    });

    it("puts defences and dye parts of both listings on one row", () => {
        const color = (part: string, value: string) =>
            option("아이템 색상", value, { option_sub_type: part });
        const items = [
            item("첫 매물", [
                option("방어력", "7"),
                color("파트 A", "30,27,58"),
            ]),
            item("둘째 매물", [
                option("방어력", "24"),
                color("파트 A", "0,0,0"),
            ]),
        ];
        expect(prepareComparisonRows(items)).toEqual([
            expect.objectContaining({
                label: "방어력",
                values: [
                    expect.objectContaining({ text: "7" }),
                    expect.objectContaining({ text: "24" }),
                ],
                emphasizeDifference: true,
            }),
            expect.objectContaining({
                label: "아이템 색상 (파트 A)",
                values: [{ text: "30,27,58" }, { text: "0,0,0" }],
            }),
        ]);
    });

    it("does not mutate source items or option order", () => {
        const items = [
            item("첫 매물", [
                option("밸런스", "10"),
                option("공격", "1", { option_value2: "2" }),
            ]),
        ];
        const before = JSON.parse(JSON.stringify(items)) as AuctionItem[];

        prepareComparisonRows(items);

        expect(items).toEqual(before);
    });

    it("merges duplicate option keys without numeric emphasis", () => {
        const balance = findRow(
            [item("첫 매물", [option("밸런스", "5"), option("밸런스", "10")])],
            "밸런스"
        );

        expect(balance.values[0]).toEqual({ text: "5\n10" });
        expect(balance.emphasizeDifference).toBe(false);
    });
});

describe("OptionRenderer", () => {
    it("omits nullable stat and color values", () => {
        const { container } = render(
            <OptionRenderer
                options={[
                    option("공격", null, { option_value2: null }),
                    option("공격", "10"),
                    option("부상률", "20"),
                    option("내구력", "30"),
                    option("크리티컬", "10"),
                    option("아이템 색상", null, { option_sub_type: "색상 1" }),
                ]}
            />
        );

        expect(container).not.toHaveTextContent(/null|undefined/);
        expect(screen.getByText("공격 10")).toBeInTheDocument();
        expect(screen.getByText("부상률 20")).toBeInTheDocument();
        expect(screen.getByText("내구력 30")).toBeInTheDocument();
        expect(screen.getByText("크리티컬 10")).toBeInTheDocument();
        expect(screen.queryByText(/색상 1/)).not.toBeInTheDocument();
    });
});

describe("AuctionComparison", () => {
    const first = item(
        "첫 매물",
        [option("공격", "10"), option("밸런스", "5")],
        100,
        2
    );
    const second = item("둘째 매물", [option("공격", "20")], 200, 3);

    const props = { notice: null, onRemove: jest.fn(), onClear: jest.fn() };

    it("counts the selection, empties it and explains the limit", async () => {
        const user = userEvent.setup();
        const { rerender } = render(
            <AuctionComparison items={[]} {...props} />
        );
        expect(screen.getByRole("button")).toHaveTextContent("비교 0/4");
        rerender(
            <AuctionComparison
                {...props}
                items={[first]}
                notice="최대 4개까지 비교할 수 있습니다."
            />
        );
        expect(screen.getByRole("alert")).toHaveTextContent("최대 4개");
        expect(screen.getByRole("button", { name: "비교 1/4" })).toBeDisabled();
        await user.click(screen.getByRole("button", { name: "비교 비우기" }));
        expect(props.onClear).toHaveBeenCalledTimes(1);
    });

    it("shows prices first and only differing rows, and restores focus after Escape", async () => {
        const user = userEvent.setup();
        const same = option("크리티컬", "30%");
        render(
            <AuctionComparison
                {...props}
                items={[
                    { ...first, item_option: [...first.item_option!, same] },
                    { ...second, item_option: [...second.item_option!, same] },
                ]}
            />
        );
        const trigger = screen.getByRole("button", { name: "비교 2/4" });
        await user.click(trigger);
        const dialog = screen.getByRole("dialog", { name: "매물 비교 2/4" });
        expect(document.documentElement.style.overflow).toBe("hidden");
        const labels = () =>
            within(dialog)
                .getAllByRole("rowheader")
                .map(header => header.textContent);

        expect(labels()).toEqual(["개당 가격", "공격", "밸런스"]);
        expect(
            within(dialog)
                .getAllByRole("cell")
                .map(cell => cell.textContent)
        ).toEqual([
            "100 Gold (수치 차이 있음)",
            "200 Gold (수치 차이 있음)",
            "10 (수치 차이 있음)",
            "20 (수치 차이 있음)",
            "5",
            "없음",
        ]);
        await user.click(
            within(dialog).getByRole("checkbox", { name: "다른 옵션만 보기" })
        );
        expect(labels()).toEqual(["개당 가격", "공격", "밸런스", "크리티컬"]);
        expect(
            within(dialog).queryByRole("button", { name: /비교에서 빼기/ })
        ).not.toBeInTheDocument();
        await user.keyboard("{Escape}");
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();
        expect(document.documentElement.style.overflow).toBe("");
    });

    it("shows a glitter dye that has only a description", async () => {
        const user = userEvent.setup();
        const glitter = option("아이템 색상", null, {
            option_sub_type: "파트 A",
            option_desc: "(반짝)",
        });
        render(
            <AuctionComparison
                {...props}
                items={[
                    { ...first, item_option: [glitter] },
                    { ...second, item_option: [glitter] },
                ]}
            />
        );
        await user.click(screen.getByRole("button", { name: "비교 2/4" }));
        const dialog = screen.getByRole("dialog");
        expect(
            within(dialog).queryByRole("rowheader", {
                name: "아이템 색상 (파트 A)",
            })
        ).not.toBeInTheDocument();
        await user.click(
            within(dialog).getByRole("checkbox", { name: "다른 옵션만 보기" })
        );
        const row = within(dialog)
            .getByRole("rowheader", { name: "아이템 색상 (파트 A)" })
            .closest("tr")!;
        expect(
            within(row)
                .getAllByRole("cell")
                .map(cell => cell.textContent)
        ).toEqual(["(반짝)", "(반짝)"]);
    });

    it("removes one of three listings without closing", async () => {
        const user = userEvent.setup();
        const third = item("셋째 매물", []);
        render(<AuctionComparison {...props} items={[first, second, third]} />);
        await user.click(screen.getByRole("button", { name: "비교 3/4" }));
        await user.click(
            screen.getByRole("button", {
                name: "매물 2 둘째 매물 비교에서 빼기",
            })
        );
        expect(props.onRemove).toHaveBeenCalledWith(second);
    });

    it("says when two listings do not differ", async () => {
        const user = userEvent.setup();
        render(
            <AuctionComparison
                {...props}
                items={[first, { ...first, listingId: "다른 매물" }]}
            />
        );
        await user.click(screen.getByRole("button", { name: "비교 2/4" }));
        expect(screen.getByText("서로 다른 옵션이 없습니다.")).toBeVisible();
    });

    it("keeps the dialog closed after selection drops below two", async () => {
        const user = userEvent.setup();
        const { rerender } = render(
            <AuctionComparison items={[first, second]} {...props} />
        );

        await user.click(screen.getByRole("button", { name: "비교 2/4" }));
        rerender(<AuctionComparison items={[first]} {...props} />);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

        rerender(<AuctionComparison items={[first, second]} {...props} />);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
});

it.each([
    ["볼트 대미지 22 레벨", true],
    ["볼트 대미지(22레벨:대미지 증가)", false],
])("compares plain levels conservatively against %s", (second, emphasized) => {
    const rows = prepareComparisonRows([
        item("첫 매물", [option("세공 옵션", "볼트 대미지 21 레벨")]),
        item("둘째 매물", [option("세공 옵션", second)]),
    ]);
    const row = rows.find(value => value.label === "세공 옵션 · 볼트 대미지")!;
    expect(row.emphasizeDifference).toBe(emphasized);
    expect(row.values[0]?.text).toContain("21");
    expect(row.values[1]?.text).toContain("22");
});
