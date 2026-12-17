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
export type AuctionSort = { key: AuctionSortKey; direction: "asc" | "desc" };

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
        if (!filtered) break;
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

    return { filtered, rawItems, hasMore, scannedCount, unevaluableCount };
}

function prepareCollectedResults(
    collected: NonNullable<Awaited<ReturnType<typeof collectSearchResults>>>,
    searchId: number
) {
    const items = collected.rawItems.map((item, index) => ({
        ...item,
        listingId: `${searchId}-${index}`,
    }));
    return {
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
    try {
        const collected = await collectSearchResults(
            {
                itemName,
                category,
                filters,
                signal: controller.signal,
            },
            actions.isActive
        );
        if (!collected || !actions.isActive()) return;
        actions.commit(prepareCollectedResults(collected, searchId));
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
};

const EMPTY_AUCTION_SEARCH_STATE: AuctionSearchState = {
    loadedItems: [],
    hasMore: false,
    refreshedAt: null,
    optionEvaluation: null,
    errorMessage: null,
    loading: false,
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
                loadedItems: results.items,
                hasMore: results.hasMore,
                refreshedAt: results.refreshedAt,
                optionEvaluation: results.optionEvaluation,
                errorMessage: null,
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
    return { ...state, reset, search };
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
    return [...items].sort((a, b) => sign * (value(a) - value(b)));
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
