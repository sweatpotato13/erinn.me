"use client";

import { type ReactNode, useId, useRef, useState } from "react";

import { AuctionOptionAutocomplete } from "@/app/auction/auction-option-autocomplete";
import {
    EMPTY_ROW,
    isKindTaken,
    isRangeKind,
    MAX_OPTION_ROWS,
    type OptionKind,
    type OptionRow,
    parseOptionRows,
    SEARCH_KINDS,
    toOptionRows,
} from "@/app/auction/auction-option-rows";
import { BUTTON, FIELD, FRAME } from "@/app/auction/auction-styles";
import { AuctionWindow } from "@/app/auction/auction-window";
import {
    auctionFilterReference,
    type AuctionOptionSuggestion,
    echostoneSuggestions,
    enchantSuggestions,
    reforgeSuggestions,
} from "@/lib/auction-filter-reference";
import { AUCTION_RANGE_LABELS, type AuctionRanges } from "@/lib/auction-market";
import {
    type AuctionOptionFilters,
    ECHO_INNATE_STAT_BY_COLOR,
    ECHO_INNATE_STATS,
} from "@/lib/auction-options";
import { muriasReference } from "@/lib/murias-relics";
import { TOTEM_STATS } from "@/lib/totems";

const prefixSuggestions = enchantSuggestions("prefix");
const suffixSuggestions = enchantSuggestions("suffix");
const relicArcanas = [
    ...new Set(muriasReference.effects.map(effect => effect.arcana)),
];
const describeRelic = (template: string) => template.replace("{0}", "N");

type RowProps = {
    row: OptionRow;
    /** The echostone colour chosen in another row limits stats and awakenings. */
    echoColor?: number;
    onChange: (patch: Partial<OptionRow>) => void;
};

function SelectField({
    label,
    value,
    onChange,
    children,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    children: ReactNode;
}) {
    return (
        <label className="min-w-0 flex-[2] basis-40">
            <span className="mb-1 block text-sm">{label}</span>
            <select
                className={`${FIELD} w-full`}
                value={value}
                onChange={event => onChange(event.target.value)}
            >
                {children}
            </select>
        </label>
    );
}

/** Names the client offers as free text with suggestions. */
function getSuggestions({
    row,
    echoColor,
}: RowProps): AuctionOptionSuggestion[] | null {
    if (row.kind === "enchantPrefix") return prefixSuggestions;
    if (row.kind === "enchantSuffix") return suffixSuggestions;
    if (row.kind === "enchantName")
        return [...prefixSuggestions, ...suffixSuggestions];
    if (row.kind === "reforge") return reforgeSuggestions;
    if (row.kind === "echoAwakening") return echostoneSuggestions(echoColor);
    return null;
}

function RelicField({ row, onChange }: RowProps) {
    return (
        <SelectField
            label="유물 효과"
            value={row.name}
            onChange={name => onChange({ name })}
        >
            <option value="">선택 안 함</option>
            {relicArcanas.map(arcana => (
                <optgroup key={arcana} label={arcana}>
                    {muriasReference.effects
                        .filter(effect => effect.arcana === arcana)
                        .map(effect => (
                            <option key={effect.id} value={effect.id}>
                                {describeRelic(effect.template)}
                            </option>
                        ))}
                </optgroup>
            ))}
        </SelectField>
    );
}

/** The fixed choices of a kind: its select label, the empty choice, and the rest. */
function getChoices({
    row,
    echoColor,
}: RowProps): [string, string, Array<[value: string, label: string]>] | null {
    switch (row.kind) {
        case "erg":
            return [
                "에르그 등급",
                "등급 무관",
                ["S", "A", "B"].map(grade => [grade, `${grade}등급`]),
            ];
        case "echoColor":
            return [
                "에코스톤 종류",
                "선택 안 함",
                auctionFilterReference.echostones.map(color => [
                    String(color.id),
                    color.name,
                ]),
            ];
        case "echoInnate":
            return [
                "고유 능력",
                "선택 안 함",
                // A saved stat stays offered even when the colour has another.
                Object.entries(ECHO_INNATE_STATS).filter(
                    ([stat]) =>
                        !echoColor ||
                        stat === ECHO_INNATE_STAT_BY_COLOR[echoColor] ||
                        stat === row.name
                ),
            ];
        case "totem":
            return [
                "토템 능력치",
                "선택 안 함",
                Object.entries(TOTEM_STATS).map(([stat, { label }]) => [
                    stat,
                    label,
                ]),
            ];
        default:
            return null;
    }
}

function NameField(props: RowProps) {
    const { row, onChange } = props;
    const suggestions = getSuggestions(props);
    if (suggestions)
        return (
            <div className="min-w-0 flex-[2] basis-40">
                <AuctionOptionAutocomplete
                    label={`${SEARCH_KINDS[row.kind as keyof typeof SEARCH_KINDS]} 이름`}
                    name={row.kind}
                    value={row.name}
                    onChange={name => onChange({ name })}
                    options={suggestions}
                    suggestOnEmpty={row.kind === "echoAwakening"}
                />
            </div>
        );
    if (row.kind === "murias") return <RelicField {...props} />;
    const choices = getChoices(props);
    if (!choices) return null;
    const [label, emptyLabel, options] = choices;
    return (
        <SelectField
            label={label}
            value={row.name}
            onChange={name => onChange({ name })}
        >
            <option value="">{emptyLabel}</option>
            {options.map(([value, text]) => (
                <option key={value} value={value}>
                    {text}
                </option>
            ))}
        </SelectField>
    );
}

/** What the minimum of a kind counts, or null when the kind has none. */
function getMinimum({ kind, name }: OptionRow) {
    if (!kind || kind === "echoColor" || kind.startsWith("enchant"))
        return null;
    if (isRangeKind(kind)) return { label: "최소", step: 1 };
    if (kind === "echoGrade") return { label: "최소 등급", step: 1 };
    if (kind === "echoInnate") return { label: "최소 수치", step: 1 };
    if (kind !== "totem") return { label: "최소 레벨", step: 1 };
    const stat = Object.hasOwn(TOTEM_STATS, name) ? TOTEM_STATS[name] : null;
    return {
        label: `최소 수치${stat?.unit ? ` (${stat.unit})` : ""}`,
        step: 10 ** -(stat?.precision ?? 0),
    };
}

function NumberField({
    label,
    step,
    value,
    onChange,
}: {
    label: string;
    step: number;
    value: string;
    onChange: (value: string) => void;
}) {
    return (
        <label className="min-w-0 flex-1 basis-24">
            <span className="mb-1 block text-sm">{label}</span>
            <input
                type="number"
                inputMode={step < 1 ? "decimal" : "numeric"}
                min={0}
                step={step}
                className={`${FIELD} w-full`}
                value={value}
                onChange={event => onChange(event.target.value)}
            />
        </label>
    );
}

function KindSelect({
    rows,
    index,
    onChange,
}: {
    rows: OptionRow[];
    index: number;
    onChange: (kind: OptionKind | "") => void;
}) {
    const option = ([kind, label]: [string, string]) => (
        <option
            key={kind}
            value={kind}
            disabled={isKindTaken(rows, index, kind as OptionKind)}
        >
            {label}
        </option>
    );
    // Old links may hold an enchant of either position; new ones name the position.
    const searchKinds = Object.entries(SEARCH_KINDS).filter(
        ([kind]) =>
            kind !== "enchantName" || rows.some(row => row.kind === kind)
    );
    return (
        <select
            aria-label={`옵션 ${index + 1} 종류`}
            className={`${FIELD} w-full`}
            value={rows[index].kind}
            onChange={event => onChange(event.target.value as OptionKind | "")}
        >
            <option value="">옵션 선택</option>
            <optgroup label="새로 검색하는 조건">
                {searchKinds.map(option)}
            </optgroup>
            <optgroup label="불러온 매물에서 좁히는 범위">
                {Object.entries(AUCTION_RANGE_LABELS).map(option)}
            </optgroup>
        </select>
    );
}

function OptionRowFields({
    rows,
    index,
    onChange,
}: {
    rows: OptionRow[];
    index: number;
    onChange: (patch: Partial<OptionRow>) => void;
}) {
    const row = rows[index];
    const color = rows.find(({ kind }) => kind === "echoColor")?.name;
    const minimum = getMinimum(row);
    const relic =
        row.kind === "murias" &&
        muriasReference.effects.find(effect => String(effect.id) === row.name);
    return (
        <fieldset className={`min-w-0 p-3 ${FRAME}`}>
            <legend className="px-1 text-sm text-base-content/70">
                옵션 {index + 1}
            </legend>
            <KindSelect
                rows={rows}
                index={index}
                onChange={kind => onChange({ ...EMPTY_ROW, kind })}
            />
            {row.kind && (
                <div className="mt-2 flex flex-wrap items-end gap-2">
                    <NameField
                        row={row}
                        echoColor={color ? Number(color) : undefined}
                        onChange={onChange}
                    />
                    {minimum && (
                        <NumberField
                            {...minimum}
                            value={row.min}
                            onChange={min => onChange({ min })}
                        />
                    )}
                    {isRangeKind(row.kind) && (
                        <NumberField
                            label="최대"
                            step={1}
                            value={row.max}
                            onChange={max => onChange({ max })}
                        />
                    )}
                </div>
            )}
            {relic && (
                <p className="mt-2 text-sm break-words">
                    {relic.arcana} · {describeRelic(relic.template)}
                </p>
            )}
            {isRangeKind(row.kind) && (
                <p className="mt-2 text-sm text-base-content/70">
                    불러온 매물에만 적용하며 시세는 바뀌지 않습니다.
                </p>
            )}
        </fieldset>
    );
}

/** Opens a blank slot once the others are used, up to the in-game limit. */
function withBlankRow(rows: OptionRow[]) {
    return rows.length < MAX_OPTION_ROWS && rows.every(row => row.kind)
        ? [...rows, EMPTY_ROW]
        : rows;
}

function changeRow(
    rows: OptionRow[],
    index: number,
    patch: Partial<OptionRow>
) {
    const next = rows.map((row, at) =>
        at === index ? { ...row, ...patch } : row
    );
    // Each colour has one innate stat, so a chosen stat follows the colour.
    if (next[index].kind === "echoColor" && patch.name) {
        const innate = next.findIndex(
            ({ kind, name }) => kind === "echoInnate" && name
        );
        if (innate >= 0)
            next[innate] = {
                ...next[innate],
                name: ECHO_INNATE_STAT_BY_COLOR[Number(patch.name)],
            };
    }
    return withBlankRow(next);
}

type Props = {
    filters: AuctionOptionFilters;
    ranges: AuctionRanges;
    /** Returns why the conditions cannot be searched, or null once it searches. */
    onSearch: (
        filters: AuctionOptionFilters,
        ranges: AuctionRanges
    ) => string | null;
    onClose: () => void;
    triggerRef?: React.RefObject<HTMLElement | null>;
};

/** "세부 옵션 검색": one row per option, searched together with the button below. */
export function AuctionOptionWindow({
    filters,
    ranges,
    onSearch,
    onClose,
    triggerRef,
}: Props) {
    const formId = useId();
    const formRef = useRef<HTMLFormElement>(null);
    const [rows, setRows] = useState(() =>
        withBlankRow(toOptionRows(filters, ranges))
    );
    const [error, setError] = useState<string | null>(null);
    const submit = () => {
        // An unreadable number reaches React as "", which would look like no condition.
        const unreadable = Array.from(formRef.current!.elements).some(
            element =>
                element instanceof HTMLInputElement && element.validity.badInput
        );
        if (unreadable) return setError("숫자 입력을 확인해주세요.");
        const parsed = parseOptionRows(rows);
        if (parsed.error !== undefined) return setError(parsed.error);
        const searchError = onSearch(parsed.filters, parsed.ranges);
        if (searchError) return setError(searchError);
        onClose();
    };
    return (
        <AuctionWindow
            title="세부 옵션 검색"
            onClose={onClose}
            triggerRef={triggerRef}
            footer={
                <>
                    {error && (
                        <p
                            role="alert"
                            className="w-full text-center text-sm text-error"
                        >
                            {error}
                        </p>
                    )}
                    <button
                        type="submit"
                        form={formId}
                        className={`${BUTTON} min-w-28`}
                    >
                        찾기
                    </button>
                    <button
                        type="button"
                        className={`${BUTTON} min-w-28`}
                        onClick={() => {
                            setRows([EMPTY_ROW]);
                            setError(null);
                        }}
                    >
                        모두 지우기
                    </button>
                </>
            }
        >
            <p className="mb-3 text-sm text-base-content/70">
                최대 {MAX_OPTION_ROWS}개까지 함께 찾습니다. 에코스톤·유물·토템
                조건은 검색할 아이템을 자동으로 정합니다.
            </p>
            <form
                ref={formRef}
                id={formId}
                className="space-y-2"
                noValidate
                onSubmit={event => {
                    event.preventDefault();
                    submit();
                }}
            >
                {rows.map((_, index) => (
                    <OptionRowFields
                        key={index}
                        rows={rows}
                        index={index}
                        onChange={patch => {
                            setRows(current =>
                                changeRow(current, index, patch)
                            );
                            setError(null);
                        }}
                    />
                ))}
            </form>
        </AuctionWindow>
    );
}
