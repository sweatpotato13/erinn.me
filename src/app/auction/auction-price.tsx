import { formatAuctionPrice } from "@/lib/auction-market";

/** The client's per-magnitude price colours, darkened for the light page. */
function priceTone(value: number) {
    if (value < 1e4) return "";
    if (value < 1e8) return "text-sky-700";
    return value < 1e10 ? "text-red-600" : "text-amber-700";
}

export function AuctionPrice({ value }: { value: number }) {
    return (
        <span className={`tabular-nums ${priceTone(value)}`}>
            {formatAuctionPrice(value)} Gold
        </span>
    );
}
