import { useRef, useState } from "react";

import { AuctionPrice } from "@/app/auction/auction-price";
import { BUTTON } from "@/app/auction/auction-styles";
import { AuctionWindow } from "@/app/auction/auction-window";
import type {
    AuctionSale,
    RecentSalesState,
    RecentSalesSummary,
} from "@/app/auction/types";

const RECENT_SALES_LIMIT = 10;
const numberFormatter = new Intl.NumberFormat("ko-KR", {
    maximumFractionDigits: 1,
});
const dateTimeFormatter = new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: "Asia/Seoul",
});
const timeFormatter = new Intl.DateTimeFormat("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Seoul",
});
const axisNumberFormatter = new Intl.NumberFormat("ko-KR", {
    notation: "compact",
    maximumFractionDigits: 1,
});

interface SummaryMetricProps {
    label: string;
    value: string;
}

function SummaryMetric({ label, value }: SummaryMetricProps) {
    return (
        <div>
            <dt className="text-sm text-base-content/70">{label}</dt>
            <dd className="font-semibold">{value}</dd>
        </div>
    );
}

/** The one-hour median, unless the sales are partial or too few to trust. */
export function getCompleteRecentSalesMedian(recentSales: RecentSalesState) {
    const { summary } = recentSales;
    if (
        recentSales.loading ||
        recentSales.noticeMessage !== null ||
        recentSales.errorMessage !== null ||
        recentSales.hasMore ||
        recentSales.refreshedAt === null ||
        summary === null ||
        summary.transactionCount < 3 ||
        summary.medianUnitPrice === null ||
        recentSales.sales.length < 3
    ) {
        return null;
    }
    return summary.medianUnitPrice;
}

function RecentSalesTable({ sales }: { sales: AuctionSale[] }) {
    return (
        <div className="mt-3 overflow-x-auto rounded-md border">
            <table className="table w-full">
                <thead>
                    <tr>
                        <th>거래 시각</th>
                        <th>아이템명</th>
                        <th>완료 단가</th>
                        <th>수량</th>
                    </tr>
                </thead>
                <tbody>
                    {sales.map(sale => (
                        <tr key={sale.auction_buy_id}>
                            <td>
                                <time dateTime={sale.date_auction_buy}>
                                    {dateTimeFormatter.format(
                                        new Date(sale.date_auction_buy)
                                    )}
                                </time>
                            </td>
                            <td>{sale.item_display_name}</td>
                            <td>
                                {numberFormatter.format(
                                    sale.auction_price_per_unit
                                )}{" "}
                                Gold
                            </td>
                            <td>{numberFormatter.format(sale.item_count)}개</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

const RECENT_SALES_CHART_BOUNDS = {
    width: 640,
    height: 200,
    left: 4,
    right: 636,
    top: 28,
    bottom: 162,
} as const;

function scaleRecentSalesChartValue(
    value: number,
    min: number,
    max: number,
    start: number,
    end: number
) {
    return min === max
        ? (start + end) / 2
        : start + ((value - min) / (max - min)) * (end - start);
}

function getRecentSalesChartModel(sales: AuctionSale[]) {
    const { left, right, top, bottom } = RECENT_SALES_CHART_BOUNDS;
    const chronologicalSales = [...sales].sort(
        (a, b) =>
            Date.parse(a.date_auction_buy) - Date.parse(b.date_auction_buy) ||
            a.auction_buy_id.localeCompare(b.auction_buy_id)
    );
    const timestamps = chronologicalSales.map(sale =>
        Date.parse(sale.date_auction_buy)
    );
    const prices = chronologicalSales.map(sale => sale.auction_price_per_unit);
    const minTime = Math.min(...timestamps);
    const maxTime = Math.max(...timestamps);
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    const points = chronologicalSales.map((sale, index) => ({
        sale,
        x: scaleRecentSalesChartValue(
            timestamps[index],
            minTime,
            maxTime,
            left,
            right
        ),
        y: scaleRecentSalesChartValue(
            prices[index],
            minPrice,
            maxPrice,
            bottom,
            top
        ),
    }));
    const tickPrices =
        minPrice === maxPrice
            ? [minPrice]
            : [maxPrice, minPrice + (maxPrice - minPrice) / 2, minPrice];
    const priceTicks = tickPrices.map(price => ({
        price,
        y: scaleRecentSalesChartValue(price, minPrice, maxPrice, bottom, top),
    }));

    return { minTime, maxTime, points, priceTicks };
}

type RecentSalesChartModel = ReturnType<typeof getRecentSalesChartModel>;

function RecentSalesPriceTicks({
    ticks,
}: {
    ticks: RecentSalesChartModel["priceTicks"];
}) {
    const { left, right } = RECENT_SALES_CHART_BOUNDS;
    return (
        <>
            <text x={left} y="12" fill="currentColor" fontSize="11">
                완료 단가 (Gold)
            </text>
            {ticks.map(({ price, y }) => (
                <g key={price}>
                    <line
                        x1={left}
                        y1={y}
                        x2={right}
                        y2={y}
                        stroke="currentColor"
                        opacity="0.15"
                        vectorEffect="non-scaling-stroke"
                    />
                    <text
                        x={left + 4}
                        y={y - 4}
                        fill="currentColor"
                        fontSize="10"
                        textAnchor="start"
                    >
                        {axisNumberFormatter.format(price)}
                    </text>
                </g>
            ))}
        </>
    );
}

function RecentSalesTimeTicks({
    minTime,
    maxTime,
}: Pick<RecentSalesChartModel, "minTime" | "maxTime">) {
    const { left, right, bottom } = RECENT_SALES_CHART_BOUNDS;
    const y = bottom + 16;
    if (minTime === maxTime) {
        return (
            <text
                x={(left + right) / 2}
                y={y}
                fill="currentColor"
                fontSize="10"
                textAnchor="middle"
            >
                {timeFormatter.format(new Date(minTime))}
            </text>
        );
    }
    return (
        <>
            <text
                x={left}
                y={y}
                fill="currentColor"
                fontSize="10"
                textAnchor="start"
            >
                {timeFormatter.format(new Date(minTime))}
            </text>
            <text
                x={right}
                y={y}
                fill="currentColor"
                fontSize="10"
                textAnchor="end"
            >
                {timeFormatter.format(new Date(maxTime))}
            </text>
        </>
    );
}

function RecentSalesChartAxes({ model }: { model: RecentSalesChartModel }) {
    const { width, height, left, right, top, bottom } =
        RECENT_SALES_CHART_BOUNDS;
    return (
        <g className="text-base-content">
            <RecentSalesPriceTicks ticks={model.priceTicks} />
            <path
                d={`M ${left} ${top} V ${bottom} H ${right}`}
                fill="none"
                stroke="currentColor"
                opacity="0.6"
                vectorEffect="non-scaling-stroke"
            />
            <RecentSalesTimeTicks
                minTime={model.minTime}
                maxTime={model.maxTime}
            />
            <text
                x={width / 2}
                y={height - 4}
                fill="currentColor"
                fontSize="11"
                textAnchor="middle"
            >
                거래 시각
            </text>
        </g>
    );
}

function RecentSalesChartPoints({
    points,
}: {
    points: RecentSalesChartModel["points"];
}) {
    return (
        <>
            <polyline
                points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
            />
            {points.map(({ sale, x, y }, index) => (
                <circle
                    key={`${sale.auction_buy_id}-${index}`}
                    cx={x}
                    cy={y}
                    r="3"
                    fill="currentColor"
                >
                    <title>
                        {dateTimeFormatter.format(
                            new Date(sale.date_auction_buy)
                        )}{" "}
                        · {numberFormatter.format(sale.auction_price_per_unit)}
                        {" Gold"}
                    </title>
                </circle>
            ))}
        </>
    );
}

function RecentSalesChart({ sales }: { sales: AuctionSale[] }) {
    const { width, height } = RECENT_SALES_CHART_BOUNDS;
    const model = getRecentSalesChartModel(sales);

    return (
        <figure className="mt-3">
            <figcaption className="text-sm font-semibold">
                최근 1시간 완료 거래 단가 추이
            </figcaption>
            <svg
                role="img"
                aria-label="최근 1시간 완료 거래 단가 추이"
                viewBox={`0 0 ${width} ${height}`}
                className="mt-2 block aspect-[16/5] w-full text-primary"
            >
                <desc>
                    세로축은 완료 단가, 가로축은 거래 시각입니다. 점에 마우스를
                    올리면 정확한 값을 확인할 수 있습니다.
                </desc>
                <RecentSalesChartAxes model={model} />
                <RecentSalesChartPoints points={model.points} />
            </svg>
        </figure>
    );
}

function RecentSalesSummaryMetrics({
    summary,
    hasMore,
}: {
    summary: RecentSalesSummary;
    hasMore: boolean;
}) {
    const labelPrefix = hasMore ? "불러온 " : "";
    return (
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <SummaryMetric
                label={`${labelPrefix}거래 수`}
                value={`${numberFormatter.format(summary.transactionCount)}건`}
            />
            <SummaryMetric
                label={`${labelPrefix}총 수량`}
                value={`${numberFormatter.format(summary.totalQuantity)}개`}
            />
            {summary.medianUnitPrice !== null && (
                <SummaryMetric
                    label={`${labelPrefix}거래 단가 중앙값`}
                    value={`${numberFormatter.format(summary.medianUnitPrice)} Gold`}
                />
            )}
        </dl>
    );
}

function PartialRecentSalesNotice({ hasMore }: { hasMore: boolean }) {
    if (!hasMore) return null;
    return (
        <p className="alert alert-warning mt-3 text-sm">
            최근 1시간 전체가 아닌 현재 불러온 일부 완료 거래만 반영했습니다.
        </p>
    );
}

function RecentSalesResultsBody({
    recentSales,
}: {
    recentSales: RecentSalesState;
}) {
    const { sales, summary, hasMore } = recentSales;
    if (!summary) return null;
    if (summary.transactionCount === 0) {
        return (
            <>
                <p>최근 1시간 내 완료 거래가 없습니다.</p>
                <PartialRecentSalesNotice hasMore={hasMore} />
            </>
        );
    }

    const displayedSales = sales.slice(0, RECENT_SALES_LIMIT);
    return (
        <>
            <RecentSalesSummaryMetrics summary={summary} hasMore={hasMore} />
            {summary.transactionCount < 3 && (
                <p className="mt-3 text-sm text-base-content/70">
                    최근 거래가 3건 미만이므로 중앙값을 표시하지 않습니다.
                </p>
            )}
            {getCompleteRecentSalesMedian(recentSales) !== null && (
                <RecentSalesChart sales={displayedSales} />
            )}
            <RecentSalesTable sales={displayedSales} />
            {sales.length > RECENT_SALES_LIMIT && (
                <p className="mt-2 text-sm text-base-content/70">
                    가장 최근 {RECENT_SALES_LIMIT}건을 표시합니다.
                </p>
            )}
            <PartialRecentSalesNotice hasMore={hasMore} />
        </>
    );
}

function RecentSalesWindow({
    recentSales,
    onClose,
    triggerRef,
}: {
    recentSales: RecentSalesState;
    onClose: () => void;
    triggerRef: React.RefObject<HTMLButtonElement | null>;
}) {
    return (
        <AuctionWindow
            title="최근 1시간 완료 거래"
            size="max-w-3xl"
            onClose={onClose}
            triggerRef={triggerRef}
            fallbackFocusId="auction-listings"
            footer={
                <button
                    type="button"
                    className={`${BUTTON} min-w-28`}
                    onClick={onClose}
                >
                    닫기
                </button>
            }
        >
            <p className="font-bold">{recentSales.queriedItemName}</p>
            {recentSales.refreshedAt && (
                <p className="mb-3 text-sm text-base-content/70">
                    조회 완료:{" "}
                    <time dateTime={recentSales.refreshedAt}>
                        {dateTimeFormatter.format(
                            new Date(recentSales.refreshedAt)
                        )}
                    </time>
                </p>
            )}
            <RecentSalesResultsBody recentSales={recentSales} />
        </AuctionWindow>
    );
}

function RecentSalesLabel({ recentSales }: { recentSales: RecentSalesState }) {
    const count = recentSales.summary?.transactionCount ?? 0;
    const median = getCompleteRecentSalesMedian(recentSales);
    if (median === null)
        return (
            <>
                최근 1시간 거래 {recentSales.hasMore && "불러온 "}
                {count}건 보기
            </>
        );
    return (
        <>
            최근 1시간 거래가 <AuctionPrice value={median} /> ({count}건)
        </>
    );
}

/** The one-hour sales beside the listings; opens what was already loaded. */
export function RecentSalesLauncher({
    recentSales,
}: {
    recentSales: RecentSalesState;
}) {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    if (!recentSales.queriedItemName) return null;
    if (recentSales.loading)
        return <span>최근 1시간 거래를 불러오는 중입니다.</span>;
    if (recentSales.noticeMessage)
        return <span>{recentSales.noticeMessage}</span>;
    if (recentSales.errorMessage)
        return (
            <span role="alert" className="text-error">
                {recentSales.errorMessage}
            </span>
        );
    if (!recentSales.summary?.transactionCount)
        return <span>최근 1시간 거래 없음</span>;
    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                className="min-h-9 cursor-pointer text-left underline decoration-dotted underline-offset-4 hover:decoration-solid"
                onClick={() => setOpen(true)}
            >
                <RecentSalesLabel recentSales={recentSales} />
            </button>
            {open && (
                <RecentSalesWindow
                    recentSales={recentSales}
                    onClose={() => setOpen(false)}
                    triggerRef={triggerRef}
                />
            )}
        </>
    );
}
