import { AuctionPrice } from "@/app/auction/auction-price";
import {
    getCompleteRecentSalesMedian,
    RecentSalesLauncher,
} from "@/app/auction/recent-sales";
import type { RecentSalesState } from "@/app/auction/types";
import type { AuctionSearchModel } from "@/app/auction/use-auction-search";
import {
    type AuctionOptionFilters,
    hasAuctionOptionFilters,
} from "@/lib/auction-options";

const percentFormatter = new Intl.NumberFormat("ko-KR", {
    maximumFractionDigits: 1,
});

type Props = {
    auction: Pick<
        AuctionSearchModel,
        "summary" | "baseItemPlain" | "itemCounts" | "hasMore" | "loading"
    >;
    recentSales: RecentSalesState;
    optionFilters: AuctionOptionFilters;
};

/** Names the lowest price after what it was actually chosen from. */
export function lowestPriceLabel(
    hasMore: boolean,
    optionFilters: AuctionOptionFilters
) {
    if (hasAuctionOptionFilters(optionFilters)) return "조건에 맞는 최저가";
    return hasMore ? "불러온 매물 중 최저가" : "등록 최저가";
}

/** Compares prices only where listings are interchangeable: no options, all loaded. */
function getSalesDifference({ auction, recentSales, optionFilters }: Props) {
    const median = getCompleteRecentSalesMedian(recentSales);
    if (
        !auction.summary ||
        !auction.baseItemPlain ||
        auction.hasMore ||
        hasAuctionOptionFilters(optionFilters) ||
        median === null
    )
        return null;
    const percent = ((auction.summary.lowestUnitPrice - median) / median) * 100;
    if (!Number.isFinite(percent)) return null;
    return `거래 중앙값 대비 ${percentFormatter.format(Math.abs(percent))}% ${percent < 0 ? "낮음" : percent > 0 ? "높음" : "같음"}`;
}

/** The base item's market in one line, or how to get one. */
export function AuctionMarketLine(props: Props) {
    const { auction, recentSales, optionFilters } = props;
    const { summary, itemCounts, hasMore } = auction;
    if (auction.loading) return <span>매물을 불러오는 중입니다.</span>;
    const sales = (
        <RecentSalesLauncher
            key={`${recentSales.queriedItemName}-${recentSales.refreshedAt}`}
            recentSales={recentSales}
        />
    );
    if (!summary) {
        if (itemCounts.length)
            return <span>아이템 이름을 하나로 정하면 시세가 나옵니다.</span>;
        return recentSales.queriedItemName ? (
            sales
        ) : (
            <span className="text-base-content/70">
                이름을 일부만 입력해도 자동 완성됩니다.
            </span>
        );
    }
    const difference = getSalesDifference(props);
    return (
        <>
            <span>
                {lowestPriceLabel(hasMore, optionFilters)}{" "}
                <AuctionPrice value={summary.lowestUnitPrice} />
                {difference && (
                    <span className="text-base-content/70">
                        {" "}
                        · {difference}
                    </span>
                )}
            </span>
            {sales}
            <span className="max-xl:hidden">
                {hasMore && "불러온 "}매물 중앙값{" "}
                <AuctionPrice value={summary.medianUnitPrice} />
            </span>
        </>
    );
}
