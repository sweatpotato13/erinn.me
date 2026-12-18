import {
    type Dispatch,
    type SetStateAction,
    useEffect,
    useRef,
    useState,
} from "react";

import type { AuctionItem, AuctionSummary } from "@/app/auction/types";
import { categories } from "@/constant/categories";
import {
    type AuctionRanges,
    matchesAuctionRanges,
    prepareAuctionResults,
} from "@/lib/auction-market";
import {
    appendAuctionOptionFilterQuery,
    type AuctionOptionFilters,
    AuctionOptionFiltersSchema,
    hasAuctionOptionFilters,
} from "@/lib/auction-options";

/**
 * Requests auction items filtered by category and, when provided, item name.
 *
 * @param itemName - The item name or keyword used to filter results.
 * @param category - The auction category used to select the search endpoint.
 * @returns The response from the auction API.
 */
const EMPTY_SEARCH_ERROR = "아이템명 또는 카테고리를 선택해주세요.";
const REQUEST_ERROR = "매물을 불러오지 못했습니다. 잠시 뒤 다시 시도해주세요.";
// ponytail: Bound anomalous cursor chains; fail closed instead of publishing partial results.
const MAX_FILTER_BATCHES = 100;

type AuctionSearchResponse = {
    items: Array<Omit<AuctionItem, "listingId">>;
    hasMore: boolean;
    nextCursor?: string | null;
    searchMode?: "fallback";
    evaluation?: {
        scannedCount: number;
        unevaluableCount: number;
    };
};

export type AuctionOptionEvaluation = {
    scannedCount: number;
    unevaluableCount: number;
    sourceComplete: true;
};

export type AuctionSortKey = "price" | "time";
type AuctionSort = { key: AuctionSortKey; direction: "asc" | "desc" };

export interface AuctionSearchModel {
    /** Listings shown: one item while a base item exists, ranged and sorted. */
    items: AuctionItem[];
    /** The searched name, once at least one listing carries exactly that name. */
    baseItemName: string | null;
    /** Market summary of the base item; ranges never change it. */
    summary: AuctionSummary | null;
    /** The base item only has option-free listings, so their prices compare. */
    baseItemPlain: boolean;
    /** Loaded item names with their listing counts, most listings first. */
    itemCounts: Array<[itemName: string, count: number]>;
    loadedItemCount: number;
    exactNameOnly: boolean;
    ranges: AuctionRanges;
    hasMore: boolean;
    refreshedAt: string | null;
    optionEvaluation: AuctionOptionEvaluation | null;
    errorMessage: string | null;
    loading: boolean;
    /** `loadMore` can fetch the listings that `hasMore` speaks of. */
    canLoadMore: boolean;
    loadingMore: boolean;
    loadMoreFailed: boolean;
    loadMore: () => Promise<void>;
    sort: AuctionSort;
    reset: () => void;
    search: (
        itemName: string,
        category: string,
        filters?: AuctionOptionFilters,
        ranges?: AuctionRanges
    ) => Promise<void>;
    sortBy: (key: AuctionSortKey) => void;
    setExactNameOnly: (exactNameOnly: boolean) => void;
    applyRanges: (ranges: AuctionRanges) => void;
}

export { prepareAuctionResults } from "@/lib/auction-market";

async function requestItems(
    itemName: string,
    category: string,
    signal: AbortSignal,
    filters: AuctionOptionFilters,
    cursor?: string,
    searchMode?: "fallback"
) {
    let endpoint: string;
    let params: URLSearchParams;
    if (category !== categories[0]) {
        endpoint = "/api/auction";
        params = new URLSearchParams({ auction_item_category: category });
        if (itemName !== "") params.set("item_name", itemName);
    } else {
        if (itemName === "") throw new Error(EMPTY_SEARCH_ERROR);
        endpoint = "/api/auction/keyword-search";
        params = new URLSearchParams({ keyword: itemName });
    }
    appendAuctionOptionFilterQuery(params, filters);
    if (cursor) params.set("cursor", cursor);
    if (searchMode) params.set("search_mode", searchMode);
    return fetch(`${endpoint}?${params}`, { signal });
}

type SearchActions = {
    isActive: () => boolean;
    commit: (results: {
        items: AuctionItem[];
        hasMore: boolean;
        refreshedAt: string;
        optionEvaluation: AuctionOptionEvaluation | null;
        nextPage: NextPage | null;
    }) => void;
    fail: (message: string) => void;
    finish: () => void;
};

type SearchRequest = {
    itemName: string;
    category: string;
    filters: AuctionOptionFilters;
    signal: AbortSignal;
};

/** Where an unfiltered search stopped, and the cursors it already used. */
type NextPage = Omit<SearchRequest, "signal"> & {
    searchId: number;
    cursor: string;
    searchMode: AuctionSearchResponse["searchMode"];
    usedCursors: string[];
};

async function requestSearchPage(
    request: SearchRequest,
    filtered: boolean,
    cursor?: string,
    searchMode?: AuctionSearchResponse["searchMode"]
) {
    const response = await requestItems(
        request.itemName,
        request.category,
        request.signal,
        request.filters,
        cursor,
        searchMode
    );
    if (!response.ok) throw new Error("네트워크 오류가 발생했습니다.");
    const value: unknown = await response.json();
    return filtered
        ? parseFilteredSearchResponse(value)
        : (value as AuctionSearchResponse);
}

async function collectSearchResults(
    request: SearchRequest,
    isActive: () => boolean
) {
    const filtered = hasAuctionOptionFilters(request.filters);
    const rawItems: Array<Omit<AuctionItem, "listingId">> = [];
    const seenCursors = new Set<string>();
    let cursor: string | undefined;
    let searchMode: AuctionSearchResponse["searchMode"];
    let hasMore = false;
    let scannedCount = 0;
    let unevaluableCount = 0;
    let batchCount = 0;

    do {
        if (filtered && batchCount >= MAX_FILTER_BATCHES) {
            throw new Error("경매장 페이지가 안전 한도를 초과했습니다.");
        }
        batchCount++;
        const data = await requestSearchPage(
            request,
            filtered,
            cursor,
            searchMode
        );
        if (!isActive()) return null;
        rawItems.push(...data.items);
        hasMore = data.hasMore;
        searchMode = data.searchMode;
        if (!filtered) {
            cursor = data.nextCursor ?? undefined;
            break;
        }
        scannedCount += data.evaluation!.scannedCount;
        unevaluableCount += data.evaluation!.unevaluableCount;
        if (!hasMore) break;
        const nextCursor = data.nextCursor;
        if (!nextCursor || seenCursors.has(nextCursor)) {
            throw new Error("잘못된 경매장 페이지 응답입니다.");
        }
        seenCursors.add(nextCursor);
        cursor = nextCursor;
    } while (hasMore);

    return {
        ...{ filtered, rawItems, hasMore, scannedCount, unevaluableCount },
        ...{ cursor, searchMode },
    };
}

function prepareCollectedResults(
    collected: NonNullable<Awaited<ReturnType<typeof collectSearchResults>>>,
    { itemName, category, filters }: SearchRequest,
    searchId: number
) {
    const items = collected.rawItems.map((item, index) => ({
        ...item,
        listingId: `${searchId}-${index}`,
    }));
    const { cursor, searchMode } = collected;
    return {
        nextPage:
            !collected.filtered && collected.hasMore && cursor
                ? {
                      ...{ itemName, category, filters, searchId },
                      ...{ cursor, searchMode, usedCursors: [] },
                  }
                : null,
        items: prepareAuctionResults(items).items,
        hasMore: collected.filtered ? false : collected.hasMore,
        refreshedAt: new Date().toISOString(),
        optionEvaluation: collected.filtered
            ? {
                  scannedCount: collected.scannedCount,
                  unevaluableCount: collected.unevaluableCount,
                  sourceComplete: true as const,
              }
            : null,
    };
}

async function executeSearch(
    itemName: string,
    category: string,
    filters: AuctionOptionFilters,
    searchId: number,
    controller: AbortController,
    actions: SearchActions
) {
    const request = { itemName, category, filters, signal: controller.signal };
    try {
        const collected = await collectSearchResults(request, actions.isActive);
        if (!collected || !actions.isActive()) return;
        actions.commit(prepareCollectedResults(collected, request, searchId));
    } catch (error) {
        if (controller.signal.aborted || !actions.isActive()) return;
        const isValidationError =
            error instanceof Error && error.message === EMPTY_SEARCH_ERROR;
        if (!isValidationError) {
            console.error("API 호출 중 오류가 발생했습니다:", error);
        }
        actions.fail(isValidationError ? EMPTY_SEARCH_ERROR : REQUEST_ERROR);
    } finally {
        if (actions.isActive()) actions.finish();
    }
}

function isNonNegativeInteger(value: unknown): value is number {
    return Number.isInteger(value) && (value as number) >= 0;
}

function parseFilteredSearchResponse(value: unknown): AuctionSearchResponse {
    if (!value || typeof value !== "object")
        throw new Error("잘못된 경매장 검색 응답입니다.");
    const response = value as Record<string, unknown>;
    const evaluation = response.evaluation as
        Record<string, unknown> | undefined;
    if (
        !Array.isArray(response.items) ||
        typeof response.hasMore !== "boolean" ||
        (response.nextCursor !== null &&
            typeof response.nextCursor !== "string") ||
        (response.searchMode !== undefined &&
            response.searchMode !== "fallback") ||
        !evaluation ||
        !isNonNegativeInteger(evaluation.scannedCount) ||
        !isNonNegativeInteger(evaluation.unevaluableCount)
    ) {
        throw new Error("잘못된 경매장 검색 응답입니다.");
    }
    return response as AuctionSearchResponse;
}

type AuctionSearchState = {
    loadedItems: AuctionItem[];
    hasMore: boolean;
    refreshedAt: string | null;
    optionEvaluation: AuctionOptionEvaluation | null;
    errorMessage: string | null;
    loading: boolean;
    nextPage: NextPage | null;
    loadingMore: boolean;
    loadMoreFailed: boolean;
};

const EMPTY_AUCTION_SEARCH_STATE: AuctionSearchState = {
    loadedItems: [],
    hasMore: false,
    refreshedAt: null,
    optionEvaluation: null,
    errorMessage: null,
    loading: false,
    nextPage: null,
    loadingMore: false,
    loadMoreFailed: false,
};

type SearchControls = {
    sequenceRef: { current: number };
    activeControllerRef: { current: AbortController | null };
    setState: Dispatch<SetStateAction<AuctionSearchState>>;
};

function createSearchActions(
    sequence: number,
    controls: SearchControls
): SearchActions {
    const { sequenceRef, activeControllerRef, setState } = controls;
    return {
        isActive: () => sequence === sequenceRef.current,
        commit: results =>
            setState({
                ...EMPTY_AUCTION_SEARCH_STATE,
                loadedItems: results.items,
                hasMore: results.hasMore,
                refreshedAt: results.refreshedAt,
                optionEvaluation: results.optionEvaluation,
                nextPage: results.nextPage,
                loading: true,
            }),
        fail: errorMessage => setState(state => ({ ...state, errorMessage })),
        finish: () => {
            activeControllerRef.current = null;
            setState(state => ({ ...state, loading: false }));
        },
    };
}

async function runAuctionSearch(
    itemName: string,
    category: string,
    filters: AuctionOptionFilters,
    controls: SearchControls
) {
    const sequence = ++controls.sequenceRef.current;
    controls.activeControllerRef.current?.abort();
    const parsedFilters = AuctionOptionFiltersSchema.safeParse(filters);
    if (!parsedFilters.success) {
        controls.activeControllerRef.current = null;
        controls.setState({
            ...EMPTY_AUCTION_SEARCH_STATE,
            errorMessage:
                parsedFilters.error.issues[0]?.message ??
                "세부 옵션이 올바르지 않습니다.",
        });
        return;
    }
    const controller = new AbortController();
    controls.activeControllerRef.current = controller;
    controls.setState(state => ({
        ...EMPTY_AUCTION_SEARCH_STATE,
        errorMessage: state.errorMessage,
        loading: true,
    }));
    return executeSearch(
        itemName,
        category,
        parsedFilters.data,
        sequence,
        controller,
        createSearchActions(sequence, controls)
    );
}

/** Appends the next batch; the loaded listings stay the same objects. */
async function runLoadMore(
    nextPage: NextPage,
    { sequenceRef, activeControllerRef, setState }: SearchControls
) {
    const controller = new AbortController();
    activeControllerRef.current = controller;
    const sequence = ++sequenceRef.current;
    const isActive = () => sequence === sequenceRef.current;
    setState(state => ({ ...state, loadingMore: true, loadMoreFailed: false }));
    try {
        const { cursor } = nextPage;
        const usedCursors = [...nextPage.usedCursors, cursor];
        const data = await requestSearchPage(
            { ...nextPage, signal: controller.signal },
            false,
            cursor,
            nextPage.searchMode
        );
        if (!isActive()) return;
        const next = data.hasMore ? data.nextCursor : null;
        if (data.hasMore && (!next || usedCursors.includes(next)))
            throw new Error("잘못된 경매장 페이지 응답입니다.");
        const { items } = prepareAuctionResults(
            data.items.map((item, index) => ({
                ...item,
                listingId: `${nextPage.searchId}-${usedCursors.length}-${index}`,
            }))
        );
        setState(state => ({
            ...state,
            loadedItems: [...state.loadedItems, ...items],
            hasMore: data.hasMore,
            nextPage: next
                ? {
                      ...nextPage,
                      cursor: next,
                      searchMode: data.searchMode,
                      usedCursors,
                  }
                : null,
            loadingMore: false,
        }));
    } catch (error) {
        if (!isActive()) return;
        console.error("API 호출 중 오류가 발생했습니다:", error);
        setState(state => ({
            ...state,
            loadingMore: false,
            loadMoreFailed: true,
        }));
    }
}

function useAuctionSearchRequest() {
    const [state, setState] = useState(EMPTY_AUCTION_SEARCH_STATE);
    const sequenceRef = useRef(0);
    const activeControllerRef = useRef<AbortController | null>(null);
    const controls = { sequenceRef, activeControllerRef, setState };
    useEffect(
        () => () => {
            sequenceRef.current += 1;
            activeControllerRef.current?.abort();
        },
        []
    );
    const reset = () => {
        sequenceRef.current += 1;
        activeControllerRef.current?.abort();
        activeControllerRef.current = null;
        setState(EMPTY_AUCTION_SEARCH_STATE);
    };
    const search = (
        itemName: string,
        category: string,
        filters: AuctionOptionFilters = {}
    ) => runAuctionSearch(itemName, category, filters, controls);
    const loadMore = async () => {
        if (state.nextPage && !state.loadingMore)
            await runLoadMore(state.nextPage, controls);
    };
    return { ...state, reset, search, loadMore };
}

function countItemNames(items: AuctionItem[]) {
    const counts = new Map<string, number>();
    for (const { item_name } of items) {
        if (item_name) counts.set(item_name, (counts.get(item_name) ?? 0) + 1);
    }
    return [...counts].sort(
        ([a, x], [b, y]) => y - x || a.localeCompare(b, "ko-KR")
    );
}

function sortListings(items: AuctionItem[], { key, direction }: AuctionSort) {
    const value = (item: AuctionItem) =>
        key === "price"
            ? item.auction_price_per_unit
            : Date.parse(item.date_auction_expire);
    const sign = direction === "asc" ? 1 : -1;
    // An unknown expiry sorts last either way.
    return [...items].sort((a, b) => {
        const [x, y] = [value(a), value(b)];
        if (Number.isNaN(x) || Number.isNaN(y))
            return Number(Number.isNaN(x)) - Number(Number.isNaN(y));
        return sign * (x - y);
    });
}

const CHEAPEST_FIRST: AuctionSort = { key: "price", direction: "asc" };

/**
 * Manages auction searches and how the loaded listings are narrowed and sorted.
 *
 * @returns The shown listings, the base item's market summary, request state, and the operations that change them.
 */
export function useAuctionSearch(): AuctionSearchModel {
    const request = useAuctionSearchRequest();
    const { loadedItems } = request;
    const [searchedName, setSearchedName] = useState("");
    const [exactNameOnly, setExactNameOnly] = useState(true);
    const [ranges, applyRanges] = useState<AuctionRanges>({});
    const [sort, setSort] = useState(CHEAPEST_FIRST);
    const baseItems = loadedItems.filter(
        item => searchedName !== "" && item.item_name === searchedName
    );
    const shown =
        exactNameOnly && baseItems.length > 0 ? baseItems : loadedItems;

    return {
        items: sortListings(
            shown.filter(item => matchesAuctionRanges(item, ranges)),
            sort
        ),
        baseItemName: baseItems.length > 0 ? searchedName : null,
        summary: prepareAuctionResults(baseItems).summary,
        baseItemPlain: baseItems.every(item => !item.item_option?.length),
        itemCounts: countItemNames(loadedItems),
        loadedItemCount: loadedItems.length,
        exactNameOnly,
        ranges,
        hasMore: request.hasMore,
        refreshedAt: request.refreshedAt,
        optionEvaluation: request.optionEvaluation,
        errorMessage: request.errorMessage,
        loading: request.loading,
        canLoadMore: request.nextPage !== null,
        loadingMore: request.loadingMore,
        loadMoreFailed: request.loadMoreFailed,
        loadMore: request.loadMore,
        sort,
        reset: () => {
            request.reset();
            setSearchedName("");
            setExactNameOnly(true);
            applyRanges({});
            setSort(CHEAPEST_FIRST);
        },
        search: (itemName, category, filters = {}, nextRanges = {}) => {
            setSearchedName(itemName.trim());
            applyRanges(nextRanges);
            setSort(CHEAPEST_FIRST);
            return request.search(itemName, category, filters);
        },
        sortBy: key =>
            setSort(current => ({
                key,
                direction:
                    current.key === key && current.direction === "asc"
                        ? "desc"
                        : "asc",
            })),
        setExactNameOnly,
        applyRanges,
    };
}
