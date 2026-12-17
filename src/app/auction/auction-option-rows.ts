import {
    AUCTION_RANGE_LABELS,
    type AuctionRangeKey,
    type AuctionRanges,
} from "@/lib/auction-market";
import {
    type AuctionOptionFilters,
    ECHO_INNATE_STAT_BY_COLOR,
    parseAuctionOptionFilterQuery,
} from "@/lib/auction-options";
import { TOTEM_STATS } from "@/lib/totems";

/** As in the game, one search combines at most five options. */
export const MAX_OPTION_ROWS = 5;
const MAX_REFORGES = 3;

/** Conditions the server checks on every listing, so they need a new search. */
export const SEARCH_KINDS = {
    enchantPrefix: "접두 인챈트",
    enchantSuffix: "접미 인챈트",
    enchantName: "인챈트 (위치 무관)",
    reforge: "세공",
    erg: "에르그",
    echoColor: "에코스톤 종류",
    echoGrade: "에코스톤 등급",
    echoAwakening: "에코스톤 각성",
    echoInnate: "에코스톤 고유 능력",
    murias: "무리아스의 유물",
    totem: "토템",
} as const;
export type SearchKind = keyof typeof SEARCH_KINDS;
export type OptionKind = SearchKind | AuctionRangeKey;

/** One condition as typed: what it is, its name or choice, and its bounds. */
export type OptionRow = {
    kind: OptionKind | "";
    name: string;
    min: string;
    max: string;
};
export const EMPTY_ROW: OptionRow = { kind: "", name: "", min: "", max: "" };

export function isRangeKind(kind: string): kind is AuctionRangeKey {
    return Object.hasOwn(AUCTION_RANGE_LABELS, kind);
}

/** Every kind fits one row, except up to three reforges and any totem stat. */
export function isKindTaken(
    rows: OptionRow[],
    index: number,
    kind: OptionKind
) {
    const others = rows.filter(
        (row, other) => other !== index && row.kind === kind
    ).length;
    if (kind === "totem") return false;
    return others >= (kind === "reforge" ? MAX_REFORGES : 1);
}

export function toOptionRows(
    filters: AuctionOptionFilters,
    ranges: AuctionRanges
): OptionRow[] {
    const rows: OptionRow[] = [];
    const add = (kind: OptionKind, name = "", min?: number, max?: number) =>
        rows.push({
            kind,
            name,
            min: String(min ?? ""),
            max: String(max ?? ""),
        });
    const { erg, echostone, murias } = filters;
    for (const kind of [
        "enchantPrefix",
        "enchantSuffix",
        "enchantName",
    ] as const)
        if (filters[kind]) add(kind, filters[kind]);
    filters.reforges?.forEach(row =>
        add("reforge", row.optionName, row.minLevel)
    );
    if (erg) add("erg", erg.grade, erg.minLevel);
    if (echostone?.color) add("echoColor", String(echostone.color));
    if (echostone?.minGrade) add("echoGrade", "", echostone.minGrade);
    if (echostone?.awakening)
        add(
            "echoAwakening",
            echostone.awakening.optionName,
            echostone.awakening.minLevel
        );
    if (echostone?.innate)
        add(
            "echoInnate",
            echostone.color
                ? ECHO_INNATE_STAT_BY_COLOR[echostone.color]
                : echostone.innate.stat,
            echostone.innate.minValue
        );
    if (murias) add("murias", String(murias.effectId), murias.minLevel);
    for (const [stat, value] of Object.entries(filters.totem ?? {}))
        add("totem", stat, value);
    for (const [key, { min, max }] of Object.entries(ranges))
        add(key as AuctionRangeKey, "", min, max);
    return rows;
}

const QUERY_KEYS: Record<
    Exclude<SearchKind, "reforge" | "totem">,
    [name: string, min: string]
> = {
    enchantPrefix: ["option_enchant_prefix", ""],
    enchantSuffix: ["option_enchant_suffix", ""],
    enchantName: ["option_enchant", ""],
    erg: ["option_erg_grade", "option_erg_min_level"],
    echoColor: ["option_echo_color", ""],
    echoGrade: ["", "option_echo_min_grade"],
    echoAwakening: ["option_echo_awakening", "option_echo_awakening_min_level"],
    echoInnate: ["option_echo_stat", "option_echo_min_value"],
    murias: ["option_murias_effect", "option_murias_min_level"],
};

function readRange({ min, max }: OptionRow) {
    if ([min, max].some(text => text && !/^[1-9]\d{0,14}$/.test(text)))
        throw new Error("범위는 1 이상의 정수로 입력해주세요.");
    if (min && max && Number(min) > Number(max))
        throw new Error("최소값은 최대값보다 클 수 없습니다.");
    return {
        ...(min && { min: Number(min) }),
        ...(max && { max: Number(max) }),
    };
}

/** The query parser then rejects incomplete pairs and conflicting targets. */
function toFilterQuery(rows: OptionRow[]) {
    const params = new URLSearchParams();
    const set = (key: string, value: string) => {
        if (key && value) params.set(key, value);
    };
    let reforges = 0;
    for (const { kind, name, min } of rows) {
        if (kind === "reforge") {
            const key = `option_reforge_${++reforges}`;
            set(key, name);
            set(`${key}_min_level`, min);
        } else if (kind === "totem") {
            if (!name || !min)
                throw new Error("토템 능력치와 최소 수치를 함께 입력해주세요.");
            if (params.has(`option_totem_${name}`))
                throw new Error(
                    `토템 능력치 '${TOTEM_STATS[name].label}'가 중복 선택되었습니다.`
                );
            set(`option_totem_${name}`, min);
        } else if (kind && !isRangeKind(kind)) {
            const [nameKey, minKey] = QUERY_KEYS[kind];
            set(nameKey, name);
            set(minKey, min);
            if (kind === "erg") params.set("option_erg", "present");
        }
    }
    return params;
}

type ParsedRows =
    | { filters: AuctionOptionFilters; ranges: AuctionRanges; error?: never }
    | { error: string };

/** Reads the typed rows; a row left blank is not a condition, except "에르그 있음". */
export function parseOptionRows(rows: OptionRow[]): ParsedRows {
    const filled = rows.filter(
        ({ kind, name, min, max }) =>
            kind === "erg" || (kind && (name.trim() || min || max))
    );
    try {
        const ranges: AuctionRanges = {};
        for (const row of filled)
            if (isRangeKind(row.kind)) ranges[row.kind] = readRange(row);
        const parsed = parseAuctionOptionFilterQuery(toFilterQuery(filled));
        return parsed.success
            ? { filters: parsed.filters ?? {}, ranges }
            : { error: parsed.error };
    } catch (error) {
        return { error: (error as Error).message };
    }
}
