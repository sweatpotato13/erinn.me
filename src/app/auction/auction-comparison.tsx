import { type RefObject, useEffect, useRef, useState } from "react";

import { BUTTON } from "@/app/auction/auction-styles";
import { AuctionWindow } from "@/app/auction/auction-window";
import type { AuctionItem, ItemOption } from "@/app/auction/types";
import { MAX_COMPARISON_ITEMS } from "@/app/auction/use-comparison-selection";
import {
    formatAuctionPrice,
    formatAuctionTimeLeft,
} from "@/lib/auction-market";
import {
    normalizeOptionText as normalize,
    parseReforgeOptionValue,
} from "@/lib/auction-options";

const EMPTY_VALUE = "정보 없음";
const BASIC_STATS = new Set([
    "공격",
    "부상률",
    "크리티컬",
    "밸런스",
    "내구력",
    "방어력",
    "보호",
    "마법 방어력",
    "마법 보호",
    "숙련",
    "아이템 보호",
    "남은 전용 해제 가능 횟수",
    "피어싱 레벨",
]);
const UPGRADES = new Set(["일반 개조", "보석 개조", "특별 개조"]);

interface NumericSignature {
    context: string;
    values: number[];
}

interface ComparisonValue {
    text: string;
    numeric?: NumericSignature;
}

export interface ComparisonRow {
    key: string;
    label: string;
    values: Array<ComparisonValue | null>;
    emphasizeDifference: boolean;
}

interface ComparisonEntry {
    key: string;
    label: string;
    value: ComparisonValue;
}

function joinValues(...values: Array<string | null | undefined>): string {
    return values.map(normalize).filter(Boolean).join(" ") || EMPTY_VALUE;
}

function parseNumber(value: string): { number: number; unit: string } | null {
    const match = normalize(value).match(/^([+-]?\d+(?:\.\d+)?)(%)?$/);
    if (!match) return null;
    return { number: Number(match[1]), unit: match[2] ?? "" };
}

function numericFromParts(
    context: string,
    parts: string[]
): NumericSignature | undefined {
    const parsed = parts.map(parseNumber);
    if (parsed.some(value => value === null)) return undefined;
    const values = parsed.filter(value => value !== null);
    return {
        context: `${context}:${values.map(value => value.unit).join("|")}`,
        values: values.map(value => value.number),
    };
}

function parseEffect(value: string) {
    const match = normalize(value).match(
        /^(.+?)\s+([+-]?\d+(?:\.\d+)?)(%)?\s+(증가|감소)$/
    );
    if (!match) return null;
    return {
        name: normalize(match[1]),
        number: Number(match[2]),
        unit: match[3] ?? "",
        direction: match[4],
    };
}

function basicEntry(option: ItemOption, type: string): ComparisonEntry {
    const first = normalize(option.option_value);
    const second = normalize(option.option_value2);
    const separator = type === "내구력" ? "/" : "~";
    const text = second
        ? `${first}${separator}${second}`
        : first || EMPTY_VALUE;
    const parts = [first, second].filter(Boolean);
    return {
        key: `basic:${type}`,
        label: type,
        value: {
            text,
            numeric: parts.length
                ? numericFromParts(`basic:${type}`, parts)
                : undefined,
        },
    };
}

function enchantEntries(option: ItemOption): ComparisonEntry[] {
    const slot = normalize(option.option_sub_type) || "구분 없음";
    const name = normalize(option.option_value) || EMPTY_VALUE;
    const entries: ComparisonEntry[] = [
        {
            key: `enchant:${slot}:name`,
            label: `${slot} 인챈트`,
            value: { text: name },
        },
    ];
    for (const rawEffect of (option.option_desc ?? "").split(",")) {
        const text = normalize(rawEffect);
        if (!text) continue;
        const effect = parseEffect(text);
        if (!effect) {
            entries.push({
                key: `enchant:${slot}:fallback:${text}`,
                label: `${slot} 인챈트 효과`,
                value: { text },
            });
            continue;
        }
        const context = `enchant:${slot}:${effect.name}:${effect.direction}:${effect.unit}`;
        entries.push({
            key: context,
            label: `${slot} · ${effect.name} ${effect.direction}`,
            value: {
                text,
                numeric: { context, values: [effect.number] },
            },
        });
    }
    return entries;
}

function parseStructuredNumbers(value: string) {
    const values: number[] = [];
    const context = normalize(value).replace(/[+-]?\d+(?:\.\d+)?%?/g, token => {
        const parsed = parseNumber(token);
        if (!parsed) return token;
        values.push(parsed.number);
        return `#${parsed.unit}`;
    });
    return values.length ? { context, values } : null;
}

function reforgeEntry(option: ItemOption): ComparisonEntry {
    const value = normalize(option.option_value);
    const parsed = parseReforgeOptionValue(option.option_value);
    if (!parsed) {
        return {
            key: `reforge:fallback:${value}`,
            label: "세공 옵션",
            value: { text: value || EMPTY_VALUE },
        };
    }
    const { name, level } = parsed;
    const effect = normalize(parsed.effect);
    const effectNumbers = parseStructuredNumbers(effect);
    const context = `reforge:${name}:${effectNumbers?.context ?? effect}`;
    return {
        key: `reforge:${name}`,
        label: `세공 옵션 · ${name}`,
        value: {
            text: value,
            numeric: {
                context,
                values: [level, ...(effectNumbers?.values ?? [])],
            },
        },
    };
}

function upgradeEntry(option: ItemOption, type: string): ComparisonEntry {
    const subtype = normalize(option.option_sub_type);
    const first = normalize(option.option_value);
    const second = normalize(option.option_value2);
    const parts = [first, second].filter(Boolean);
    return {
        key: `upgrade:${type}:${subtype}`,
        label: subtype ? `${type} (${subtype})` : type,
        value: {
            text: joinValues(subtype, first, second),
            numeric: parts.length
                ? numericFromParts(`upgrade:${type}:${subtype}`, parts)
                : undefined,
        },
    };
}

function setEffectEntry(option: ItemOption): ComparisonEntry {
    const first = normalize(option.option_value);
    const second = normalize(option.option_value2);
    return {
        key: `set:${first}`,
        label: first ? `세트 효과 · ${first}` : "세트 효과",
        value: {
            text: joinValues(first, second),
            numeric: second
                ? numericFromParts(`set:${first}`, [second])
                : undefined,
        },
    };
}

function knownEntry(option: ItemOption, type: string): ComparisonEntry | null {
    const subtype = normalize(option.option_sub_type);
    const first = normalize(option.option_value);
    if (type === "에르그") {
        return {
            key: "erg",
            label: "에르그",
            value: {
                text: joinValues(subtype && `${subtype} 등급 / 레벨`, first),
                numeric: first
                    ? numericFromParts(`erg:${subtype}`, [first])
                    : undefined,
            },
        };
    }
    if (type === "세공 랭크") {
        return {
            key: "reforge-rank",
            label: "세공 랭크",
            value: {
                text: first || EMPTY_VALUE,
                numeric: first
                    ? numericFromParts("reforge-rank", [first])
                    : undefined,
            },
        };
    }
    if (type === "아이템 색상")
        return {
            key: `color:${subtype}`,
            label: subtype ? `${type} (${subtype})` : type,
            value: { text: joinValues(first, option.option_desc) },
        };
    if (UPGRADES.has(type)) return upgradeEntry(option, type);
    if (type === "세트 효과") return setEffectEntry(option);
    return null;
}

function fallbackEntry(option: ItemOption, type: string): ComparisonEntry {
    const subtype = normalize(option.option_sub_type);
    const text = joinValues(
        option.option_value,
        option.option_value2,
        option.option_desc
    );
    const effect = parseEffect(normalize(option.option_value));
    const meaning = effect
        ? `${effect.name}:${effect.direction}:${effect.unit}`
        : text;
    return {
        key: `other:${type}:${subtype}:${meaning}`,
        label: subtype ? `${type} (${subtype})` : type,
        value: { text },
    };
}

function optionEntries(option: ItemOption): ComparisonEntry[] {
    const type = normalize(option.option_type) || "기타 정보";
    if (BASIC_STATS.has(type)) return [basicEntry(option, type)];
    if (type === "인챈트") return enchantEntries(option);
    if (type === "세공 옵션") return [reforgeEntry(option)];
    const known = knownEntry(option, type);
    return [known ?? fallbackEntry(option, type)];
}

function itemEntries(item: AuctionItem): Map<string, ComparisonEntry> {
    const entries = new Map<string, ComparisonEntry>();
    for (const option of item.item_option ?? []) {
        for (const entry of optionEntries(option)) {
            const existing = entries.get(entry.key);
            if (!existing) {
                entries.set(entry.key, entry);
                continue;
            }
            existing.value = {
                text: `${existing.value.text}\n${entry.value.text}`,
            };
        }
    }
    return entries;
}

function hasNumericDifference(values: Array<ComparisonValue | null>): boolean {
    const present = values.filter(value => value !== null);
    if (present.length < 2 || present.some(value => !value.numeric))
        return false;
    const numeric = present.flatMap(value =>
        value.numeric ? [value.numeric] : []
    );
    const first = numeric[0];
    if (
        numeric.some(
            value =>
                value.context !== first.context ||
                value.values.length !== first.values.length
        )
    )
        return false;
    return first.values.some((number, index) =>
        numeric.some(value => value.values[index] !== number)
    );
}

export function prepareComparisonRows(items: AuctionItem[]): ComparisonRow[] {
    const entriesByItem = items.map(itemEntries);
    const orderedEntries = new Map<string, string>();
    for (const entries of entriesByItem) {
        entries.forEach((entry, key) => {
            if (!orderedEntries.has(key)) orderedEntries.set(key, entry.label);
        });
    }
    return Array.from(orderedEntries, ([key, label]) => {
        const values = entriesByItem.map(
            entries => entries.get(key)?.value ?? null
        );
        return {
            key,
            label,
            values,
            emphasizeDifference: hasNumericDifference(values),
        };
    });
}

function priceRow(items: AuctionItem[]): ComparisonRow {
    const prices = items.map(item => item.auction_price_per_unit);
    return {
        key: "price",
        label: "개당 가격",
        values: prices.map(price => ({
            text: `${formatAuctionPrice(price)} Gold`,
        })),
        emphasizeDifference: new Set(prices).size > 1,
    };
}

function hasDifference({ values }: ComparisonRow) {
    return values.some(value => value?.text !== values[0]?.text);
}

interface ComparisonProps {
    items: AuctionItem[];
    onRemove: (item: AuctionItem) => void;
}

function ComparisonHeader({ items, onRemove }: ComparisonProps) {
    return (
        <thead>
            <tr>
                <th className="sticky -top-4 left-0 z-20 w-24 bg-base-100 sm:w-40">
                    <span className="sr-only">옵션</span>
                </th>
                {items.map((item, index) => (
                    <th
                        key={item.listingId}
                        className="sticky -top-4 z-10 min-w-28 border-b border-base-content/20 bg-base-100 p-2 align-top font-normal"
                    >
                        <span className="flex items-center justify-between text-sm text-base-content/70">
                            매물 {index + 1}
                            {/* A comparison needs two, so the last two stay. */}
                            {items.length > 2 && (
                                <button
                                    type="button"
                                    aria-label={`매물 ${index + 1} ${item.item_display_name} 비교에서 빼기`}
                                    className="h-8 w-8 cursor-pointer"
                                    onClick={() => onRemove(item)}
                                >
                                    ✕
                                </button>
                            )}
                        </span>
                        <span className="block">{item.item_display_name}</span>
                        <span className="block text-sm text-base-content/70">
                            {item.item_count.toLocaleString("ko-KR")}개 ·{" "}
                            {formatAuctionTimeLeft(item.date_auction_expire)}
                        </span>
                    </th>
                ))}
            </tr>
        </thead>
    );
}

function ComparisonTableRow({ row }: { row: ComparisonRow }) {
    return (
        <tr>
            <th
                scope="row"
                className="sticky left-0 z-10 max-w-24 border-b border-base-content/10 bg-base-100 py-2 pr-2 align-top text-sm font-normal sm:max-w-40"
            >
                {row.label}
            </th>
            {row.values.map((value, index) => (
                <td
                    key={index}
                    className={`min-w-28 border-b border-base-content/10 p-2 align-top whitespace-pre-line ${
                        row.emphasizeDifference && value
                            ? "bg-info/10 font-semibold"
                            : ""
                    }`}
                >
                    {value?.text ?? (
                        <span className="text-base-content/60">없음</span>
                    )}
                    {row.emphasizeDifference && value && (
                        <span className="sr-only"> (수치 차이 있음)</span>
                    )}
                </td>
            ))}
        </tr>
    );
}

function ComparisonWindow({
    items,
    onRemove,
    onClose,
    triggerRef,
}: ComparisonProps & {
    onClose: () => void;
    triggerRef: RefObject<HTMLButtonElement | null>;
}) {
    const [onlyDifferent, setOnlyDifferent] = useState(true);
    const rows = [priceRow(items), ...prepareComparisonRows(items)];
    const shown = onlyDifferent ? rows.filter(hasDifference) : rows;
    return (
        <AuctionWindow
            title={`매물 비교 ${items.length}/${MAX_COMPARISON_ITEMS}`}
            size={items.length > 2 ? "max-w-[100rem]" : "max-w-5xl"}
            onClose={onClose}
            triggerRef={triggerRef}
            footer={
                <>
                    <label className="flex min-h-10 cursor-pointer items-center gap-2 px-3">
                        <input
                            type="checkbox"
                            className="h-5 w-5"
                            checked={onlyDifferent}
                            onChange={event =>
                                setOnlyDifferent(event.target.checked)
                            }
                        />
                        다른 옵션만 보기
                    </label>
                    <button
                        type="button"
                        className={`${BUTTON} min-w-28`}
                        onClick={onClose}
                    >
                        닫기
                    </button>
                </>
            }
        >
            <table className="w-full border-separate border-spacing-0 text-left break-keep [overflow-wrap:anywhere] sm:table-fixed">
                <ComparisonHeader items={items} onRemove={onRemove} />
                <tbody>
                    {shown.map(row => (
                        <ComparisonTableRow key={row.key} row={row} />
                    ))}
                </tbody>
            </table>
            {shown.length === 0 && (
                <p className="p-6 text-center">서로 다른 옵션이 없습니다.</p>
            )}
        </AuctionWindow>
    );
}

/** The comparison's place in the bottom bar: how many are picked, and the window. */
export function AuctionComparison({
    items,
    notice,
    onRemove,
    onClear,
}: ComparisonProps & { notice: string | null; onClear: () => void }) {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        if (items.length < 2) setOpen(false);
    }, [items.length]);
    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                className={`${BUTTON} whitespace-nowrap`}
                disabled={items.length < 2}
                onClick={() => setOpen(true)}
            >
                비교 {items.length}/{MAX_COMPARISON_ITEMS}
            </button>
            {items.length > 0 && (
                <button
                    type="button"
                    aria-label="비교 비우기"
                    className={BUTTON}
                    onClick={onClear}
                >
                    비우기
                </button>
            )}
            {notice && (
                <p
                    role="alert"
                    className="absolute right-2 bottom-full mb-2 bg-neutral px-4 py-2 text-neutral-content shadow-lg"
                >
                    {notice}
                </p>
            )}
            {open && items.length >= 2 && (
                <ComparisonWindow
                    items={items}
                    onRemove={onRemove}
                    onClose={() => setOpen(false)}
                    triggerRef={triggerRef}
                />
            )}
        </>
    );
}
