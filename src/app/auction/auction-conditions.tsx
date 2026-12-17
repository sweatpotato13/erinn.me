import { BUTTON } from "@/app/auction/auction-styles";
import { auctionFilterReference } from "@/lib/auction-filter-reference";
import {
    AUCTION_RANGE_LABELS,
    type AuctionRangeKey,
    type AuctionRanges,
} from "@/lib/auction-market";
import {
    type AuctionOptionFilters,
    ECHO_INNATE_STATS,
    hasAuctionOptionFilters,
} from "@/lib/auction-options";
import { muriasReference } from "@/lib/murias-relics";
import { TOTEM_STATS } from "@/lib/totems";

type FilterDescription = {
    id: string;
    label: string;
    key: keyof AuctionOptionFilters;
    index?: number;
    part?: string;
};
export function describeAuctionOptionFilters(
    filters: AuctionOptionFilters
): FilterDescription[] {
    const values: FilterDescription[] = [];
    if (filters.enchantName)
        values.push({
            id: "enchantName",
            key: "enchantName",
            label: `인챈트 (위치 무관): ${filters.enchantName}`,
        });
    if (filters.enchantPrefix)
        values.push({
            id: "enchantPrefix",
            key: "enchantPrefix",
            label: `접두 인챈트: ${filters.enchantPrefix}`,
        });
    if (filters.enchantSuffix)
        values.push({
            id: "enchantSuffix",
            key: "enchantSuffix",
            label: `접미 인챈트: ${filters.enchantSuffix}`,
        });
    filters.reforges?.forEach((row, index) =>
        values.push({
            id: `reforges:${index}`,
            key: "reforges",
            index,
            label: `세공: ${row.optionName} ${row.minLevel}레벨 이상`,
        })
    );
    if (filters.erg)
        values.push({
            id: "erg",
            key: "erg",
            label: `에르그: ${["있음", filters.erg.grade && `${filters.erg.grade}등급`, filters.erg.minLevel && `${filters.erg.minLevel}레벨 이상`].filter(Boolean).join(", ")}`,
        });
    const echo = filters.echostone;
    if (echo?.color !== undefined)
        values.push({
            id: "echostone:color",
            key: "echostone",
            part: "color",
            label: `에코스톤 종류: ${auctionFilterReference.echostones.find(row => row.id === echo.color)?.name ?? echo.color}`,
        });
    if (echo?.minGrade !== undefined)
        values.push({
            id: "echostone:minGrade",
            key: "echostone",
            part: "minGrade",
            label: `에코스톤: ${echo.minGrade}등급 이상`,
        });
    if (echo?.awakening)
        values.push({
            id: "echostone:awakening",
            key: "echostone",
            part: "awakening",
            label: `각성: ${echo.awakening.optionName} ${echo.awakening.minLevel}레벨 이상`,
        });
    if (echo?.innate)
        values.push({
            id: "echostone:innate",
            key: "echostone",
            part: "innate",
            label: `고유 능력: ${ECHO_INNATE_STATS[echo.innate.stat]} ${echo.innate.minValue} 이상`,
        });
    if (filters.murias)
        values.push({
            id: "murias",
            key: "murias",
            label: `유물: ${muriasReference.effects.find(row => row.id === filters.murias!.effectId)?.template.replace("{0}", "N") ?? filters.murias.effectId} · ${filters.murias.minLevel}레벨 이상`,
        });
    for (const [stat, value] of Object.entries(filters.totem ?? {}))
        values.push({
            id: `totem:${stat}`,
            key: "totem",
            part: stat,
            label: `토템: ${TOTEM_STATS[stat].label} ${value}${TOTEM_STATS[stat].unit} 이상`,
        });
    return values;
}

export function removeAuctionOptionFilter(
    filters: AuctionOptionFilters,
    filter: FilterDescription
): AuctionOptionFilters {
    const next = { ...filters };
    if (filter.key === "reforges") {
        next.reforges = filters.reforges?.filter(
            (_, index) => index !== filter.index
        );
        if (!next.reforges?.length) delete next.reforges;
    } else if (filter.key === "echostone") {
        next.echostone = { ...filters.echostone };
        delete next.echostone[
            filter.part as keyof NonNullable<AuctionOptionFilters["echostone"]>
        ];
        if (!Object.values(next.echostone).some(value => value !== undefined))
            delete next.echostone;
    } else if (filter.key === "totem") {
        next.totem = { ...filters.totem };
        delete next.totem[filter.part!];
        if (!Object.keys(next.totem).length) delete next.totem;
    } else delete next[filter.key];
    return next;
}

function describeRange(
    key: AuctionRangeKey,
    { min, max }: { min?: number; max?: number }
) {
    const bounds = [
        min !== undefined && `${min.toLocaleString("ko-KR")} 이상`,
        max !== undefined && `${max.toLocaleString("ko-KR")} 이하`,
    ];
    return `${AUCTION_RANGE_LABELS[key]}: ${bounds.filter(Boolean).join(" ")}`;
}

type Props = {
    filters: AuctionOptionFilters;
    ranges: AuctionRanges;
    onChange: (filters: AuctionOptionFilters, ranges: AuctionRanges) => void;
};

/** The applied conditions, each a button that removes it. */
export function AuctionConditions({ filters, ranges, onChange }: Props) {
    const rangeKeys = Object.keys(ranges) as AuctionRangeKey[];
    const conditions = [
        ...describeAuctionOptionFilters(filters).map(filter => ({
            label: filter.label,
            remove: () =>
                onChange(removeAuctionOptionFilter(filters, filter), ranges),
        })),
        ...rangeKeys.map(key => ({
            label: describeRange(key, ranges[key]!),
            remove: () => {
                const next = { ...ranges };
                delete next[key];
                onChange(filters, next);
            },
        })),
    ];
    if (conditions.length === 0) return null;
    return (
        <section
            aria-label="적용한 세부 옵션"
            className="flex flex-wrap items-center gap-1 px-2 pb-2 text-sm md:px-3 md:pb-3"
        >
            {conditions.map(({ label, remove }) => (
                <button
                    key={label}
                    type="button"
                    aria-label={`${label} 조건 제거`}
                    className={`${BUTTON} min-h-9 max-w-full gap-2 text-left`}
                    onClick={remove}
                >
                    {label} <span aria-hidden="true">✕</span>
                </button>
            ))}
            {conditions.length > 1 && (
                <button
                    type="button"
                    className="min-h-9 cursor-pointer px-2 underline"
                    onClick={() => onChange({}, {})}
                >
                    모두 지우기
                </button>
            )}
            {hasAuctionOptionFilters(filters) && (
                <span className="px-1 text-base-content/70">
                    최근 거래가에는 적용되지 않습니다.
                </span>
            )}
        </section>
    );
}
