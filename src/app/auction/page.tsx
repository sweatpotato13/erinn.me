"use client";

import { Suspense, useRef, useState } from "react";

import { AuctionCategoryTree } from "@/app/auction/auction-category-tree";
import {
    AuctionControls,
    AuctionFeedback,
    AuctionShareButton,
} from "@/app/auction/auction-controls";
import { AuctionOptionControls } from "@/app/auction/auction-option-controls";
import {
    AuctionPresetsDialog,
    AuctionPresetToolbar,
} from "@/app/auction/auction-presets-dialog";
import {
    AuctionResults,
    ItemOptionsDialog,
} from "@/app/auction/auction-results";
import { COLUMNS, FRAME } from "@/app/auction/auction-styles";
import {
    FavoritesDialog,
    FavoriteToolbar,
} from "@/app/auction/favorites-dialog";
import type { AuctionItem, Favorite } from "@/app/auction/types";
import { useAuctionPresets } from "@/app/auction/use-auction-presets";
import { useAuctionSearch } from "@/app/auction/use-auction-search";
import { useAuctionSuggestions } from "@/app/auction/use-auction-suggestions";
import {
    type AuctionUrlFeedback,
    type AuctionUrlSearch,
    useAuctionUrlState,
} from "@/app/auction/use-auction-url-state";
import {
    type ComparisonSelection,
    useComparisonSelection,
} from "@/app/auction/use-comparison-selection";
import {
    parseStoredFavorites,
    useFavorites,
} from "@/app/auction/use-favorites";
import { useRecentSales } from "@/app/auction/use-recent-sales";
import { categories } from "@/constant/categories";
import type { AuctionOptionFilters } from "@/lib/auction-options";

export { parseStoredFavorites };

type AuctionViewProps = {
    searchTerm: string;
    selectedCategory: string;
    showFavorites: boolean;
    showPresets: boolean;
    openItem: AuctionItem | null;
    currentPage: number;
    suggestions: ReturnType<typeof useAuctionSuggestions>;
    favorites: ReturnType<typeof useFavorites>;
    presets: ReturnType<typeof useAuctionPresets>;
    auction: ReturnType<typeof useAuctionSearch>;
    recentSales: ReturnType<typeof useRecentSales>;
    searchLoading: boolean;
    canShare: boolean;
    sharing: boolean;
    feedback: AuctionUrlFeedback | null;
    optionFilters: AuctionOptionFilters;
    activeSearch: AuctionUrlSearch | null;
    comparison: ComparisonSelection;
    setSearchTerm: (value: string) => void;
    onSearch: (itemName: string) => void;
    onSelectCategory: (category: string) => void;
    onReset: () => void;
    setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
    onApplyOptionFilters: (filters: AuctionOptionFilters) => void;
    onChangeOptionFilters: (filters: AuctionOptionFilters) => void;
    onShare: () => void;
    onLoadPreset: (search: AuctionUrlSearch) => void;
    onSelectFavorite: (favorite: Favorite) => void;
    onShowFavorites: (show: boolean) => void;
    onShowPresets: (show: boolean) => void;
    onOpenItem: (item: AuctionItem | null) => void;
    onToggleComparison: (item: AuctionItem) => void;
    onRemoveComparison: (item: AuctionItem) => void;
    onClearComparison: () => void;
    favoritesTriggerRef: React.RefObject<HTMLButtonElement | null>;
    presetsTriggerRef: React.RefObject<HTMLButtonElement | null>;
};

/**
 * Renders the auction page view, including controls, favorites, results, and dialogs.
 *
 * @param props - State and event handlers used to render and interact with the auction view
 * @returns The auction page view
 */
function AuctionPageView(props: AuctionViewProps) {
    return (
        <div className="mx-auto max-w-[160rem] px-2 py-4 md:px-6 md:py-6">
            <div className={`bg-base-100 shadow-xl ${FRAME}`}>
                <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-base-content/20 px-4 py-2">
                    <h1 className="mr-auto font-bold">
                        <span aria-hidden="true">⚖</span> 경매장
                    </h1>
                    {props.auction.refreshedAt && (
                        <p className="text-sm text-base-content/70">
                            게임 데이터는 평균 10분 뒤 반영됩니다.
                        </p>
                    )}
                    <AuctionShareButton {...props} />
                </header>
                <div className={`grid gap-2 p-2 md:p-3 ${COLUMNS}`}>
                    <div className="grid grid-cols-2 gap-1 md:grid-cols-1">
                        <FavoriteToolbar
                            addButtonText={props.favorites.addButtonText}
                            onAdd={() =>
                                props.favorites.add(
                                    props.searchTerm,
                                    props.selectedCategory
                                )
                            }
                            onShow={() => props.onShowFavorites(true)}
                            showButtonRef={props.favoritesTriggerRef}
                        />
                        <AuctionPresetToolbar
                            onShow={() => props.onShowPresets(true)}
                            triggerRef={props.presetsTriggerRef}
                        />
                    </div>
                    <AuctionControls {...props} loading={props.searchLoading} />
                </div>
                <AuctionFeedback feedback={props.feedback} />
                <div className="px-2 pb-2 md:px-3 md:pb-3">
                    <AuctionOptionControls
                        filters={props.optionFilters}
                        onApply={props.onApplyOptionFilters}
                        onChange={props.onChangeOptionFilters}
                    />
                </div>
                {props.showFavorites && (
                    <FavoritesDialog
                        favorites={props.favorites.favorites}
                        onSelect={props.onSelectFavorite}
                        onRemove={props.favorites.remove}
                        onClose={() => props.onShowFavorites(false)}
                        triggerRef={props.favoritesTriggerRef}
                    />
                )}
                {props.showPresets && (
                    <AuctionPresetsDialog
                        activeSearch={props.activeSearch}
                        presets={props.presets}
                        onLoad={props.onLoadPreset}
                        onClose={() => props.onShowPresets(false)}
                        triggerRef={props.presetsTriggerRef}
                    />
                )}
                <div
                    className={`grid border-t border-base-content/20 ${COLUMNS}`}
                >
                    <AuctionCategoryTree
                        selected={props.selectedCategory}
                        onSelect={props.onSelectCategory}
                    />
                    <div className="min-w-0 p-2 md:min-h-[38rem] xl:col-span-2">
                        <AuctionResults
                            {...props.auction}
                            currentPage={props.currentPage}
                            setCurrentPage={props.setCurrentPage}
                            onSort={props.auction.sortByPrice}
                            onItemClick={props.onOpenItem}
                            comparisonItems={props.comparison.items}
                            comparisonNotice={props.comparison.notice}
                            onToggleComparison={props.onToggleComparison}
                            onRemoveComparison={props.onRemoveComparison}
                            onClearComparison={props.onClearComparison}
                            recentSales={props.recentSales}
                            optionFilters={props.optionFilters}
                        />
                    </div>
                </div>
                {props.openItem && (
                    <ItemOptionsDialog
                        item={props.openItem}
                        onClose={() => props.onOpenItem(null)}
                    />
                )}
            </div>
        </div>
    );
}

type AuctionSearchLifecycleProps = {
    setSearchTerm: (value: string) => void;
    setSelectedCategory: (value: string) => void;
    setCurrentPage: (value: number) => void;
    setShowFavorites: (value: boolean) => void;
    setShowPresets: (value: boolean) => void;
    setOpenItem: (value: AuctionItem | null) => void;
    clearComparison: () => void;
};

function useAuctionSearchLifecycle(props: AuctionSearchLifecycleProps) {
    const auction = useAuctionSearch();
    const recentSales = useRecentSales();
    const restoreSearch = (search: AuctionUrlSearch | null) => {
        const itemName = search?.itemName ?? "";
        const category = search?.category ?? categories[0];
        props.setSearchTerm(itemName);
        props.setSelectedCategory(category);
        props.setCurrentPage(1);
        props.setShowFavorites(false);
        props.setShowPresets(false);
        props.setOpenItem(null);
        props.clearComparison();
        if (!search) {
            auction.reset();
            void recentSales.search("");
            return;
        }
        void Promise.allSettled([
            auction.search(itemName, category, search.optionFilters),
            recentSales.search(itemName),
        ]);
    };
    const urlState = useAuctionUrlState(restoreSearch);
    const optionFilters = urlState.search?.optionFilters ?? {};
    const selectFavorite = (favorite: Favorite) => {
        urlState.commit(favorite.itemName, favorite.category, optionFilters);
        props.setShowFavorites(false);
    };
    const search = (itemName: string, category: string) =>
        urlState.commit(itemName, category, optionFilters);
    /** Lists a category at once. Relic, echostone and totem conditions name their own target. */
    const selectCategory = (category: string) => {
        if (category === categories[0]) {
            props.setSelectedCategory(category);
            return;
        }
        const filters = { ...optionFilters };
        delete filters.echostone;
        delete filters.murias;
        delete filters.totem;
        urlState.commit("", category, filters);
    };
    const changeOptionFilters = (filters: AuctionOptionFilters) => {
        if (!urlState.search) return;
        urlState.commit(
            urlState.search.itemName,
            urlState.search.category,
            filters
        );
    };
    return {
        auction,
        changeOptionFilters,
        optionFilters,
        recentSales,
        search,
        selectCategory,
        selectFavorite,
        urlState,
    };
}

/**
 * Renders the auction search page and manages its search, favorites, pagination, and item options state.
 */
function AuctionPageContent() {
    const [currentPage, setCurrentPage] = useState(1);
    const [selectedCategory, setSelectedCategory] = useState(categories[0]);
    const [searchTerm, setSearchTerm] = useState("");
    const [showFavorites, setShowFavorites] = useState(false);
    const [showPresets, setShowPresets] = useState(false);
    const [openItem, setOpenItem] = useState<AuctionItem | null>(null);
    const { comparison, toggleComparison, removeComparison, clearComparison } =
        useComparisonSelection();
    const favoritesTriggerRef = useRef<HTMLButtonElement>(null);
    const presetsTriggerRef = useRef<HTMLButtonElement>(null);
    const suggestions = useAuctionSuggestions(searchTerm);
    const favorites = useFavorites();
    const presets = useAuctionPresets();
    const {
        auction,
        changeOptionFilters,
        optionFilters,
        recentSales,
        search,
        selectCategory,
        selectFavorite,
        urlState,
    } = useAuctionSearchLifecycle({
        setSearchTerm,
        setSelectedCategory,
        setCurrentPage,
        setShowFavorites,
        setShowPresets,
        setOpenItem,
        clearComparison,
    });
    return (
        <AuctionPageView
            {...{
                searchTerm,
                selectedCategory,
                showFavorites,
                showPresets,
                openItem,
            }}
            {...{
                currentPage,
                suggestions,
                favorites,
                presets,
                auction,
                recentSales,
            }}
            comparison={comparison}
            searchLoading={auction.loading || recentSales.loading}
            canShare={urlState.canShare}
            sharing={urlState.sharing}
            feedback={urlState.feedback}
            optionFilters={optionFilters}
            activeSearch={urlState.canShare ? urlState.search : null}
            favoritesTriggerRef={favoritesTriggerRef}
            presetsTriggerRef={presetsTriggerRef}
            {...{ setSearchTerm, setCurrentPage }}
            onSearch={itemName => {
                suggestions.dismiss();
                search(itemName, selectedCategory);
            }}
            onSelectCategory={selectCategory}
            onReset={urlState.reset}
            onApplyOptionFilters={filters =>
                urlState.commit(searchTerm, selectedCategory, filters)
            }
            onChangeOptionFilters={changeOptionFilters}
            onShare={() => void urlState.share()}
            onLoadPreset={search =>
                urlState.commit(
                    search.itemName,
                    search.category,
                    search.optionFilters
                )
            }
            onSelectFavorite={selectFavorite}
            onShowFavorites={show => {
                setShowFavorites(show);
                if (show) setShowPresets(false);
            }}
            onShowPresets={show => {
                setShowPresets(show);
                if (show) setShowFavorites(false);
            }}
            onOpenItem={setOpenItem}
            onToggleComparison={toggleComparison}
            onRemoveComparison={removeComparison}
            onClearComparison={clearComparison}
        />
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
