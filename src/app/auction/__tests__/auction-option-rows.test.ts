import type { AuctionOptionFilters } from "@/lib/auction-options";

import {
    EMPTY_ROW,
    type OptionRow,
    parseOptionRows,
    toOptionRows,
} from "../auction-option-rows";

const row = (kind: OptionRow["kind"], name = "", min = "", max = "") => ({
    kind,
    name,
    min,
    max,
});

it.each([
    ["enchants", { enchantPrefix: "여명", enchantSuffix: "명사수" }],
    ["an enchant of either position", { enchantName: "여명" }],
    [
        "three reforges",
        {
            reforges: [
                { optionName: "첫 옵션", minLevel: 1 },
                { optionName: "둘째 옵션", minLevel: 2 },
                { optionName: "셋째 옵션", minLevel: 30 },
            ],
        },
    ],
    ["any erg", { erg: {} }],
    ["an erg grade and level", { erg: { grade: "S", minLevel: 40 } }],
    [
        "a whole echostone",
        {
            echostone: {
                color: 1,
                minGrade: 30,
                awakening: { optionName: "각성", minLevel: 17 },
                innate: { stat: "strength", minValue: 0 },
            },
        },
    ],
    ["a relic", { murias: { effectId: 73020, minLevel: 10 } }],
    ["a zero totem stat", { totem: { maxdamage: 0, strength: 5 } }],
] as Array<[string, AuctionOptionFilters]>)(
    "keeps %s through the window",
    (_name, filters) => {
        const ranges = { price: { min: 100 }, defense: { min: 7, max: 24 } };
        expect(parseOptionRows(toOptionRows(filters, ranges))).toEqual({
            filters,
            ranges,
        });
    }
);

it("ignores blank rows and closes the gaps between reforges", () => {
    expect(
        parseOptionRows([
            row("reforge"),
            EMPTY_ROW,
            row("price"),
            row("enchantPrefix", " "),
            row("reforge", "볼트 대미지", "10"),
        ])
    ).toEqual({
        filters: { reforges: [{ optionName: "볼트 대미지", minLevel: 10 }] },
        ranges: {},
    });
});

it.each([
    [
        [row("reforge", "볼트 대미지")],
        "세공 옵션 이름과 최소 레벨을 함께 입력해주세요.",
    ],
    [
        [row("totem", "strength")],
        "토템 능력치와 최소 수치를 함께 입력해주세요.",
    ],
    [
        [row("totem", "strength", "0"), row("totem", "strength", "5")],
        "토템 능력치 '체력'가 중복 선택되었습니다.",
    ],
    [
        [row("echoColor", "1"), row("murias", "73020", "1")],
        "무리아스 유물·에코스톤·토템 조건은 함께 적용할 수 없습니다. 한 종류만 선택해주세요.",
    ],
    [[row("price", "", "0")], "범위는 1 이상의 정수로 입력해주세요."],
    [[row("price", "", "1.5")], "범위는 1 이상의 정수로 입력해주세요."],
    [[row("price", "", "1e3")], "범위는 1 이상의 정수로 입력해주세요."],
    [[row("price", "", "", "-1")], "범위는 1 이상의 정수로 입력해주세요."],
    [[row("price", "", "200", "100")], "최소값은 최대값보다 클 수 없습니다."],
])("explains why rows cannot be searched", (rows, error) => {
    expect(parseOptionRows(rows)).toEqual({ error });
});
