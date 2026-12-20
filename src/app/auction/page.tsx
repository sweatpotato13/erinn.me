"use client";

import { Gavel } from "lucide-react";
import { type RefObject, Suspense, useRef, useState } from "react";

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
import { BUTTON, COLUMNS } from "@/app/auction/auction-styles";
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
import { auctionFilterReference } from "@/lib/auction-filter-reference";
import type { AuctionRanges } from "@/lib/auction-market";
import type { AuctionOptionFilters } from "@/lib/auction-options";
import {
    DEFAULT_AUCTION_CATEGORY,
    setAuctionSearchUrl,
} from "@/lib/auction-url";

/** Drops the conditions that name their own target item and so override a typed one. */
function withoutTargets(filters: AuctionOptionFilters) {
    const rest = { ...filters };
    delete rest.echostone;
    delete rest.murias;
    delete rest.totem;
    return rest;
}

/**
 * Owns the searched state. The URL is the source of truth: every search changes
 * it, and restoring it is the only place that requests listings.
 */
function useAuctionPage() {
    const [currentPage, setCurrentPage] = useState(1);
    const [selectedCategory, setSelectedCategory] = useState(
        DEFAULT_AUCTION_CATEGORY
    );
    const [searchTerm, setSearchTerm] = useState("");
    const [openItem, setOpenItem] = useState<AuctionItem | null>(null);
    const [openWindow, setOpenWindow] = useState<
        "register" | "manage" | "options" | null
    >(null);
    const [reviewedFavorite, setReviewedFavorite] = useState<string>();
    // Ranges are not in the URL, so a search hands them only to its own restore.
    const nextRanges = useRef<{ key: string; ranges: AuctionRanges } | null>(
        null
    );
    const planSearch = (
        itemName: string,
        category: string,
        optionFilters: AuctionOptionFilters
    ) =>
        setAuctionSearchUrl(new URL(window.location.href), {
            itemName,
            category,
            optionFilters,
        });
    const suggestions = useAuctionSuggestions(searchTerm);
    const comparison = useComparisonSelection();
    const auction = useAuctionSearch();
    const recentSales = useRecentSales();
    const favorites = useAuctionFavorites();
    const restoreSearch = (search: AuctionUrlSearch | null) => {
        const itemName = search?.itemName ?? "";
        const category = search?.category ?? DEFAULT_AUCTION_CATEGORY;
        const staged = nextRanges.current;
        nextRanges.current = null;
        const ranges =
            staged?.key ===
            new URLSearchParams(window.location.search).toString()
                ? staged.ranges
                : {};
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
    const narrow = (ranges: AuctionRanges) => {
        auction.applyRanges(ranges);
        setCurrentPage(1);
    };
    /** Ranges alone narrow the loaded listings; other conditions need a new search. */
    const applyConditions = (
        filters: AuctionOptionFilters,
        ranges: AuctionRanges,
        itemName: string,
        category: string
    ): string | null => {
        const name = itemName.trim();
        const active = urlState.search;
        if (
            active?.itemName === name &&
            active.category === category &&
            JSON.stringify(active.optionFilters) === JSON.stringify(filters) &&
            !auction.errorMessage
        ) {
            narrow(ranges);
            return null;
        }
        const next = planSearch(name, category, filters);
        if (next.filterError) return next.filterError;
        // With a name given, only its length makes the search invalid.
        if (next.invalid && name)
            return "아이템 이름은 100자 이하로 입력해주세요.";
        if (!next.search) return "아이템 이름이나 카테고리를 먼저 정해주세요.";
        nextRanges.current = { key: next.url.searchParams.toString(), ranges };
        search(name, filters, category);
        return null;
    };
    return {
        applyConditions,
        narrow,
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
            // "전체" needs a name, so without one it clears the search.
            const name =
                category === DEFAULT_AUCTION_CATEGORY ? searchTerm.trim() : "";
            if (category === DEFAULT_AUCTION_CATEGORY && !name)
                urlState.reset();
            else search(name, withoutTargets(optionFilters), category);
        },
        /** Searches a typed or suggested name, even while a condition targets another item. */
        searchName: (itemName: string) => {
            const name = itemName.trim();
            const { echostone, murias, totem } = optionFilters;
            const overridden =
                (echostone || murias || totem) &&
                name &&
                name !== urlState.search?.itemName;
            if (overridden)
                // The target also chose the category.
                search(
                    name,
                    withoutTargets(optionFilters),
                    DEFAULT_AUCTION_CATEGORY
                );
            else search(name);
        },
        /** Narrows mixed listings to one item. */
        selectItem: (itemName: string) => {
            auction.setExactNameOnly(true);
            const { echostone } = optionFilters;
            // Every colour is listed by grade alone; a colour's name keeps the grade.
            const color =
                echostone &&
                !echostone.color &&
                auctionFilterReference.echostones.find(
                    ({ name }) => name === itemName
                )?.id;
            if (color)
                search(itemName, {
                    ...optionFilters,
                    echostone: { ...echostone, color },
                });
            else search(itemName);
        },
        /** Opens the favourites, at one whose conditions need a look if named. */
        manageFavorites: (name?: string) => {
            setReviewedFavorite(name);
            setOpenWindow("manage");
        },
        /** Repeats the active search, not the text being typed. */
        searchAgain: (filters: AuctionOptionFilters, ranges: AuctionRanges) => {
            if (!urlState.search) return;
            const { itemName, category } = urlState.search;
            nextRanges.current = {
                key: planSearch(
                    itemName,
                    category,
                    filters
                ).url.searchParams.toString(),
                ranges,
            };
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

function AuctionHeader({ model }: { model: PageModel }) {
    const { urlState } = model;
    return (
        <header className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-4">
            <h1 className="mr-auto flex items-center gap-2 text-xl font-bold md:text-2xl">
                <Gavel aria-hidden="true" className="text-teal-700" /> 경매장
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
            // Totem conditions search a category, so a name would be dropped.
            canSelectItem={!optionFilters.totem}
            onSort={(key: AuctionSortKey) => {
                auction.sortBy(key);
                model.setCurrentPage(1);
            }}
            onSelectItem={model.selectItem}
            onOpenItem={model.setOpenItem}
            onToggleComparison={comparison.toggleComparison}
        >
            {waiting ? (
                <AuctionStatus
                    {...{ auction }}
                    activeSearch={model.activeSearch}
                    suggestions={model.suggestions.suggestions}
                    searchTerm={model.searchTerm}
                    onRetry={() =>
                        model.searchAgain(optionFilters, auction.ranges)
                    }
                    onClearOptions={() => model.searchAgain({}, {})}
                    onSelectItem={model.searchName}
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
                notice={comparison.comparison.notice}
                onClose={() => model.setOpenItem(null)}
            />
        ) : null;
    const title = model.activeSearch ? "아이템 상세 정보" : "즐겨찾기";
    return (
        <aside
            aria-label={title}
            className="relative rounded-2xl border border-slate-200"
        >
            <h2 className="flex min-h-9 items-center justify-center rounded-t-xl border-b border-slate-200 bg-slate-100 text-sm text-slate-600">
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

type Triggers = Record<
    "register" | "manage" | "options",
    RefObject<HTMLButtonElement | null>
>;

function AuctionSearchRow({
    model,
    triggers,
}: {
    model: PageModel;
    triggers: Triggers;
}) {
    const { auction, optionFilters, recentSales } = model;
    return (
        <div className={`grid gap-2 pb-4 md:gap-3 ${COLUMNS}`}>
            <div className="grid grid-cols-2 gap-1 md:grid-cols-1">
                <button
                    ref={triggers.register}
                    type="button"
                    className={BUTTON}
                    onClick={() => model.setOpenWindow("register")}
                >
                    즐겨찾기 등록
                </button>
                <button
                    ref={triggers.manage}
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
                onSearch={model.searchName}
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
                triggerRef={triggers.options}
            />
        </div>
    );
}

/** The window opened from the search row; each returns focus to its button. */
function AuctionWindows({
    model,
    triggers,
}: {
    model: PageModel;
    triggers: Triggers;
}) {
    const { auction, optionFilters, search } = model;
    const close = () => model.setOpenWindow(null);
    return (
        <>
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
                    triggerRef={triggers.options}
                />
            )}
            {model.openWindow === "register" && (
                <FavoriteRegisterWindow
                    favorites={model.favorites}
                    // The shown search, or the typed one before any search.
                    search={
                        model.activeSearch ??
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
                    triggerRef={triggers.register}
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
                    triggerRef={triggers.manage}
                />
            )}
        </>
    );
}

function AuctionPageContent() {
    const model = useAuctionPage();
    const pages = useListingPages(model);
    const triggers = {
        register: useRef<HTMLButtonElement>(null),
        manage: useRef<HTMLButtonElement>(null),
        options: useRef<HTMLButtonElement>(null),
    };
    const { auction, comparison, optionFilters } = model;
    return (
        <div className="mx-auto max-w-[160rem] px-2 py-4 md:px-6 md:py-6">
            <p role="status" className="sr-only">
                {auction.loading
                    ? "매물을 불러오는 중입니다."
                    : auction.refreshedAt &&
                      `매물 ${auction.items.length}개를 찾았습니다.`}
            </p>
            <div className="bg-white text-[0.9375rem] text-slate-800 accent-teal-700">
                <AuctionHeader model={model} />
                <AuctionSearchRow {...{ model, triggers }} />
                <AuctionFeedback feedback={model.urlState.feedback} />
                <AuctionConditions
                    filters={optionFilters}
                    ranges={auction.ranges}
                    onChange={(filters, ranges) => {
                        const active = model.urlState.search;
                        if (!active) return;
                        // A range needs no request, even after a failed search.
                        if (
                            JSON.stringify(active.optionFilters) ===
                            JSON.stringify(filters)
                        )
                            model.narrow(ranges);
                        else
                            model.applyConditions(
                                filters,
                                ranges,
                                active.itemName,
                                active.category
                            );
                    }}
                />
                <div className={`grid gap-3 ${COLUMNS}`}>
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
                >
                    <AuctionComparison
                        items={comparison.comparison.items}
                        notice={comparison.comparison.notice}
                        onRemove={comparison.removeComparison}
                        onClear={comparison.clearComparison}
                    />
                </AuctionBottomBar>
            </div>
            <AuctionWindows {...{ model, triggers }} />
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
