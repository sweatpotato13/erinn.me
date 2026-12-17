import Image from "next/image";

import { AuctionPrice } from "@/app/auction/auction-price";
import { BUTTON, FRAME } from "@/app/auction/auction-styles";
import { AuctionWindow } from "@/app/auction/auction-window";
import type { AuctionItem } from "@/app/auction/types";
import OptionRenderer from "@/components/option-renderer/lazy";
import {
    formatAuctionDateTime,
    formatAuctionTimeLeft,
} from "@/lib/auction-market";
import { getItemImageUrl } from "@/lib/utils";

export function ItemIcon({
    item,
    size = 40,
}: {
    item: AuctionItem;
    size?: number;
}) {
    return (
        <span
            className={`relative flex shrink-0 items-center justify-center bg-black/80 ${FRAME}`}
            style={{ width: size + 6, height: size + 6 }}
        >
            <Image
                src={getItemImageUrl(item.item_name)}
                alt=""
                width={size}
                height={size}
                unoptimized
                className="max-h-full object-contain"
            />
            {item.item_count > 1 && (
                <span className="absolute top-0 left-0.5 text-xs text-white [text-shadow:0_0_2px_#000,0_0_2px_#000]">
                    {item.item_count}
                </span>
            )}
        </span>
    );
}

type ItemDetailProps = {
    item: AuctionItem;
    /** The market's lowest unit price, when the listing is the base item. */
    lowest?: { label: string; price: number } | null;
    compared: boolean;
    onToggleComparison: () => void;
};

function formatExpiry(expire: string) {
    return Number.isNaN(Date.parse(expire))
        ? "알 수 없음"
        : `${formatAuctionDateTime(expire)} (${formatAuctionTimeLeft(expire)})`;
}

function ItemPrices({
    item,
    lowest,
}: Pick<ItemDetailProps, "item" | "lowest">) {
    const prices = [
        ["판매가", item.auction_price_per_unit * item.item_count],
        ["(개당)", item.auction_price_per_unit],
        ...(lowest ? [[lowest.label, lowest.price] as const] : []),
    ] as const;
    return (
        <dl className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1">
            {prices.map(([label, price]) => (
                <div key={label} className="contents">
                    <dt>{label}</dt>
                    <dd className={`px-2 py-1 text-right ${FRAME}`}>
                        <AuctionPrice value={price} />
                    </dd>
                </div>
            ))}
        </dl>
    );
}

/** A listing's prices, expiry in Korean time, and in-game option tooltip. */
export function ItemDetail({ item, lowest }: ItemDetailProps) {
    return (
        <>
            <h3 className="text-center font-bold break-keep [overflow-wrap:anywhere]">
                {item.item_display_name}
            </h3>
            <div className="my-3 flex gap-4">
                <ItemIcon item={item} size={72} />
                <ItemPrices item={item} lowest={lowest} />
            </div>
            <p className="mb-3 text-sm text-base-content/70">
                만료: {formatExpiry(item.date_auction_expire)}
            </p>
            {item.item_option?.length ? (
                <OptionRenderer options={item.item_option} switchable />
            ) : (
                <p className="p-4 text-center">옵션이 없습니다.</p>
            )}
        </>
    );
}

export function CompareToggle({
    compared,
    onToggleComparison,
    className = "",
}: Pick<ItemDetailProps, "compared" | "onToggleComparison"> & {
    className?: string;
}) {
    return (
        <button
            type="button"
            className={`${BUTTON} ${className}`}
            onClick={onToggleComparison}
        >
            {compared ? "비교에서 빼기" : "비교에 담기"}
        </button>
    );
}

/** The detail as a window, for screens without room beside the list. */
export function ItemDetailWindow(
    props: ItemDetailProps & {
        /** Why the listing could not be added to the comparison. */
        notice?: string | null;
        onClose: () => void;
    }
) {
    return (
        <AuctionWindow
            title="아이템 상세 정보"
            onClose={props.onClose}
            footer={
                <>
                    {props.notice && (
                        <p role="alert" className="w-full text-center text-sm">
                            {props.notice}
                        </p>
                    )}
                    <CompareToggle {...props} className="min-w-28" />
                    <button
                        type="button"
                        className={`${BUTTON} min-w-28`}
                        onClick={props.onClose}
                    >
                        닫기
                    </button>
                </>
            }
        >
            <ItemDetail {...props} />
        </AuctionWindow>
    );
}
