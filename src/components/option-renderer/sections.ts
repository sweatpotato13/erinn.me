import {
    parseEnchantContext,
    parseEnchantName,
} from "@/lib/auction-option-text";
import { parseReforgeOptionValue } from "@/lib/auction-options";
import {
    compareEnchantEffect,
    enchantDescriptionLines,
    isHarmfulEffect,
    parseEnchantEffect,
} from "@/lib/enchant-effects";
import { findEnchantReference } from "@/lib/enchant-reference";
import type { ItemOption } from "@/types/item-option";

export type Tone =
    "white" | "blue" | "red" | "pink" | "range" | "yellow" | "gray";
type Part = [text: string, tone: Tone];

export interface Line {
    parts: Part[];
    mark?: "dot" | "sub";
    /** Leaves space above, separating one enchant from what precedes it. */
    gap?: boolean;
    /** Shorter text for the compact view. */
    compactText?: string;
}

export interface DyePart {
    name: string;
    /** Absent for glitter dyes, which only have a label. */
    rgb?: string[];
    label?: string;
}

export interface Section {
    title: string;
    lines: Line[];
    dyes?: DyePart[];
}

const line = (text: string, tone: Tone): Line => ({ parts: [[text, tone]] });
const withDetail = (name: string, detail?: string): Line[] => [
    dot([name, "blue"]),
    ...(detail ? [{ ...line(detail, "white"), mark: "sub" as const }] : []),
];
const dot = (...parts: Part[]): Line => ({ parts, mark: "dot" });

/** Hands out options by type; whatever nobody shows ends up in 기타 정보. */
function createReader(options: ItemOption[]) {
    const shown = new Set<ItemOption>();
    const take = (type: string) => {
        const taken = options.filter(option => option.option_type === type);
        taken.forEach(option => shown.add(option));
        return taken;
    };
    return {
        take,
        /** Same as `take`, limited to options that carry a value. */
        values: (type: string) =>
            options.flatMap(option => {
                if (option.option_type !== type || !option.option_value)
                    return [];
                shown.add(option);
                return [{ ...option, option_value: option.option_value }];
            }),
        rest: () =>
            options.filter(
                option =>
                    !shown.has(option) &&
                    (option.option_value ||
                        option.option_value2 ||
                        option.option_desc)
            ),
    };
}
type Reader = ReturnType<typeof createReader>;

// Client order: the API returns these in no useful order.
const STATS: Array<[type: string, separator: string]> = [
    ["공격", "~"],
    ["부상률", "~"],
    ["크리티컬", ""],
    ["밸런스", ""],
    ["방어력", ""],
    ["보호", ""],
    ["마법 방어력", ""],
    ["마법 보호", ""],
    ["내구력", "/"],
    ["숙련", ""],
    ["의장 등급", ""],
    ["크기", ""],
    ["내구도", ""],
];

const ENCHANT_POSITIONS: Record<number, string> = {
    0: "접두",
    1: "접미",
    11: "유물 접두",
    12: "유물 접미",
};

const NO_REFERENCE = line("인챈트 기준 정보를 확인할 수 없습니다.", "gray");

function readEnchant(option: ItemOption) {
    const reference = findEnchantReference(
        option.option_value,
        option.option_sub_type
    );
    const { rank } = parseEnchantContext(
        option.option_value,
        option.option_sub_type
    );
    return {
        reference,
        name: parseEnchantName(option.option_value) ?? "",
        rank: rank ?? reference?.rank,
        position: reference
            ? ENCHANT_POSITIONS[reference.usage]
            : option.option_sub_type,
    };
}

function enchantLines(option: ItemOption): Line[] {
    const { reference, name, rank, position } = readEnchant(option);
    const effects = (option.option_desc ?? "")
        .split(",")
        .map(text => text.trim())
        .filter(Boolean);
    return [
        {
            parts: [
                [`${position ? `[${position}] ` : ""}${name}`, "white"],
                [rank ? ` (랭크 ${rank})` : "", "pink"],
            ],
            gap: true,
        },
        ...(reference ? [] : [NO_REFERENCE]),
        ...effects.map(text => {
            const comparison =
                reference && compareEnchantEffect(text, reference.description);
            const range =
                comparison && parseEnchantEffect(comparison.referenceText);
            return {
                ...dot(
                    [text, isHarmfulEffect(text) ? "red" : "blue"],
                    [range ? ` (${range.min}~${range.max})` : "", "range"]
                ),
                compactText: text.replace(/^.*(?:때|경우)\s+/, ""),
            };
        }),
    ];
}

/** A scroll has no rolls yet, so it lists the reference description itself. */
function scrollLines(option: ItemOption): Line[] {
    const { reference, name, rank, position } = readEnchant(option);
    const details = [position, rank && `랭크 ${rank}`].filter(Boolean);
    const title: Line = {
        ...line(
            details.length > 0 ? `${name} (${details.join(":")})` : name,
            "white"
        ),
        gap: true,
    };
    if (!reference) return [title, NO_REFERENCE];
    if (!reference.description)
        return [title, line("효과 설명을 확인할 수 없습니다.", "gray")];
    // The source brackets drawbacks; a bracket can span lines or be unbalanced.
    let drawback = false;
    return [
        title,
        ...enchantDescriptionLines(reference.description).map(raw => {
            drawback ||= raw.startsWith("[");
            const text = raw.replace(/^\[|\]+$/g, "");
            const tone = drawback || isHarmfulEffect(text) ? "red" : "blue";
            if (raw.endsWith("]")) drawback = false;
            return line(text, tone);
        }),
    ];
}

const COUNTS: Array<[type: string, label: string]> = [
    ["남은 전용 해제 가능 횟수", "남은 전용 해제 가능 횟수"],
    ["남은 거래 횟수", "남은 거래 가능 횟수"],
    ["남은 사용 횟수", "남은 사용 횟수"],
];

/** Plain items have no frames of their own; the client lists these as attributes. */
function plainItemLines({ values }: Reader): Line[] {
    return [
        ...values("에코스톤 등급").map(o =>
            line(`${o.option_value} 등급`, "yellow")
        ),
        ...["토템 효과", "에코스톤 고유 능력"]
            .flatMap(values)
            .map(o =>
                line(
                    `${o.option_sub_type ?? ""} ${o.option_value}`.trim(),
                    "white"
                )
            ),
        ...values("에코스톤 각성 능력").flatMap(o => {
            // "파티 힐링 생명력 회복 20 레벨 \n(50.00 )", amount optional
            const [ability, amount] = o.option_value.split("\n");
            return withDetail(
                ability.trim().replace(/ (\d+) 레벨$/, "($1 레벨)"),
                amount?.replace(/[()]/g, "").trim()
            );
        }),
        ...values("무리아스 유물").map(o => {
            const [effect, maximum] = o.option_value.split(/(?= \(최대 )/);
            return dot([effect, "blue"], [maximum ?? "", "range"]);
        }),
        ...values("품질").map((o): Line => ({
            parts: [
                ["품질 ", "white"],
                [
                    /^[1-5]$/.test(o.option_value)
                        ? "★".repeat(Number(o.option_value))
                        : o.option_value,
                    "yellow",
                ],
            ],
        })),
        ...["사용 효과", "조미료 효과"]
            .flatMap(values)
            .map(o => dot([o.option_value, "blue"])),
        ...values("펫 정보").map(o =>
            line(
                [o.option_sub_type, o.option_value].filter(Boolean).join(" : "),
                "white"
            )
        ),
    ];
}

function attributeLines(reader: Reader): Line[] {
    const { take, values } = reader;
    return [
        ...STATS.flatMap(([type, separator]) =>
            values(type).map(({ option_value, option_value2 }) =>
                line(
                    `${type} ${option_value}${option_value2 ? separator + option_value2 : ""}`,
                    type === "내구력" ? "yellow" : "white"
                )
            )
        ),
        ...values("피어싱 레벨").map(o =>
            dot([
                `피어싱 레벨 ${o.option_value}${o.option_value2 ?? ""}`,
                "blue",
            ])
        ),
        ...values("아이템 보호").map(o =>
            dot([`${o.option_value} 시 아이템 보호`, "blue"])
        ),
        ...plainItemLines(reader),
        ...values("인챈트 종류").flatMap(scrollLines),
        ...COUNTS.flatMap(([type, label]) =>
            values(type).map(o => line(`${label} : ${o.option_value}`, "range"))
        ),
        ...take("전용 해제 거래 보증서 사용 불가").map(o =>
            line(o.option_type, "red")
        ),
    ];
}

function enchantSectionLines({ take, values }: Reader): Line[] {
    return [
        ...values("인챈트").flatMap(enchantLines),
        ...take("인챈트 불가능").map(() => line("인챈트 부여 불가", "gray")),
    ];
}

function upgradeLines({ values }: Reader): Line[] {
    const basic = [
        ...values("일반 개조").map(
            o =>
                `일반 개조(${[o.option_value, o.option_value2].filter(Boolean).join("/")})`
        ),
        ...values("보석 개조").map(() => "보석 강화"),
    ];
    return [
        ...(basic.length > 0 ? [line(basic.join(", "), "white")] : []),
        ...values("장인 개조").flatMap(o => [
            line("장인 개조", "white"),
            ...o.option_value
                .split(",")
                .map(text =>
                    dot([text.trim(), isHarmfulEffect(text) ? "red" : "blue"])
                ),
        ]),
        ...values("특별 개조").map((o): Line => ({
            parts: [
                ["특별 개조 ", "white"],
                [
                    `${o.option_sub_type ?? ""} (${o.option_value}단계)`.trim(),
                    "pink",
                ],
            ],
        })),
    ];
}

function reforgeLines({ values }: Reader): Line[] {
    return [
        ...values("세공 랭크").map(o =>
            line(`${o.option_value} 랭크`, "white")
        ),
        ...values("세공 옵션")
            .sort(
                (a, b) => Number(a.option_sub_type) - Number(b.option_sub_type)
            )
            .flatMap(o => {
                const parsed = parseReforgeOptionValue(o.option_value);
                return parsed
                    ? withDetail(
                          `${parsed.name}(${parsed.level} 레벨)`,
                          parsed.effect
                      )
                    : [dot([o.option_value, "blue"])];
            }),
    ];
}

function ergLines({ values }: Reader): Line[] {
    return values("에르그").map(o => {
        const level = [o.option_value, o.option_value2]
            .filter(Boolean)
            .join("/");
        return line(
            `${o.option_sub_type ? `등급 ${o.option_sub_type} ` : ""}(${level} 레벨)`,
            "pink"
        );
    });
}

function setLines({ values }: Reader): Line[] {
    return values("세트 효과").map(o =>
        dot([
            `${o.option_value}${o.option_value2 ? ` +${o.option_value2}` : ""}`,
            "blue",
        ])
    );
}

function dyeParts({ take }: Reader): DyePart[] {
    return [...take("아이템 색상"), ...take("색상")].flatMap((o): DyePart[] => {
        const name = o.option_sub_type ?? "색상";
        const rgb = o.option_value?.split(",");
        if (rgb?.length === 3) return [{ name, rgb }];
        const label = o.option_value || o.option_desc;
        return label ? [{ name, label }] : [];
    });
}

function otherLines({ rest }: Reader): Line[] {
    return rest().map(o =>
        dot([
            [
                o.option_type,
                o.option_sub_type,
                o.option_value === "true" ? null : o.option_value,
                o.option_value2,
                o.option_desc,
            ]
                .filter(Boolean)
                .join(" "),
            "blue",
        ])
    );
}

/** Whether the compact view shows this line differently. */
export function isCondensable({ mark, compactText, parts }: Line) {
    return (
        mark === "sub" ||
        (compactText !== undefined &&
            compactText !== parts.map(([text]) => text).join(""))
    );
}

/** Groups auction options into the frames of the in-game item tooltip. */
export function buildSections(options: ItemOption[]): Section[] {
    const reader = createReader(options);
    const sections: Section[] = [
        { title: "아이템 속성", lines: attributeLines(reader) },
        { title: "인챈트", lines: enchantSectionLines(reader) },
        { title: "개조", lines: upgradeLines(reader) },
        { title: "세공", lines: reforgeLines(reader) },
        { title: "에르그", lines: ergLines(reader) },
        { title: "세트아이템", lines: setLines(reader) },
    ];
    const dyes = dyeParts(reader);
    // Last reader call: it collects what nothing above has shown.
    const others = otherLines(reader);
    return [
        ...sections,
        { title: "기타 정보", lines: others },
        { title: "아이템 색상", lines: [], dyes },
    ].filter(section => section.lines.length > 0 || section.dyes?.length);
}
