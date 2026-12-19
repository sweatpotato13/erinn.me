import { type ReactNode, useLayoutEffect, useRef } from "react";

import { ItemIcon } from "@/app/auction/auction-item-detail";
import { AuctionPrice } from "@/app/auction/auction-price";
import { BUTTON, FIELD } from "@/app/auction/auction-styles";
import type { AuctionItem } from "@/app/auction/types";
import type {
    AuctionSearchModel,
    AuctionSortKey,
} from "@/app/auction/use-auction-search";
import { MAX_COMPARISON_ITEMS } from "@/app/auction/use-comparison-selection";
import {
    formatAuctionPrice,
    formatAuctionTimeLeft,
} from "@/lib/auction-market";

const CELL =
    "p-0 md:table-cell md:border-b md:border-slate-200 md:px-2 md:py-1.5";
/** Keeps a focused control clear of the bar stuck to the window's bottom. */
const ABOVE_BAR = "scroll-mt-20 scroll-mb-24";
const FOCUS =
    "focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2";

type RowProps = {
    item: AuctionItem;
    current: boolean;
    compared: boolean;
    onOpen: () => void;
    onToggleComparison: () => void;
};

/** One listing: a stacked grid on phones, a table row from 768px. */
function ListingRow(props: RowProps) {
    const { item, current, compared } = props;
    const unitPrice = item.auction_price_per_unit;
    const timeLeft = formatAuctionTimeLeft(item.date_auction_expire);
    return (
        <tr
            className={`relative grid grid-cols-[3rem_minmax(0,1fr)_2.75rem] gap-x-2 border-b border-slate-200 p-2.5 md:table-row md:border-0 ${compared ? "bg-blue-50" : "bg-white hover:bg-slate-50"} ${current ? "bg-teal-50 shadow-[inset_3px_0_#0d9488]" : ""}`}
        >
            <td className={`contents ${CELL}`}>
                <div className="contents md:flex md:items-center md:gap-2">
                    <span className="col-start-1 row-span-3 row-start-1">
                        <ItemIcon item={item} />
                    </span>
                    <button
                        type="button"
                        aria-current={current || undefined}
                        className={`col-start-2 row-start-1 min-w-0 cursor-pointer text-left break-keep [overflow-wrap:anywhere] hover:underline md:flex-1 md:self-stretch font-bold md:pr-0 ${ABOVE_BAR} ${FOCUS}`}
                        onClick={props.onOpen}
                    >
                        {item.item_display_name}
                    </button>
                </div>
            </td>
            <td
                className={`col-start-2 row-start-3 text-[0.8125rem] text-slate-500 md:text-center ${CELL}`}
            >
                {timeLeft}
            </td>
            <td
                className={`col-start-2 row-start-2 flex flex-wrap items-baseline gap-x-2 md:table-cell md:text-right ${CELL}`}
            >
                <span className="block font-bold">
                    개당 : <AuctionPrice value={unitPrice} />
                </span>
                <span
                    className={
                        item.item_count > 1
                            ? "block text-[0.8125rem] text-slate-500"
                            : "text-[0.8125rem] text-slate-500 max-md:hidden"
                    }
                >
                    전체 : <AuctionPrice value={unitPrice * item.item_count} />
                </span>
            </td>
            <td
                className={`col-start-3 row-span-3 row-start-1 grid md:text-center ${CELL}`}
            >
                <label className="flex cursor-pointer items-center justify-center md:min-h-11">
                    <input
                        type="checkbox"
                        className={`h-5 w-5 cursor-pointer ${ABOVE_BAR} ${FOCUS}`}
                        aria-label={`${item.item_display_name}, 개당 ${formatAuctionPrice(unitPrice)} Gold, ${item.item_count}개, 남은 시간 ${timeLeft} 비교 선택`}
                        aria-describedby="auction-comparison-help"
                        checked={compared}
                        onChange={props.onToggleComparison}
                    />
                </label>
            </td>
        </tr>
    );
}

type SortProps = Pick<AuctionSearchModel, "sort"> & {
    onSort: (key: AuctionSortKey) => void;
};

function SortHeader({
    sortKey,
    label,
    className,
    sort,
    onSort,
}: SortProps & { sortKey: AuctionSortKey; label: string; className: string }) {
    const active = sort.key === sortKey;
    const descending = sort.direction === "desc";
    return (
        <th
            scope="col"
            aria-sort={
                active ? (descending ? "descending" : "ascending") : undefined
            }
            className={`flex-1 p-0 font-normal ${active ? "text-teal-700" : ""} ${className}`}
        >
            <button
                type="button"
                className={`min-h-9 w-full cursor-pointer hover:underline ${FOCUS}`}
                onClick={() => onSort(sortKey)}
            >
                {label}
                {active && (
                    <span aria-hidden="true">{descending ? " ▼" : " ▲"}</span>
                )}
            </button>
        </th>
    );
}

function ListingsHeader(props: SortProps) {
    return (
        <thead className="block rounded-t-xl bg-slate-100 text-sm text-slate-600 md:table-header-group">
            <tr className="relative flex md:table-row">
                <th
                    scope="col"
                    className="p-0 text-center font-normal max-md:sr-only"
                >
                    아이템
                </th>
                <SortHeader
                    {...props}
                    sortKey="time"
                    label="남은 시간"
                    className="md:w-[17%]"
                />
                <SortHeader
                    {...props}
                    sortKey="price"
                    label="가격"
                    className="md:w-[32%]"
                />
                <th
                    scope="col"
                    className="p-0 text-center font-normal max-md:sr-only md:w-12"
                >
                    비교
                    <span id="auction-comparison-help" className="sr-only">
                        최대 {MAX_COMPARISON_ITEMS}개까지 선택할 수 있습니다.
                    </span>
                </th>
            </tr>
        </thead>
    );
}

/** Asks for one item: choosing a name searches again for exactly that item. */
function BaseItemSelect({
    itemCounts,
    onSelect,
}: {
    itemCounts: AuctionSearchModel["itemCounts"];
    onSelect: (itemName: string) => void;
}) {
    return (
        <label className="flex flex-wrap items-center gap-2 p-2">
            {itemCounts.length > 1
                ? "여러 아이템이 섞여 있습니다."
                : "찾은 아이템의 시세를 볼 수 있습니다."}
            <select
                aria-label="아이템 선택"
                className={`${FIELD} min-w-0 flex-1 basis-48`}
                value=""
                onChange={event => onSelect(event.target.value)}
            >
                <option value="" disabled>
                    아이템 선택 ({itemCounts.length}종)
                </option>
                {itemCounts.map(([itemName, count]) => (
                    <option key={itemName} value={itemName}>
                        {itemName} ({count})
                    </option>
                ))}
            </select>
        </label>
    );
}

type AuctionResultsProps = SortProps &
    Pick<
        AuctionSearchModel,
        | "baseItemName"
        | "exactNameOnly"
        | "itemCounts"
        | "loadedItemCount"
        | "optionEvaluation"
        | "canLoadMore"
        | "loadingMore"
        | "loadMoreFailed"
        | "loadMore"
    > & {
        /** The current page of listings. */
        pageItems: AuctionItem[];
        currentItem: AuctionItem | null;
        comparisonItems: AuctionItem[];
        /** False when the applied conditions name their own target item. */
        canSelectItem: boolean;
        onSelectItem: (itemName: string) => void;
        onOpenItem: (item: AuctionItem) => void;
        onToggleComparison: (item: AuctionItem) => void;
        children?: ReactNode;
    };

function OptionEvaluationNotice({
    optionEvaluation,
}: Pick<AuctionResultsProps, "optionEvaluation">) {
    if (!optionEvaluation?.unevaluableCount) return null;
    return (
        <p className="p-2 text-sm text-base-content/70">
            전체 {optionEvaluation.scannedCount.toLocaleString("ko-KR")}개 매물
            가운데 옵션 값을 판정할 수 없는{" "}
            {optionEvaluation.unevaluableCount.toLocaleString("ko-KR")}개는
            결과에서 제외했습니다.
        </p>
    );
}

function LoadMore({
    loadedItemCount,
    loadingMore,
    loadMoreFailed,
    loadMore,
}: AuctionResultsProps) {
    const buttonRef = useRef<HTMLButtonElement>(null);
    useLayoutEffect(() => {
        const button = buttonRef.current;
        // The last batch removes this; hand its focus to the listings.
        return () => {
            if (button && document.activeElement === button)
                document
                    .getElementById("auction-listings")
                    ?.focus({ preventScroll: true });
        };
    }, []);
    return (
        <div className="flex flex-wrap items-center gap-2 p-2 text-sm">
            <p>
                매물이 더 있습니다. 지금은{" "}
                {loadedItemCount.toLocaleString("ko-KR")}개까지 불러왔습니다.
            </p>
            <button
                ref={buttonRef}
                type="button"
                className={BUTTON}
                // Not `disabled`, which would drop the keyboard focus.
                aria-disabled={loadingMore}
                onClick={() => void loadMore()}
            >
                {loadingMore
                    ? "불러오는 중"
                    : loadMoreFailed
                      ? "다시 시도"
                      : "더 불러오기"}
            </button>
            {loadMoreFailed && (
                <p role="alert" className="text-error">
                    매물을 더 불러오지 못했습니다.
                </p>
            )}
        </div>
    );
}

/** The listings table, or `children` (a status message) while nothing is loaded. */
export function AuctionResults(props: AuctionResultsProps) {
    const { pageItems, itemCounts, children } = props;
    return (
        <section
            id="auction-listings"
            aria-label="매물"
            tabIndex={-1}
            className="min-w-0 rounded-2xl border border-slate-200 scroll-mt-20 outline-none md:min-h-[38rem]"
        >
            <OptionEvaluationNotice {...props} />
            {props.canLoadMore && <LoadMore {...props} />}
            {children ?? (
                <>
                    {(props.baseItemName
                        ? !props.exactNameOnly && itemCounts.length > 1
                        : itemCounts.length > 0) &&
                        props.canSelectItem && (
                            <BaseItemSelect
                                itemCounts={itemCounts}
                                onSelect={props.onSelectItem}
                            />
                        )}
                    {/* `md:table` would also apply DaisyUI's table component. */}
                    <table className="block w-full md:[display:table] md:table-fixed md:border-separate md:border-spacing-x-0 md:border-spacing-y-0 text-sm">
                        <ListingsHeader {...props} />
                        <tbody className="grid gap-0 p-0 md:table-row-group">
                            {pageItems.map(item => (
                                <ListingRow
                                    key={item.listingId}
                                    item={item}
                                    current={item === props.currentItem}
                                    compared={props.comparisonItems.includes(
                                        item
                                    )}
                                    onOpen={() => props.onOpenItem(item)}
                                    onToggleComparison={() =>
                                        props.onToggleComparison(item)
                                    }
                                />
                            ))}
                        </tbody>
                    </table>
                    {pageItems.length === 0 && (
                        <p className="p-10 text-center">
                            {props.canLoadMore
                                ? "지금까지 불러온 매물 중에는 가격·능력치 범위에 맞는 매물이 없습니다."
                                : "가격·능력치 범위에 맞는 매물이 없습니다."}
                        </p>
                    )}
                </>
            )}
        </section>
    );
}
