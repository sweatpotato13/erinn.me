import type { ReactNode } from "react";

import { BUTTON, FRAME } from "@/app/auction/auction-styles";
import type { AuctionSearchModel } from "@/app/auction/use-auction-search";
import type { AuctionUrlSearch } from "@/app/auction/use-auction-url-state";
import { hasAuctionOptionFilters } from "@/lib/auction-options";

const MAX_SIMILAR_NAMES = 5;

type Props = {
    auction: Pick<AuctionSearchModel, "loading" | "errorMessage" | "hasMore">;
    activeSearch: AuctionUrlSearch | null;
    /** Names suggested for the text in the search box. */
    suggestions: string[];
    searchTerm: string;
    onRetry: () => void;
    onClearOptions: () => void;
    onSelectItem: (itemName: string) => void;
    /** Shown before the first search. */
    children?: ReactNode;
};

function NoListings(props: Props & { activeSearch: AuctionUrlSearch }) {
    const { activeSearch, searchTerm } = props;
    const similar =
        searchTerm === activeSearch.itemName
            ? props.suggestions
                  .filter(name => name !== activeSearch.itemName)
                  .slice(0, MAX_SIMILAR_NAMES)
            : [];
    if (props.auction.hasMore)
        return (
            <p className="font-bold">
                지금까지 불러온 매물 중에는 찾는 아이템이 없습니다.
            </p>
        );
    if (hasAuctionOptionFilters(activeSearch.optionFilters))
        return (
            <>
                <p className="font-bold">세부 옵션에 맞는 매물이 없습니다.</p>
                <button
                    type="button"
                    className={`${BUTTON} mt-4`}
                    onClick={props.onClearOptions}
                >
                    세부 옵션 해제하고 다시 검색
                </button>
            </>
        );
    if (similar.length)
        return (
            <>
                <p className="font-bold">이 이름으로 등록된 매물이 없습니다.</p>
                <p className="mt-1 text-base-content/70">
                    비슷한 이름으로 찾아보세요.
                </p>
                <ul className="mt-4 flex flex-wrap justify-center gap-2">
                    {similar.map(name => (
                        <li key={name}>
                            <button
                                type="button"
                                className={BUTTON}
                                onClick={() => props.onSelectItem(name)}
                            >
                                {name}
                            </button>
                        </li>
                    ))}
                </ul>
            </>
        );
    return <p className="font-bold">지금 등록된 매물이 없습니다.</p>;
}

/** What the listings area says before a search, while loading, and without results. */
export function AuctionStatus(props: Props) {
    const { auction, activeSearch } = props;
    const box = `m-2 px-4 py-12 text-center ${FRAME}`;
    if (auction.loading)
        return (
            <div className={box}>
                <span className="loading loading-spinner" aria-hidden="true" />
                <p className="mt-3">매물을 불러오는 중입니다.</p>
            </div>
        );
    if (auction.errorMessage)
        return (
            <div className={box} role="alert">
                <p className="font-bold">{auction.errorMessage}</p>
                <button
                    type="button"
                    className={`${BUTTON} mt-4`}
                    onClick={props.onRetry}
                >
                    다시 시도
                </button>
            </div>
        );
    if (activeSearch)
        return (
            <div className={box}>
                <NoListings {...props} activeSearch={activeSearch} />
            </div>
        );
    return (
        <>
            <p className={box}>아이템 이름이나 카테고리로 찾아보세요.</p>
            {props.children}
        </>
    );
}
