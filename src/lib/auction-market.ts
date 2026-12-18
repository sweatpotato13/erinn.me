import type {
    AuctionSale,
    AuctionSummary,
    RecentSalesSummary,
} from "@/app/auction/types";
import type { ItemOption } from "@/types/item-option";

type AuctionListing = {
    auction_price_per_unit: number;
    item_count: number;
};

const AUCTION_NUMBER_FORMATTER = new Intl.NumberFormat("ko-KR", {
    maximumFractionDigits: 1,
});
const AUCTION_DATE_TIME_FORMATTER = new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "Asia/Seoul",
});

export function formatAuctionNumber(value: number): string {
    return AUCTION_NUMBER_FORMATTER.format(value);
}

export function formatAuctionDateTime(value: string | Date): string {
    return AUCTION_DATE_TIME_FORMATTER.format(new Date(value));
}

/** Prints every digit the way the client does: 8333만3333. */
export function formatAuctionPrice(value: number): string {
    const gold = Math.floor(value);
    // A median can fall between two prices, so its fraction is kept.
    const rest = Math.round((value % 1e4) * 100) / 100;
    return (
        [
            [Math.floor(gold / 1e8), "억"],
            [Math.floor(gold / 1e4) % 1e4, "만"],
            [rest, ""],
        ]
            .filter(([amount]) => amount)
            .map(([amount, unit]) => `${amount}${unit}`)
            .join("") || "0"
    );
}

export function formatAuctionTimeLeft(expire: string, now = Date.now()) {
    const left = Date.parse(expire) - now;
    if (Number.isNaN(left)) return "알 수 없음";
    if (left <= 0) return "만료됨";
    const minutes = Math.floor(left / 60_000);
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    if (days) return `${days}일 ${hours}시간`;
    if (hours) return `${hours}시간 ${minutes % 60}분`;
    return minutes ? `${minutes}분` : "1분 미만";
}

/** Ranges checked on loaded listings only; the open API cannot search by them. */
export const AUCTION_RANGE_LABELS = {
    price: "개당 가격(Gold)",
    maxDamage: "최대 공격력",
    critical: "크리티컬",
    balance: "밸런스",
    defense: "방어",
    protection: "보호",
} as const;
export type AuctionRangeKey = keyof typeof AUCTION_RANGE_LABELS;
export type AuctionRanges = Partial<
    Record<AuctionRangeKey, { min?: number; max?: number }>
>;
const RANGE_OPTION_TYPES: Record<Exclude<AuctionRangeKey, "price">, string> = {
    maxDamage: "공격",
    critical: "크리티컬",
    balance: "밸런스",
    defense: "방어력",
    protection: "보호",
};

type RangedListing = {
    auction_price_per_unit: number;
    item_option?: ItemOption[] | null;
};

function readRangeValue(item: RangedListing, key: AuctionRangeKey) {
    if (key === "price") return item.auction_price_per_unit;
    const option = item.item_option?.find(
        ({ option_type }) => option_type === RANGE_OPTION_TYPES[key]
    );
    return parseFloat(option?.option_value2 || option?.option_value || "");
}

/** A listing without the value never matches: NaN fails every comparison. */
export function matchesAuctionRanges(
    item: RangedListing,
    ranges: AuctionRanges
) {
    return Object.entries(ranges).every(([key, { min, max }]) => {
        const value = readRangeValue(item, key as AuctionRangeKey);
        return value >= (min ?? -Infinity) && value <= (max ?? Infinity);
    });
}

export function prepareAuctionResults<T extends AuctionListing>(items: T[]) {
    const validItems = items
        .filter(
            item =>
                Number.isFinite(item.auction_price_per_unit) &&
                item.auction_price_per_unit > 0 &&
                Number.isFinite(item.item_count) &&
                item.item_count > 0
        )
        .sort((a, b) => a.auction_price_per_unit - b.auction_price_per_unit);

    if (validItems.length === 0) {
        return { items: validItems, summary: null as AuctionSummary | null };
    }

    const middle = Math.floor(validItems.length / 2);
    const medianUnitPrice =
        validItems.length % 2 === 1
            ? validItems[middle].auction_price_per_unit
            : (validItems[middle - 1].auction_price_per_unit +
                  validItems[middle].auction_price_per_unit) /
              2;

    return {
        items: validItems,
        summary: {
            lowestUnitPrice: validItems[0].auction_price_per_unit,
            medianUnitPrice,
            listingCount: validItems.length,
            totalQuantity: validItems.reduce(
                (sum, item) => sum + item.item_count,
                0
            ),
        } satisfies AuctionSummary,
    };
}

export function prepareRecentSales(sales: AuctionSale[]) {
    const validSales = sales
        .filter(
            sale =>
                Number.isFinite(sale.auction_price_per_unit) &&
                sale.auction_price_per_unit > 0 &&
                Number.isFinite(sale.item_count) &&
                sale.item_count > 0 &&
                Number.isFinite(Date.parse(sale.date_auction_buy)) &&
                sale.auction_buy_id.trim().length > 0
        )
        .sort(
            (a, b) =>
                Date.parse(b.date_auction_buy) -
                    Date.parse(a.date_auction_buy) ||
                a.auction_buy_id.localeCompare(b.auction_buy_id)
        );
    const prices = validSales
        .map(sale => sale.auction_price_per_unit)
        .sort((a, b) => a - b);
    const middle = Math.floor(prices.length / 2);
    const medianUnitPrice =
        prices.length < 3
            ? null
            : prices.length % 2 === 1
              ? prices[middle]
              : (prices[middle - 1] + prices[middle]) / 2;

    return {
        sales: validSales,
        summary: {
            transactionCount: validSales.length,
            totalQuantity: validSales.reduce(
                (sum, sale) => sum + sale.item_count,
                0
            ),
            medianUnitPrice,
        } satisfies RecentSalesSummary,
    };
}
