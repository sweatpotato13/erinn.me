"use client";

import Image from "next/image";
import Link from "next/link";
import { Fragment, type RefObject, useRef, useState } from "react";

import prep from "@/components/tools/preparation.module.css";
import {
    emptyRelicCells,
    muriasReference as reference,
    type RelicCell,
    type RelicEffect,
    type RelicListing,
    type RelicSnapshot,
} from "@/lib/murias-relics";

import ui from "./relic-tool.module.css";
import { useRelicSnapshot } from "./simulator/use-relic-snapshot";

const emptyCells = emptyRelicCells();
const gold = (value: number) => `${value.toLocaleString("ko-KR")} Gold`;
const time = (value: string | null) =>
    value
        ? new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })
        : "조회 기록 없음";
function ListingDetails({ item }: { item: RelicListing }) {
    return (
        <details className="rounded border border-base-300 p-2">
            <summary className="cursor-pointer">
                {item.item_display_name}, 개당{" "}
                {gold(item.auction_price_per_unit)}, {item.item_count}개
            </summary>
            <p>매물 만료: {time(item.date_auction_expire)}</p>
            <pre className="overflow-auto text-xs whitespace-pre-wrap break-all">
                {JSON.stringify(item.item_option, null, 2)}
            </pre>
        </details>
    );
}

export default function RelicTool() {
    const { snapshot, busy, marketError: error, load } = useRelicSnapshot();
    const [search, setSearch] = useState("");
    const [selected, setSelected] = useState<string | null>(null);
    const [view, setView] = useState("skill");
    const [effectId, setEffectId] = useState(reference.effects[0].id);
    const detail = useRef<HTMLElement>(null);
    const cells = snapshot?.cells ?? emptyCells;
    const byKey = new Map(
        cells.map(cell => [`${cell.effectId}:${cell.level}`, cell])
    );
    const selectedCell = selected ? byKey.get(selected) : null;
    const selectedEffect = reference.effects.find(
        effect => effect.id === selectedCell?.effectId
    );
    const effects = reference.effects.filter(effect =>
        `${effect.arcana} ${effect.template}`.includes(search.trim())
    );
    const currentEffect =
        effects.find(effect => effect.id === effectId) ?? effects[0];
    const levels = useRef<HTMLElement>(null);
    const pending = busy
        ? "가격 조회 중"
        : error || snapshot?.relicError
          ? "조회 실패"
          : "조회 전";
    const selectCell = (key: string) => {
        const effect = reference.effects.find(effect =>
            key.startsWith(`${effect.id}:`)
        );
        if (effect) setEffectId(effect.id);
        setSelected(key);
        requestAnimationFrame(() => detail.current?.focus());
    };
    return (
        <div className="space-y-4">
            <RelicToolbar
                search={search}
                onSearch={value => {
                    setSearch(value);
                    if (
                        selectedEffect &&
                        !`${selectedEffect.arcana} ${selectedEffect.template}`.includes(
                            value.trim()
                        )
                    )
                        setSelected(null);
                }}
                busy={busy}
                onRefresh={() => void load(true)}
            />
            <StatusSummary snapshot={snapshot} busy={busy} error={error} />
            <div className="flex gap-2" aria-label="가격 보기">
                <button
                    className="btn"
                    aria-pressed={view === "skill"}
                    onClick={() => setView("skill")}
                >
                    스킬별 보기
                </button>
                <button
                    className="btn"
                    aria-pressed={view === "all"}
                    onClick={() => setView("all")}
                >
                    전체 가격표
                </button>
            </div>
            {view === "all" ? (
                <RelicMatrices
                    effects={effects}
                    byKey={byKey}
                    selected={selected}
                    onSelect={selectCell}
                    pending={snapshot?.fetchedAt ? null : pending}
                />
            ) : (
                <div className={ui.split}>
                    <section className={ui.skills} aria-label="스킬 목록">
                        <h2>아르카나 효과 ({effects.length}종)</h2>
                        {effects.map(effect => (
                            <button
                                className={ui.skill}
                                key={effect.id}
                                aria-pressed={currentEffect?.id === effect.id}
                                onClick={() => {
                                    setEffectId(effect.id);
                                    setSelected(null);
                                    if (
                                        window.matchMedia?.(
                                            "(max-width: 900px)"
                                        ).matches
                                    )
                                        levels.current?.focus();
                                }}
                            >
                                <Image
                                    src={`/images/murias/${effect.skillId}.png`}
                                    alt=""
                                    width={36}
                                    height={36}
                                    unoptimized
                                />
                                <span>
                                    {effect.arcana}{" "}
                                    {effect.template.split("{0}")[0]}
                                </span>
                            </button>
                        ))}
                    </section>
                    <section
                        ref={levels}
                        tabIndex={-1}
                        aria-label="선택한 스킬 가격표"
                        className={ui.levels}
                    >
                        {(() => {
                            const effect = currentEffect;
                            if (!effect) return <p>검색 결과가 없습니다.</p>;
                            return (
                                <>
                                    <h2>{effect.template.split("{0}")[0]}</h2>
                                    <div className={ui.head}>
                                        <span>레벨</span>
                                        <span>효과 수치</span>
                                        <span>등록 최저가</span>
                                        <span>매물 수</span>
                                    </div>
                                    {effect.values.map((value, index) => {
                                        const key = `${effect.id}:${index + 1}`;
                                        const cell = byKey.get(key)!;
                                        return (
                                            <button
                                                key={key}
                                                className={ui.level}
                                                aria-label={`${effect.template.split("{0}")[0].trim()} ${index + 1}레벨 상세`}
                                                aria-pressed={selected === key}
                                                onClick={() => selectCell(key)}
                                            >
                                                <span>{index + 1}레벨</span>
                                                <span>
                                                    {value}
                                                    {effect.unit}
                                                </span>
                                                <strong>
                                                    {cell.minUnitPrice == null
                                                        ? snapshot?.fetchedAt
                                                            ? "매물 없음"
                                                            : pending
                                                        : gold(
                                                              cell.minUnitPrice
                                                          )}
                                                </strong>
                                                <span>
                                                    {snapshot?.fetchedAt
                                                        ? `${cell.listingCount}건`
                                                        : pending}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </>
                            );
                        })()}
                    </section>
                </div>
            )}
            {selectedCell &&
                selectedEffect &&
                effects.some(effect => effect.id === selectedEffect.id) && (
                    <SelectedCellDetails
                        cell={selectedCell}
                        effect={selectedEffect}
                        fetchedAt={snapshot?.fetchedAt ?? null}
                        pending={pending}
                        detailRef={detail}
                    />
                )}
            <RejectedListings rejected={snapshot?.rejected ?? []} />
        </div>
    );
}

function RelicToolbar({
    search,
    onSearch,
    busy,
    onRefresh,
}: {
    search: string;
    onSearch: (value: string) => void;
    busy: boolean;
    onRefresh: () => void;
}) {
    return (
        <div className={prep.toolbar}>
            <label className="flex flex-col gap-1">
                효과 또는 아르카나 검색
                <input
                    type="search"
                    className={prep.input}
                    value={search}
                    onChange={event => onSearch(event.target.value)}
                />
            </label>
            <button className="btn btn-sm" disabled={busy} onClick={onRefresh}>
                가격 새로고침
            </button>
        </div>
    );
}

function IdeaSummary({
    snapshot,
    pending,
}: {
    snapshot: RelicSnapshot | null;
    pending: string;
}) {
    return (
        <>
            <p>
                이데아:{" "}
                {snapshot?.ideaPrice != null
                    ? gold(snapshot.ideaPrice)
                    : snapshot?.ideaFetchedAt
                      ? "매물 없음"
                      : snapshot?.ideaError
                        ? "조회 실패, 다시 시도"
                        : pending}
                , 조회: {time(snapshot?.ideaFetchedAt ?? null)}
                {snapshot?.ideaFetchedAt &&
                    !snapshot.ideaIsComplete &&
                    ", 일부 매물 기준"}
            </p>
            {snapshot?.ideaError && (
                <p role="alert">
                    {snapshot.ideaError}{" "}
                    {snapshot.ideaFetchedAt &&
                        "이전 이데아 조회 결과를 표시합니다."}
                </p>
            )}
        </>
    );
}

function StatusSummary({
    snapshot,
    busy,
    error,
}: {
    snapshot: RelicSnapshot | null;
    busy: boolean;
    error: string | null;
}) {
    return (
        <>
            {busy && (
                <p role="status">
                    가격 조회 중: 전체 유물 매물을 조회하는 중입니다. 매물이
                    많으면 시간이 걸릴 수 있습니다…
                </p>
            )}
            {error && (
                <p role="alert">
                    {snapshot?.fetchedAt ? "이전 가격 유지" : "조회 실패"}, 다시
                    시도: {error}
                </p>
            )}
            {snapshot?.relicError && (
                <p role="alert">
                    {snapshot.relicError}{" "}
                    {snapshot.fetchedAt &&
                        "이전 유물 조회 결과를 표시합니다. 이전 가격 유지, 다시 시도"}
                </p>
            )}
            <div className={`${prep.notice} space-y-1`}>
                <p className="font-bold">등록 최저가, 개당 등록 가격</p>
                <p>
                    유물 조회: {time(snapshot?.fetchedAt ?? null)} (한국 시간)
                </p>
                {snapshot?.fetchedAt && (
                    <p>
                        {snapshot.isComplete
                            ? "마지막 페이지까지 조회"
                            : "일부 매물만 조회 — 전체 시장 최저가가 아닙니다"}
                        , {snapshot.pages}페이지, 수신 {snapshot.receivedCount}
                        건, 미분류 {snapshot.unclassifiedCount}건, 비교 제외{" "}
                        {snapshot.excludedCount}건
                    </p>
                )}
                <IdeaSummary
                    snapshot={snapshot}
                    pending={
                        busy ? "가격 조회 중" : error ? "조회 실패" : "조회 전"
                    }
                />
            </div>
        </>
    );
}

type MatrixProps = {
    byKey: Map<string, RelicCell>;
    selected: string | null;
    onSelect: (key: string) => void;
    pending: string | null;
};

function PriceCell({
    effect,
    cell,
    selected,
    pending,
    onSelect,
}: {
    effect: RelicEffect;
    cell: RelicCell;
    selected: boolean;
    pending: string | null;
    onSelect: () => void;
}) {
    return (
        <td>
            <button
                className="block w-full min-h-18 p-1 text-left rounded-sm cursor-pointer hover:bg-base-200 aria-pressed:bg-teal-50 aria-pressed:text-teal-800 focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"
                aria-label={`${effect.template.split("{0}")[0].trim()} ${cell.level}레벨 상세`}
                aria-pressed={selected}
                onClick={onSelect}
            >
                <span className="block text-sm">
                    {effect.values[cell.level - 1]}
                    {effect.unit}
                </span>
                <span className="block font-semibold">
                    {cell.minUnitPrice == null
                        ? (pending ?? "매물 없음")
                        : gold(cell.minUnitPrice)}
                </span>
                <span className="block text-xs">
                    {pending ? "—" : `${cell.listingCount}건`}
                </span>
            </button>
        </td>
    );
}

function EffectRow({
    effect,
    byKey,
    selected,
    onSelect,
    pending,
}: MatrixProps & { effect: RelicEffect }) {
    return (
        <tr>
            <th scope="row">
                <div className="flex items-center gap-2 min-h-18">
                    <Image
                        src={`/images/murias/${effect.skillId}.png`}
                        alt=""
                        width={42}
                        height={42}
                        unoptimized
                        className="shrink-0 w-9 h-9 object-contain"
                    />
                    <span>
                        {effect.template
                            .replace(`{0}${effect.unit}`, "")
                            .replace(/\s*\(최대.*$/, "")}
                    </span>
                </div>
            </th>
            {effect.values.map((_, index) => {
                const key = `${effect.id}:${index + 1}`;
                return (
                    <PriceCell
                        key={key}
                        effect={effect}
                        cell={byKey.get(key)!}
                        selected={selected === key}
                        pending={pending}
                        onSelect={() => onSelect(key)}
                    />
                );
            })}
        </tr>
    );
}

function ArcanaMatrix({
    arcana,
    effects,
    ...cells
}: MatrixProps & { arcana: string; effects: RelicEffect[] }) {
    return (
        <section className={prep.panel}>
            <div className={prep.panelHead}>
                <h2>{arcana}</h2>
                <span className={prep.muted}>효과별 1~10레벨</span>
            </div>
            <div
                className="overflow-auto border-t border-base-300"
                role="region"
                aria-label={`${arcana} 유물 효과별 레벨 가격표`}
                tabIndex={0}
            >
                <table className="w-full border-separate border-spacing-0 [&_th]:p-2 [&_td]:p-2 [&_th]:border-b [&_td]:border-b [&_th]:border-base-300 [&_td]:border-base-300 [&_th]:min-w-32 [&_td]:min-w-32 [&_th]:align-top [&_td]:align-top [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-2 [&_thead_th]:bg-base-200 [&_tr>th:first-child]:sticky [&_tr>th:first-child]:left-0 [&_tr>th:first-child]:z-1 [&_tr>th:first-child]:min-w-44 [&_tr>th:first-child]:max-w-56 [&_tr>th:first-child]:bg-base-100 [&_tr>th:first-child]:text-left [&_thead_tr>th:first-child]:z-3 [&_tbody_tr:last-child>*]:border-b-0 [@media(max-width:640px)]:[&_tr>th:first-child]:min-w-32 [@media(max-width:640px)]:[&_tr>th:first-child]:max-w-32 [@media(max-width:640px)]:[&_tr>th:first-child]:text-[0.8rem]">
                    <caption className="sr-only">
                        아르카나별 효과와 1~10레벨 실제 수치 및 조회된 매물 가격
                    </caption>
                    <thead>
                        <tr>
                            <th scope="col">스킬 / 효과</th>
                            {Array.from({ length: 10 }, (_, i) => (
                                <th key={i} scope="col">
                                    {i + 1}레벨
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {effects.map(effect => (
                            <EffectRow
                                key={effect.id}
                                effect={effect}
                                {...cells}
                            />
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}

function SelectedCellDetails({
    cell,
    effect,
    fetchedAt,
    pending,
    detailRef,
}: {
    cell: RelicCell;
    effect: RelicEffect;
    fetchedAt: string | null;
    pending: string;
    detailRef: RefObject<HTMLElement | null>;
}) {
    return (
        <section
            ref={detailRef}
            tabIndex={-1}
            aria-label="선택한 유물 매물"
            className="rounded-lg border border-base-300 p-4 space-y-2"
        >
            <h2 className="font-bold">
                {effect.template.replace(
                    "{0}",
                    String(effect.values[cell.level - 1])
                )}
                , {cell.level}레벨
            </h2>
            <p>
                {fetchedAt
                    ? `조회: ${time(fetchedAt)}, 일치하는 매물 ${cell.listingCount}건`
                    : pending}
            </p>
            {fetchedAt && !cell.listingCount && (
                <p>
                    불러온 데이터에 이 효과와 레벨에 맞는 비교 가능한 매물이
                    없습니다.
                </p>
            )}
            {cell.listings.map((item, index) => (
                <ListingDetails key={index} item={item} />
            ))}
            <Link
                className="link"
                href={`/auction?q=${encodeURIComponent(reference.item.name)}`}
            >
                경매장 전체 유물 검색 (이 셀의 효과와 레벨 필터 미적용)
            </Link>
        </section>
    );
}

function RejectedListings({
    rejected,
}: {
    rejected: RelicSnapshot["rejected"];
}) {
    if (!rejected.length) return null;
    return (
        <details className="rounded-lg border border-base-300 p-3">
            <summary className="cursor-pointer">
                미분류, 비교 제외 매물 확인 ({rejected.length}건)
            </summary>
            {rejected.map((row, index) => (
                <Fragment key={index}>
                    <p className="mt-3">{row.reason}</p>
                    <ListingDetails item={row.item} />
                </Fragment>
            ))}
        </details>
    );
}

function RelicMatrices({
    effects,
    ...props
}: { effects: RelicEffect[] } & MatrixProps) {
    const { byKey, selected, onSelect, pending } = props;
    return (
        <>
            {!effects.length ? (
                <p>검색 결과가 없습니다.</p>
            ) : (
                <div className={prep.catalog}>
                    {[...new Set(effects.map(effect => effect.arcana))].map(
                        arcana => (
                            <ArcanaMatrix
                                key={arcana}
                                arcana={arcana}
                                effects={effects.filter(
                                    effect => effect.arcana === arcana
                                )}
                                byKey={byKey}
                                selected={selected}
                                onSelect={onSelect}
                                pending={pending}
                            />
                        )
                    )}
                </div>
            )}
        </>
    );
}
