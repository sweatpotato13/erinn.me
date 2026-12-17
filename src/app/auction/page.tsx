"use client";

import { Suspense, useRef, useState } from "react";

import { AuctionBottomBar } from "@/app/auction/auction-bottom-bar";
import { AuctionCategoryTree } from "@/app/auction/auction-category-tree";
import { AuctionComparison } from "@/app/auction/auction-comparison";
import { AuctionConditions } from "@/app/auction/auction-conditions";
import {
    AuctionControls,
    AuctionFeedback,
    AuctionSearchOptions,
    AuctionShareButton,
} from "@/app/auction/auction-controls";
import {
    FavoriteManageWindow,
    FavoriteRegisterWindow,
    FavoriteShortcuts,
} from "@/app/auction/auction-favorites";
import {
    CompareToggle,
    ItemDetail,
    ItemDetailWindow,
} from "@/app/auction/auction-item-detail";
import {
    AuctionMarketLine,
    lowestPriceLabel,
} from "@/app/auction/auction-market-line";
import { toOptionRows } from "@/app/auction/auction-option-rows";
import { AuctionOptionWindow } from "@/app/auction/auction-option-window";
import { AuctionResults } from "@/app/auction/auction-results";
import { AuctionStatus } from "@/app/auction/auction-status";
import { BUTTON, COLUMNS, FRAME } from "@/app/auction/auction-styles";
import type { AuctionItem } from "@/app/auction/types";
import { useAuctionFavorites } from "@/app/auction/use-auction-favorites";
import { useAuctionScreen } from "@/app/auction/use-auction-screen";
import {
    type AuctionSortKey,
    useAuctionSearch,
} from "@/app/auction/use-auction-search";
import { useAuctionSuggestions } from "@/app/auction/use-auction-suggestions";
import {
    type AuctionUrlSearch,
    useAuctionUrlState,
} from "@/app/auction/use-auction-url-state";
import { useComparisonSelection } from "@/app/auction/use-comparison-selection";
import { useRecentSales } from "@/app/auction/use-recent-sales";
import { categories } from "@/constant/categories";
import type { AuctionRanges } from "@/lib/auction-market";
import type { AuctionOptionFilters } from "@/lib/auction-options";
import { setAuctionSearchUrl } from "@/lib/auction-url";

const ALL_CATEGORIES = categories[0];

/**
 * Owns the searched state. The URL is the source of truth: every search changes
 * it, and restoring it is the only place that requests listings.
 */
function useAuctionPage() {
    const [currentPage, setCurrentPage] = useState(1);
    const [selectedCategory, setSelectedCategory] = useState(ALL_CATEGORIES);
    const [searchTerm, setSearchTerm] = useState("");
    const [openItem, setOpenItem] = useState<AuctionItem | null>(null);
    const [openWindow, setOpenWindow] = useState<
        "register" | "manage" | "options" | null
    >(null);
    const [reviewedFavorite, setReviewedFavorite] = useState<string>();
    // Ranges are not in the URL, so a search that keeps them hands them over here.
    const nextRanges = useRef<AuctionRanges>({});
    const suggestions = useAuctionSuggestions(searchTerm);
    const comparison = useComparisonSelection();
    const auction = useAuctionSearch();
    const recentSales = useRecentSales();
    const favorites = useAuctionFavorites();
    const restoreSearch = (search: AuctionUrlSearch | null) => {
        const itemName = search?.itemName ?? "";
        const category = search?.category ?? ALL_CATEGORIES;
        const ranges = nextRanges.current;
        nextRanges.current = {};
        setSearchTerm(itemName);
        setSelectedCategory(category);
        setCurrentPage(1);
        setOpenWindow(null);
        setOpenItem(null);
        comparison.clearComparison();
        if (!search) {
            auction.reset();
            void recentSales.search("");
            return;
        }
        void Promise.allSettled([
            auction.search(itemName, category, search.optionFilters, ranges),
            recentSales.search(itemName),
        ]);
    };
    const urlState = useAuctionUrlState(restoreSearch);
    const optionFilters = urlState.search?.optionFilters ?? {};
    const search = (
        itemName: string,
        filters = optionFilters,
        category = selectedCategory
    ) => {
        suggestions.dismiss();
        urlState.commit(itemName, category, filters);
    };
    /** Ranges alone narrow the loaded listings; other conditions need a new search. */
    const applyConditions = (
        filters: AuctionOptionFilters,
        ranges: AuctionRanges,
        itemName: string,
        category: string
    ): string | null => {
        const active = urlState.search;
        if (
            active?.itemName === itemName.trim() &&
            active.category === category &&
            JSON.stringify(active.optionFilters) === JSON.stringify(filters) &&
            !auction.errorMessage
        ) {
            auction.applyRanges(ranges);
            setCurrentPage(1);
            return null;
        }
        const { echostone, murias, totem } = filters;
        if (
            !itemName.trim() &&
            category === ALL_CATEGORIES &&
            !(echostone || murias || totem)
        )
            return "아이템 이름이나 카테고리를 먼저 정해주세요.";
        nextRanges.current = ranges;
        search(itemName, filters, category);
        return null;
    };
    return {
        applyConditions,
        ...{ auction, comparison, favorites, openItem, openWindow },
        ...{
            optionFilters,
            reviewedFavorite,
            recentSales,
            search,
            searchTerm,
            selectedCategory,
            suggestions,
        },
        ...{ setOpenItem, setOpenWindow, setSearchTerm, urlState },
        activeSearch: urlState.canShare ? urlState.search : null,
        currentPage,
        setCurrentPage,
        /** Lists a category at once. Conditions that name their own target item would override it. */
        selectCategory: (category: string) => {
            if (category === ALL_CATEGORIES) {
                setSelectedCategory(category);
                return;
            }
            const filters = { ...optionFilters };
            delete filters.echostone;
            delete filters.murias;
            delete filters.totem;
            search("", filters, category);
        },
        /** Opens the favourites, at one whose conditions need a look if named. */
        manageFavorites: (name?: string) => {
            setReviewedFavorite(name);
            setOpenWindow("manage");
        },
        /** Repeats the active search, not the text being typed. */
        searchAgain: (filters = optionFilters) => {
            if (!urlState.search) return;
            const { itemName, category } = urlState.search;
            search(itemName, filters, category);
        },
    };
}

type PageModel = ReturnType<typeof useAuctionPage>;

/** Pages the shown listings and picks the one whose detail is docked. */
function useListingPages(model: PageModel) {
    const { wide, pageSize } = useAuctionScreen();
    const { items } = model.auction;
    const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
    const page = Math.min(model.currentPage, pageCount);
    const pageItems = items.slice((page - 1) * pageSize, page * pageSize);
    const { openItem } = model;
    const dockedItem =
        openItem && items.includes(openItem)
            ? openItem
            : (pageItems[0] ?? null);
    return {
        wide,
        page,
        pageCount,
        pageItems,
        detailItem: wide ? dockedItem : openItem,
        onPage: (next: number) => {
            model.setCurrentPage(next);
            const list = document.getElementById("auction-listings");
            // Back to the first row, unless the list's top is still on screen.
            if (list && list.getBoundingClientRect().top < 0)
                list.scrollIntoView({ block: "start" });
        },
    };
}

/** Totem conditions and an echostone without a colour search a category, so a name would be dropped. */
function keepsItemName({ totem, echostone }: AuctionOptionFilters) {
    return !totem && !(echostone && !echostone.color);
}

function AuctionHeader({ model }: { model: PageModel }) {
    const { urlState } = model;
    return (
        <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-base-content/20 px-4 py-2">
            <h1 className="mr-auto font-bold">
                <span aria-hidden="true">⚖</span> 경매장
            </h1>
            {model.auction.refreshedAt && (
                <p className="text-sm text-base-content/70 max-sm:order-last max-sm:w-full">
                    게임 데이터는 평균 10분 뒤 반영됩니다.
                </p>
            )}
            <AuctionShareButton
                canShare={urlState.canShare}
                sharing={urlState.sharing}
                onShare={() => void urlState.share()}
            />
        </header>
    );
}

function AuctionShortcuts({ model }: { model: PageModel }) {
    return (
        <FavoriteShortcuts
            favorites={model.favorites.favorites}
            onSearch={({ itemName, category, optionFilters }) =>
                model.search(itemName, optionFilters, category)
            }
            onReview={model.manageFavorites}
        />
    );
}

function AuctionListings({
    model,
    pages,
}: {
    model: PageModel;
    pages: ReturnType<typeof useListingPages>;
}) {
    const { auction, comparison, optionFilters } = model;
    const waiting =
        auction.loading ||
        Boolean(auction.errorMessage) ||
        auction.loadedItemCount === 0;
    return (
        <AuctionResults
            {...auction}
            pageItems={pages.pageItems}
            currentItem={pages.wide ? pages.detailItem : null}
            comparisonItems={comparison.comparison.items}
            canSelectItem={keepsItemName(optionFilters)}
            onSort={(key: AuctionSortKey) => {
                auction.sortBy(key);
                model.setCurrentPage(1);
            }}
            onSelectItem={itemName => model.search(itemName)}
            onOpenItem={model.setOpenItem}
            onToggleComparison={comparison.toggleComparison}
        >
            {waiting ? (
                <AuctionStatus
                    {...{ auction }}
                    activeSearch={model.activeSearch}
                    suggestions={model.suggestions.suggestions}
                    searchTerm={model.searchTerm}
                    onRetry={() => model.searchAgain()}
                    onClearOptions={() => model.searchAgain({})}
                    onSelectItem={itemName => model.search(itemName)}
                >
                    {!pages.wide && (
                        <div className="p-2">
                            <AuctionShortcuts model={model} />
                        </div>
                    )}
                </AuctionStatus>
            ) : undefined}
        </AuctionResults>
    );
}

/** The selected listing: docked beside the list when there is room, else a window. */
function AuctionDetail({
    model,
    pages,
}: {
    model: PageModel;
    pages: ReturnType<typeof useListingPages>;
}) {
    const { auction, comparison } = model;
    const item = pages.detailItem;
    const detail = item && {
        item,
        lowest:
            auction.summary && item.item_name === auction.baseItemName
                ? {
                      label: lowestPriceLabel(
                          auction.hasMore,
                          model.optionFilters
                      ),
                      price: auction.summary.lowestUnitPrice,
                  }
                : null,
        compared: comparison.comparison.items.includes(item),
        onToggleComparison: () => comparison.toggleComparison(item),
    };
    if (!pages.wide)
        return detail ? (
            <ItemDetailWindow
                {...detail}
                onClose={() => model.setOpenItem(null)}
            />
        ) : null;
    const title = model.activeSearch ? "아이템 상세 정보" : "즐겨찾기";
    return (
        <aside
            aria-label={title}
            className="relative border-l border-base-content/20"
        >
            <h2 className="flex min-h-9 items-center justify-center border-b border-base-content/20 bg-base-200">
                {title}
            </h2>
            <div className="absolute inset-x-0 top-9 bottom-0 overflow-y-auto p-4">
                {!model.activeSearch && <AuctionShortcuts model={model} />}
                {detail && (
                    <>
                        <ItemDetail {...detail} />
                        <CompareToggle {...detail} className="mt-3 w-full" />
                    </>
                )}
            </div>
        </aside>
    );
}

function AuctionPageContent() {
    const model = useAuctionPage();
    const pages = useListingPages(model);
    const registerTriggerRef = useRef<HTMLButtonElement>(null);
    const manageTriggerRef = useRef<HTMLButtonElement>(null);
    const optionsTriggerRef = useRef<HTMLButtonElement>(null);
    const { auction, comparison, optionFilters, recentSales, search } = model;
    const close = () => model.setOpenWindow(null);
    return (
        <div className="mx-auto max-w-[160rem] px-2 py-4 md:px-6 md:py-6">
            <p role="status" className="sr-only">
                {auction.loading
                    ? "매물을 불러오는 중입니다."
                    : auction.refreshedAt &&
                      `매물 ${auction.items.length}개를 찾았습니다.`}
            </p>
            <div className={`bg-base-100 shadow-xl ${FRAME}`}>
                <AuctionHeader model={model} />
                <div className={`grid gap-2 p-2 md:p-3 ${COLUMNS}`}>
                    <div className="grid grid-cols-2 gap-1 md:grid-cols-1">
                        <button
                            ref={registerTriggerRef}
                            type="button"
                            className={BUTTON}
                            onClick={() => model.setOpenWindow("register")}
                        >
                            즐겨찾기 등록
                        </button>
                        <button
                            ref={manageTriggerRef}
                            type="button"
                            className={BUTTON}
                            onClick={() => model.manageFavorites()}
                        >
                            즐겨찾기 관리
                        </button>
                    </div>
                    <AuctionControls
                        searchTerm={model.searchTerm}
                        setSearchTerm={model.setSearchTerm}
                        suggestions={model.suggestions}
                        loading={auction.loading || recentSales.loading}
                        onSearch={itemName => search(itemName)}
                        onReset={model.urlState.reset}
                    >
                        <AuctionMarketLine
                            {...{ auction, recentSales, optionFilters }}
                        />
                    </AuctionControls>
                    <AuctionSearchOptions
                        exactNameOnly={auction.exactNameOnly}
                        onExactNameOnly={exactNameOnly => {
                            auction.setExactNameOnly(exactNameOnly);
                            model.setCurrentPage(1);
                        }}
                        conditionCount={
                            toOptionRows(optionFilters, auction.ranges).length
                        }
                        onOpenOptions={() => model.setOpenWindow("options")}
                        triggerRef={optionsTriggerRef}
                    />
                </div>
                <AuctionFeedback feedback={model.urlState.feedback} />
                <AuctionConditions
                    filters={optionFilters}
                    ranges={auction.ranges}
                    onChange={(filters, ranges) => {
                        const active = model.urlState.search;
                        if (active)
                            model.applyConditions(
                                filters,
                                ranges,
                                active.itemName,
                                active.category
                            );
                    }}
                />
                <div className="px-2 pb-2 empty:hidden md:px-3 md:pb-3">
                    <AuctionComparison
                        items={comparison.comparison.items}
                        notice={comparison.comparison.notice}
                        onRemove={comparison.removeComparison}
                        onClear={comparison.clearComparison}
                    />
                </div>
                <div
                    className={`grid border-t border-base-content/20 ${COLUMNS}`}
                >
                    <AuctionCategoryTree
                        selected={model.selectedCategory}
                        onSelect={model.selectCategory}
                    />
                    <AuctionListings {...{ model, pages }} />
                    <AuctionDetail {...{ model, pages }} />
                </div>
                <AuctionBottomBar
                    listingCount={auction.items.length}
                    page={pages.page}
                    pageCount={pages.pageCount}
                    onPage={pages.onPage}
                />
            </div>
            {model.openWindow === "options" && (
                <AuctionOptionWindow
                    filters={optionFilters}
                    ranges={auction.ranges}
                    onSearch={(filters, ranges) =>
                        model.applyConditions(
                            filters,
                            ranges,
                            model.searchTerm,
                            model.selectedCategory
                        )
                    }
                    onClose={close}
                    triggerRef={optionsTriggerRef}
                />
            )}
            {model.openWindow === "register" && (
                <FavoriteRegisterWindow
                    favorites={model.favorites}
                    // What "찾기" would search now, with target items resolved.
                    search={
                        setAuctionSearchUrl(new URL(window.location.href), {
                            itemName: model.searchTerm,
                            category: model.selectedCategory,
                            optionFilters,
                        }).search
                    }
                    onRegistered={({ kind, message }) =>
                        model.urlState.notify({
                            kind: kind === "warning" ? "info" : kind,
                            message,
                        })
                    }
                    onClose={close}
                    triggerRef={registerTriggerRef}
                />
            )}
            {model.openWindow === "manage" && (
                <FavoriteManageWindow
                    favorites={model.favorites}
                    initialName={model.reviewedFavorite}
                    onSearch={favorite =>
                        search(
                            favorite.itemName,
                            favorite.optionFilters,
                            favorite.category
                        )
                    }
                    onClose={close}
                    triggerRef={manageTriggerRef}
                />
            )}
        </div>
    );
}

export default function AuctionPage() {
    return (
        <Suspense
            fallback={
                <div className="p-6 text-center" role="status">
                    경매장 검색을 준비하고 있습니다.
                </div>
            }
        >
            <AuctionPageContent />
        </Suspense>
    );
}
