import type { ReactNode } from "react";

import { BUTTON } from "@/app/auction/auction-styles";

type PagerProps = {
    page: number;
    pageCount: number;
    onPage: (page: number) => void;
};

function Pager({ page, pageCount, onPage }: PagerProps) {
    const button = (label: string, icon: string, to: number, extra = "") => (
        <button
            type="button"
            aria-label={label}
            className={`${BUTTON} px-2.5 text-xs ${extra}`}
            disabled={to < 1 || to > pageCount || to === page}
            onClick={() => {
                onPage(to);
                // The first and last page disable the button that reached them.
                if (to === 1 || to === pageCount)
                    document
                        .getElementById("auction-listings")
                        ?.focus({ preventScroll: true });
            }}
        >
            <span aria-hidden="true">{icon}</span>
        </button>
    );
    return (
        <nav
            aria-label="쪽 이동"
            className="flex flex-1 items-center justify-center gap-1"
        >
            {button("처음 쪽", "|◀", 1, "max-sm:hidden")}
            {button("이전 쪽", "◀", page - 1)}
            <span className="px-2 whitespace-nowrap tabular-nums">
                [ {page} / {pageCount} ]
            </span>
            {button("다음 쪽", "▶", page + 1)}
            {button("마지막 쪽", "▶|", pageCount, "max-sm:hidden")}
        </nav>
    );
}

/** The bar that stays in view: listing count, pages, and the comparison. */
export function AuctionBottomBar({
    listingCount,
    children,
    ...pager
}: PagerProps & { listingCount: number; children?: ReactNode }) {
    return (
        <footer className="sticky bottom-0 z-30 flex flex-wrap items-center gap-2 border-t border-base-content/20 bg-base-200 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:p-3">
            {listingCount > 0 && (
                <span className="text-sm text-base-content/70 max-md:w-full max-md:text-center">
                    매물 {listingCount.toLocaleString("ko-KR")}개
                </span>
            )}
            <Pager {...pager} />
            {children}
        </footer>
    );
}
