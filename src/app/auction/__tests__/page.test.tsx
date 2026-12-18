import {
    act,
    fireEvent,
    render,
    renderHook,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

import { AuctionBottomBar } from "@/app/auction/auction-bottom-bar";
import { AuctionCategoryTree } from "@/app/auction/auction-category-tree";
import {
    AuctionControls,
    AuctionShareButton,
} from "@/app/auction/auction-controls";
import { ItemDetailWindow } from "@/app/auction/auction-item-detail";
import { AuctionMarketLine } from "@/app/auction/auction-market-line";
import { AuctionResults } from "@/app/auction/auction-results";
import { AuctionStatus } from "@/app/auction/auction-status";
import { RecentSalesLauncher } from "@/app/auction/recent-sales";
import type {
    AuctionItem,
    AuctionSale,
    ItemOption,
    RecentSalesState,
} from "@/app/auction/types";
import {
    prepareAuctionResults,
    useAuctionSearch,
} from "@/app/auction/use-auction-search";
import { useAuctionSuggestions } from "@/app/auction/use-auction-suggestions";
import {
    prepareRecentSales,
    useRecentSales,
} from "@/app/auction/use-recent-sales";
import { categories } from "@/constant/categories";
import type { AuctionOptionFilters } from "@/lib/auction-options";

function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>(promiseResolve => {
        resolve = promiseResolve;
    });
    return { promise, resolve };
}

function item(
    name: string,
    price: number,
    quantity = 1,
    displayName = name
): AuctionItem {
    return {
        listingId: `${name}-${price}-${quantity}`,
        item_name: name,
        item_display_name: displayName,
        item_count: quantity,
        auction_price_per_unit: price,
        date_auction_expire: "2026-01-01",
        item_option: [],
    };
}

function response(items: AuctionItem[], hasMore = false) {
    return {
        ok: true,
        json: () => Promise.resolve({ items, hasMore }),
    } as Response;
}

function filteredResponse(
    items: AuctionItem[],
    hasMore: boolean,
    nextCursor: string | null,
    scannedCount: number,
    unevaluableCount: number,
    searchMode?: "fallback"
) {
    return {
        ok: true,
        json: () =>
            Promise.resolve({
                items,
                hasMore,
                nextCursor,
                evaluation: { scannedCount, unevaluableCount },
                ...(searchMode && { searchMode }),
            }),
    } as Response;
}

function sale(
    id: string,
    price: number,
    quantity = 1,
    date = "2026-08-20T00:00:00Z"
): AuctionSale {
    return {
        item_name: id,
        item_display_name: id,
        item_count: quantity,
        auction_price_per_unit: price,
        date_auction_buy: date,
        auction_buy_id: id,
        item_option: [],
    };
}

function historyResponse(sales: AuctionSale[], hasMore = false) {
    return {
        ok: true,
        json: () =>
            Promise.resolve({
                sales,
                hasMore,
                fetchedAt: "2026-08-20T04:00:00.000Z",
            }),
    } as Response;
}

const emptyRecentSales: RecentSalesState = {
    sales: [],
    summary: null,
    hasMore: false,
    refreshedAt: null,
    queriedItemName: null,
    noticeMessage: null,
    errorMessage: null,
    loading: false,
};

function suggestionResponse(suggestions: string[]) {
    return {
        ok: true,
        json: () => Promise.resolve({ suggestions }),
    } as Response;
}

describe("AuctionControls", () => {
    const originalFetch = global.fetch;
    afterEach(() => {
        global.fetch = originalFetch;
    });

    function Harness({
        onSearch,
        loading = false,
    }: {
        onSearch: (itemName: string) => void;
        loading?: boolean;
    }) {
        const [searchTerm, setSearchTerm] = useState("");
        const suggestions = useAuctionSuggestions(searchTerm);
        return (
            <AuctionControls
                {...{ searchTerm, setSearchTerm, suggestions, loading }}
                onSearch={itemName => {
                    suggestions.dismiss();
                    setSearchTerm(itemName);
                    onSearch(itemName);
                }}
                onReset={jest.fn()}
            />
        );
    }

    function setup(suggestions = ["축복의 포션", "축복의 포션 상자"]) {
        global.fetch = jest
            .fn()
            .mockResolvedValue(suggestionResponse(suggestions));
        const onSearch = jest.fn();
        render(<Harness onSearch={onSearch} />);
        return {
            onSearch,
            user: userEvent.setup(),
            input: screen.getByRole("combobox", { name: "아이템 이름" }),
        };
    }

    it("searches the typed text on Enter when no suggestion is chosen", async () => {
        const { user, input, onSearch } = setup();
        await user.type(input, "축복");
        expect(await screen.findAllByRole("option")).toHaveLength(2);
        expect(screen.queryByRole("option", { selected: true })).toBeNull();
        await user.keyboard("{Enter}");
        expect(onSearch.mock.calls).toEqual([["축복"]]);
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    });

    it("searches a suggestion chosen with the arrow keys once and keeps the list closed", async () => {
        const { user, input, onSearch } = setup();
        await user.type(input, "축복");
        await screen.findAllByRole("option");
        await user.keyboard("{ArrowDown}{ArrowDown}");
        expect(
            screen.getByRole("option", { name: "축복의 포션 상자" })
        ).toHaveAttribute("aria-selected", "true");
        await user.keyboard("{Enter}");
        expect(onSearch.mock.calls).toEqual([["축복의 포션 상자"]]);
        // The chosen name is looked up again, but must not reopen the list.
        await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
        await act(async () => {});
        expect(input).toHaveFocus();
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    });

    it("searches the newer text when typing goes on after picking a suggestion", async () => {
        const { user, input, onSearch } = setup();
        await user.type(input, "축복");
        await screen.findAllByRole("option");
        await user.keyboard("{ArrowDown}의{Enter}");
        expect(onSearch.mock.calls).toEqual([["축복의"]]);
    });

    it("drops the suggestions of the earlier text while typing goes on", async () => {
        const { user, input, onSearch } = setup();
        await user.type(input, "축복");
        await screen.findAllByRole("option");
        await user.type(input, "의");
        expect(screen.queryByRole("option")).toBeNull();
        await user.keyboard("{ArrowDown}{Enter}");
        expect(onSearch.mock.calls).toEqual([["축복의"]]);
    });

    it("searches a clicked suggestion", async () => {
        const { user, input, onSearch } = setup();
        await user.type(input, "축복");
        await user.click(
            await screen.findByRole("option", { name: "축복의 포션" })
        );
        expect(onSearch.mock.calls).toEqual([["축복의 포션"]]);
    });

    it("does not search on an Enter that ends Hangul composition", () => {
        const { input, onSearch } = setup();
        fireEvent.compositionStart(input);
        expect(fireEvent.keyDown(input, { key: "Enter", keyCode: 229 })).toBe(
            false
        );
        expect(onSearch).not.toHaveBeenCalled();
    });

    it("keeps the search button name while loading", () => {
        render(<Harness onSearch={jest.fn()} loading />);
        expect(screen.getByRole("button", { name: "찾기" })).toHaveAttribute(
            "aria-busy",
            "true"
        );
    });
});

it("keeps the focus on a page button until reaching the last page disables it", async () => {
    const user = userEvent.setup();
    function Pages() {
        const [page, setPage] = useState(1);
        return (
            <>
                <section id="auction-listings" tabIndex={-1} />
                <AuctionBottomBar
                    listingCount={30}
                    page={page}
                    pageCount={3}
                    onPage={setPage}
                />
            </>
        );
    }
    render(<Pages />);
    const next = screen.getByRole("button", { name: "다음 쪽" });
    await user.click(next);
    expect(next).toHaveFocus();
    await user.click(next);
    expect(next).toBeDisabled();
    expect(document.getElementById("auction-listings")).toHaveFocus();
});

describe("AuctionCategoryTree", () => {
    it("opens a group and selects a category with the keyboard", async () => {
        const user = userEvent.setup();
        const onSelect = jest.fn();
        render(
            <AuctionCategoryTree selected="모든 카테고리" onSelect={onSelect} />
        );
        expect(screen.queryByRole("button", { name: "포션" })).toBeNull();
        const group = screen.getByRole("button", { name: "소모품" });
        group.focus();
        await user.keyboard("{Enter}");
        expect(group).toHaveAttribute("aria-expanded", "true");
        await user.tab();
        expect(screen.getByRole("button", { name: "포션" })).toHaveFocus();
        await user.keyboard("{Enter}");
        expect(onSelect.mock.calls).toEqual([["포션"]]);
    });

    it("shows the group of the selected category", () => {
        render(<AuctionCategoryTree selected="허브" onSelect={jest.fn()} />);
        expect(screen.getByRole("button", { name: "허브" })).toHaveAttribute(
            "aria-current",
            "true"
        );
        expect(screen.queryByRole("button", { name: "검" })).toBeNull();
    });

    it("returns focus to the closed list's button after a selection", async () => {
        const user = userEvent.setup();
        render(<AuctionCategoryTree selected="포션" onSelect={jest.fn()} />);
        const disclosure = screen.getByRole("button", { name: /^카테고리:/ });
        await user.click(disclosure);
        await user.click(screen.getByRole("button", { name: "포션" }));
        expect(disclosure).toHaveAttribute("aria-expanded", "false");
        expect(disclosure).toHaveFocus();
    });

    it("drops a toggled group once another category is selected", async () => {
        const user = userEvent.setup();
        const { rerender } = render(
            <AuctionCategoryTree selected="허브" onSelect={jest.fn()} />
        );
        await user.click(screen.getByRole("button", { name: "소모품" }));
        expect(screen.queryByRole("button", { name: "허브" })).toBeNull();
        rerender(<AuctionCategoryTree selected="검" onSelect={jest.fn()} />);
        rerender(<AuctionCategoryTree selected="허브" onSelect={jest.fn()} />);
        expect(screen.getByRole("button", { name: "허브" })).toBeVisible();
    });
});

it("enables sharing only for an active search", async () => {
    const user = userEvent.setup();
    const onShare = jest.fn();
    const { rerender } = render(
        <AuctionShareButton
            canShare={false}
            sharing={false}
            onShare={onShare}
        />
    );
    expect(screen.getByRole("button", { name: "검색 공유" })).toBeDisabled();
    rerender(<AuctionShareButton canShare sharing={false} onShare={onShare} />);
    await user.click(screen.getByRole("button", { name: "검색 공유" }));
    expect(onShare).toHaveBeenCalledTimes(1);
});

describe("prepareAuctionResults", () => {
    it("calculates listing statistics without mutating the input", () => {
        const items = [
            item("비싼 아이템", 300, 3),
            item("싼 아이템", 100, 1),
            item("중간 아이템", 200, 2),
        ];
        const original = [...items];

        expect(prepareAuctionResults(items)).toEqual({
            items: [items[1], items[2], items[0]],
            summary: {
                lowestUnitPrice: 100,
                medianUnitPrice: 200,
                listingCount: 3,
                totalQuantity: 6,
            },
        });
        expect(items).toEqual(original);
    });

    it("averages the middle two prices without rounding", () => {
        expect(
            prepareAuctionResults([
                item("첫 아이템", 100),
                item("둘째 아이템", 101),
            ]).summary?.medianUnitPrice
        ).toBe(100.5);
    });

    it("removes invalid listings and returns an explicit empty summary", () => {
        const invalidItems = [
            item("가격 없음", 0),
            item("음수 가격", -1),
            item("잘못된 가격", Number.NaN),
            item("수량 없음", 100, 0),
            item("잘못된 수량", 100, Number.NaN),
        ];

        expect(
            prepareAuctionResults([...invalidItems, item("유효", 50, 2)])
        ).toEqual({
            items: [item("유효", 50, 2)],
            summary: {
                lowestUnitPrice: 50,
                medianUnitPrice: 50,
                listingCount: 1,
                totalQuantity: 2,
            },
        });
        expect(prepareAuctionResults(invalidItems)).toEqual({
            items: [],
            summary: null,
        });
    });
});

describe("useAuctionSearch", () => {
    const originalFetch = global.fetch;

    afterEach(() => {
        jest.useRealTimers();
        global.fetch = originalFetch;
        jest.restoreAllMocks();
    });

    it("rejects an empty default-category search without fetching", async () => {
        global.fetch = jest.fn();
        const { result } = renderHook(() => useAuctionSearch());
        await act(async () => result.current.search("", categories[0]));
        expect(fetch).not.toHaveBeenCalled();
        expect(result.current.errorMessage).toBe(
            "아이템명 또는 카테고리를 선택해주세요."
        );
        expect(result.current.loading).toBe(false);
    });

    it("preserves keyword and category requests", async () => {
        const fetchMock = jest.fn().mockResolvedValue(response([]));
        global.fetch = fetchMock;
        const { result } = renderHook(() => useAuctionSearch());
        await act(async () => result.current.search("검", categories[0]));
        expect(fetchMock.mock.calls[0][0]).toBe(
            "/api/auction/keyword-search?keyword=%EA%B2%80"
        );
        await act(async () => result.current.search("", categories[1]));
        expect(fetchMock.mock.calls[1][0]).toContain("auction_item_category=");
    });

    it("resets errors and aborts the active request", async () => {
        global.fetch = jest.fn();
        const { result } = renderHook(() => useAuctionSearch());
        await act(() => result.current.search("", categories[0]));
        expect(result.current.errorMessage).not.toBeNull();

        let signal: AbortSignal | undefined;
        global.fetch = jest.fn((_input, init) => {
            signal = init?.signal ?? undefined;
            return new Promise<Response>((_resolve, reject) =>
                signal?.addEventListener("abort", () =>
                    reject(new DOMException("Aborted", "AbortError"))
                )
            );
        });
        let pendingSearch!: Promise<void>;
        act(() => {
            pendingSearch = result.current.search("검", categories[0]);
        });
        expect(result.current.loading).toBe(true);
        act(() => result.current.reset());
        expect(signal?.aborted).toBe(true);
        expect(result.current.items).toEqual([]);
        expect(result.current.summary).toBeNull();
        expect(result.current.errorMessage).toBeNull();
        expect(result.current.loading).toBe(false);
        await act(async () => pendingSearch);
    });

    async function searchLoaded(itemName: string, items: AuctionItem[]) {
        const fetchMock = jest.fn().mockResolvedValue(response(items));
        global.fetch = fetchMock;
        const { result } = renderHook(() => useAuctionSearch());
        await act(async () => result.current.search(itemName, categories[0]));
        const prices = () =>
            result.current.items.map(value => value.auction_price_per_unit);
        return { result, prices, fetchMock };
    }

    it("lists the cheapest first, then reverses or sorts by time left", async () => {
        const { result, prices } = await searchLoaded("검", [
            { ...item("검", 20), date_auction_expire: "2026-01-01T03:00:00Z" },
            { ...item("검", 10), date_auction_expire: "2026-01-01T02:00:00Z" },
            { ...item("검", 30), date_auction_expire: "2026-01-01T01:00:00Z" },
        ]);
        expect(result.current.sort).toEqual({ key: "price", direction: "asc" });
        expect(prices()).toEqual([10, 20, 30]);
        act(() => result.current.sortBy("price"));
        expect(prices()).toEqual([30, 20, 10]);
        act(() => result.current.sortBy("time"));
        expect(result.current.sort).toEqual({ key: "time", direction: "asc" });
        expect(prices()).toEqual([30, 10, 20]);
        act(() => result.current.sortBy("time"));
        expect(prices()).toEqual([20, 10, 30]);
    });

    it("puts unknown expiries last in either direction", async () => {
        const { result, prices } = await searchLoaded("검", [
            { ...item("검", 10), date_auction_expire: "알 수 없음" },
            { ...item("검", 20), date_auction_expire: "2026-01-01T01:00:00Z" },
            { ...item("검", 30), date_auction_expire: "" },
            { ...item("검", 40), date_auction_expire: "2026-01-01T02:00:00Z" },
        ]);
        act(() => result.current.sortBy("time"));
        expect(prices()).toEqual([20, 40, 10, 30]);
        act(() => result.current.sortBy("time"));
        expect(prices()).toEqual([40, 20, 10, 30]);
    });

    const mixedItems = () => [
        item("철 검", 100, 2, "철 검 +1"),
        item("철 검", 200, 3, "철 검 +2"),
        item("철 검 조각", 1, 9),
        item("", 300, 5, "이름 없는 매물"),
    ];

    it("uses the exactly named item as the base of the market summary", async () => {
        const { result, prices, fetchMock } = await searchLoaded(
            " 철 검 ",
            mixedItems()
        );
        expect(result.current.baseItemName).toBe("철 검");
        expect(prices()).toEqual([100, 200]);
        const summary = {
            lowestUnitPrice: 100,
            medianUnitPrice: 150,
            listingCount: 2,
            totalQuantity: 5,
        };
        expect(result.current.summary).toEqual(summary);
        act(() => result.current.setExactNameOnly(false));
        expect(prices()).toEqual([1, 100, 200, 300]);
        expect(result.current.summary).toEqual(summary);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("offers item names instead of a summary when no name matches exactly", async () => {
        const { result, prices } = await searchLoaded("철", mixedItems());
        expect(result.current.baseItemName).toBeNull();
        expect(result.current.summary).toBeNull();
        expect(result.current.itemCounts).toEqual([
            ["철 검", 2],
            ["철 검 조각", 1],
        ]);
        expect(prices()).toEqual([1, 100, 200, 300]);
    });

    it("tells option-free base items apart from equipment", async () => {
        const potion = await searchLoaded("포션", [item("포션", 1)]);
        expect(potion.result.current.baseItemPlain).toBe(true);
        const sword = await searchLoaded("검", [
            item("검", 1),
            {
                ...item("검", 2),
                item_option: [{ option_type: "공격", option_value: "1" }],
            },
        ]);
        expect(sword.result.current.baseItemPlain).toBe(false);
    });

    it("narrows loaded listings by range without fetching or moving the summary", async () => {
        const { result, prices, fetchMock } = await searchLoaded(
            "철 검",
            mixedItems()
        );
        const { summary } = result.current;
        act(() => result.current.applyRanges({ price: { min: 101 } }));
        expect(prices()).toEqual([200]);
        expect(result.current.summary).toEqual(summary);
        act(() => result.current.applyRanges({}));
        expect(prices()).toEqual([100, 200]);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("clears ranges for a new search unless the search carries its own", async () => {
        const { result } = await searchLoaded("철 검", mixedItems());
        act(() => result.current.applyRanges({ price: { min: 101 } }));
        await act(async () =>
            result.current.search(
                "철 검",
                categories[0],
                {},
                { price: { max: 1 } }
            )
        );
        expect(result.current.ranges).toEqual({ price: { max: 1 } });
        await act(async () => result.current.search("철 검", categories[0]));
        expect(result.current.ranges).toEqual({});
        act(() => result.current.applyRanges({ price: { min: 101 } }));
        act(() => result.current.reset());
        expect(result.current.ranges).toEqual({});
        expect(result.current.loadedItemCount).toBe(0);
    });

    it("updates summary metadata for each successful search", async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date("2026-08-19T01:00:00.000Z"));
        global.fetch = jest
            .fn()
            .mockResolvedValueOnce(
                response(
                    [item("첫 아이템", 100, 2), item("첫 아이템", 300, 4)],
                    true
                )
            )
            .mockResolvedValueOnce(response([item("최신 아이템", 500, 3)]));
        const { result } = renderHook(() => useAuctionSearch());

        await act(async () =>
            result.current.search("첫 아이템", categories[0])
        );
        expect(result.current.summary).toEqual({
            lowestUnitPrice: 100,
            medianUnitPrice: 200,
            listingCount: 2,
            totalQuantity: 6,
        });
        expect(result.current.hasMore).toBe(true);
        expect(result.current.refreshedAt).toBe("2026-08-19T01:00:00.000Z");

        jest.setSystemTime(new Date("2026-08-19T02:00:00.000Z"));
        await act(async () =>
            result.current.search("최신 아이템", categories[0])
        );
        expect(result.current.summary).toEqual({
            lowestUnitPrice: 500,
            medianUnitPrice: 500,
            listingCount: 1,
            totalQuantity: 3,
        });
        expect(result.current.hasMore).toBe(false);
        expect(result.current.refreshedAt).toBe("2026-08-19T02:00:00.000Z");
    });

    it("follows every filtered cursor before committing results", async () => {
        const fetchMock = jest
            .fn()
            .mockResolvedValueOnce(
                filteredResponse(
                    [item("첫 결과", 200)],
                    true,
                    "next cursor",
                    2,
                    1
                )
            )
            .mockResolvedValueOnce(
                filteredResponse([item("둘째 결과", 100)], false, null, 1, 0)
            );
        global.fetch = fetchMock;
        const { result } = renderHook(() => useAuctionSearch());

        await act(async () =>
            result.current.search("검", categories[0], {
                enchantName: "여명",
            })
        );

        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(fetchMock.mock.calls[0][0]).toContain(
            "option_enchant=%EC%97%AC%EB%AA%85"
        );
        expect(fetchMock.mock.calls[1][0]).toContain("cursor=next+cursor");
        expect(result.current.items.map(value => value.item_name)).toEqual([
            "둘째 결과",
            "첫 결과",
        ]);
        expect(result.current.items.map(value => value.listingId)).toEqual([
            "1-1",
            "1-0",
        ]);
        expect(result.current.hasMore).toBe(false);
        expect(result.current.optionEvaluation).toEqual({
            scannedCount: 3,
            unevaluableCount: 1,
            sourceComplete: true,
        });
        act(() => result.current.reset());
        expect(result.current.optionEvaluation).toBeNull();
    });

    it("continues filtered fallback searches in fallback mode", async () => {
        const fetchMock = jest
            .fn()
            .mockResolvedValueOnce(
                filteredResponse([], true, "fallback cursor", 2, 0, "fallback")
            )
            .mockResolvedValueOnce(
                filteredResponse(
                    [item("소울 리버레이트 소드", 100)],
                    false,
                    null,
                    1,
                    0,
                    "fallback"
                )
            );
        global.fetch = fetchMock;
        const { result } = renderHook(() => useAuctionSearch());

        await act(async () =>
            result.current.search("소울 리버", categories[0], {
                enchantName: "여명",
            })
        );

        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(fetchMock.mock.calls[0][0]).not.toContain("search_mode");
        expect(fetchMock.mock.calls[1][0]).toContain("cursor=fallback+cursor");
        expect(fetchMock.mock.calls[1][0]).toContain("search_mode=fallback");
        expect(result.current.items).toHaveLength(1);
        expect(result.current.optionEvaluation).toEqual({
            scannedCount: 3,
            unevaluableCount: 0,
            sourceComplete: true,
        });
    });

    it("discards filtered batches when a later request fails", async () => {
        global.fetch = jest
            .fn()
            .mockResolvedValueOnce(
                filteredResponse([item("부분 결과", 100)], true, "next", 1, 0)
            )
            .mockResolvedValueOnce({ ok: false });
        jest.spyOn(console, "error").mockImplementation(() => undefined);
        const { result } = renderHook(() => useAuctionSearch());

        await act(async () =>
            result.current.search("검", categories[0], {
                erg: { minLevel: 40 },
            })
        );

        expect(result.current.items).toEqual([]);
        expect(result.current.summary).toBeNull();
        expect(result.current.optionEvaluation).toBeNull();
        expect(result.current.errorMessage).not.toBeNull();
    });

    it("rejects repeated filtered cursors instead of looping", async () => {
        global.fetch = jest
            .fn()
            .mockResolvedValue(filteredResponse([], true, "same", 0, 0));
        jest.spyOn(console, "error").mockImplementation(() => undefined);
        const { result } = renderHook(() => useAuctionSearch());

        await act(async () =>
            result.current.search("검", categories[0], {
                erg: {},
            })
        );

        expect(fetch).toHaveBeenCalledTimes(2);
        expect(result.current.items).toEqual([]);
        expect(result.current.optionEvaluation).toBeNull();
        expect(result.current.errorMessage).not.toBeNull();
    });

    it("fails closed when filtered pagination exceeds its safety bound", async () => {
        let cursor = 0;
        global.fetch = jest
            .fn()
            .mockImplementation(() =>
                Promise.resolve(
                    filteredResponse([], true, String(++cursor), 0, 0)
                )
            );
        jest.spyOn(console, "error").mockImplementation(() => undefined);
        const { result } = renderHook(() => useAuctionSearch());

        await act(async () =>
            result.current.search("검", categories[0], {
                enchantName: "여명",
            })
        );

        expect(fetch).toHaveBeenCalledTimes(100);
        expect(result.current.items).toEqual([]);
        expect(result.current.optionEvaluation).toBeNull();
        expect(result.current.errorMessage).not.toBeNull();
    });

    it("rejects invalid filters without fetching", async () => {
        global.fetch = jest.fn();
        const { result } = renderHook(() => useAuctionSearch());

        await act(async () =>
            result.current.search("검", categories[0], {
                erg: { grade: "C" },
            } as never)
        );

        expect(fetch).not.toHaveBeenCalled();
        expect(result.current.errorMessage).toBe(
            "에르그 등급은 B, A, S만 지원합니다."
        );
    });

    it("clears prior summary metadata while a failing search is pending", async () => {
        const pendingRequest = deferred<Response>();
        global.fetch = jest
            .fn()
            .mockResolvedValueOnce(response([item("이전", 100)], true))
            .mockReturnValueOnce(pendingRequest.promise);
        const log = jest
            .spyOn(console, "error")
            .mockImplementation(() => undefined);
        const { result } = renderHook(() => useAuctionSearch());

        await act(async () => result.current.search("이전", categories[0]));
        expect(result.current.summary).not.toBeNull();

        let nextSearch!: Promise<void>;
        act(() => {
            nextSearch = result.current.search("실패", categories[0]);
        });
        expect(result.current.summary).toBeNull();
        expect(result.current.hasMore).toBe(false);
        expect(result.current.refreshedAt).toBeNull();

        await act(async () => {
            pendingRequest.resolve({ ok: false } as Response);
            await nextSearch;
        });
        expect(result.current.summary).toBeNull();
        expect(result.current.hasMore).toBe(false);
        expect(result.current.refreshedAt).toBeNull();
        expect(result.current.errorMessage).not.toBeNull();
        expect(log).toHaveBeenCalled();
    });

    it("aborts superseded requests and ignores their stale responses", async () => {
        const oldRequest = deferred<Response>();
        const newRequest = deferred<Response>();
        const fetchMock = jest
            .fn()
            .mockReturnValueOnce(oldRequest.promise)
            .mockReturnValueOnce(newRequest.promise);
        global.fetch = fetchMock;
        const { result } = renderHook(() => useAuctionSearch());

        let oldSearch!: Promise<void>;
        let newSearch!: Promise<void>;
        act(() => {
            oldSearch = result.current.search("이전", categories[0]);
        });
        const oldSignal = fetchMock.mock.calls[0][1].signal as AbortSignal;
        act(() => {
            newSearch = result.current.search("최신", categories[0]);
        });
        expect(oldSignal.aborted).toBe(true);

        await act(async () => {
            newRequest.resolve(response([item("최신 결과", 20)], true));
            await newSearch;
        });
        expect(result.current.items[0].item_name).toBe("최신 결과");
        const latestSummary = result.current.summary;
        const latestRefreshedAt = result.current.refreshedAt;
        expect(result.current.hasMore).toBe(true);
        expect(result.current.loading).toBe(false);

        await act(async () => {
            oldRequest.resolve(response([item("이전 결과", 10)]));
            await oldSearch;
        });
        expect(result.current.items[0].item_name).toBe("최신 결과");
        expect(result.current.summary).toEqual(latestSummary);
        expect(result.current.hasMore).toBe(true);
        expect(result.current.refreshedAt).toBe(latestRefreshedAt);
        expect(result.current.loading).toBe(false);
    });

    describe("loading more listings", () => {
        function page(items: AuctionItem[], nextCursor: string | null) {
            return {
                ok: true,
                json: () =>
                    Promise.resolve({
                        items,
                        hasMore: nextCursor !== null,
                        nextCursor,
                        searchMode: "fallback",
                    }),
            } as Response;
        }

        async function searchPartly(...later: Array<Response | Error>) {
            const fetchMock = jest
                .fn()
                .mockResolvedValueOnce(page([item("검", 300)], "둘째"));
            for (const result of later)
                if (result instanceof Error)
                    fetchMock.mockRejectedValueOnce(result);
                else fetchMock.mockResolvedValueOnce(result);
            global.fetch = fetchMock;
            const hook = renderHook(() => useAuctionSearch());
            await act(() =>
                hook.result.current.search(
                    "검",
                    categories[0],
                    {},
                    {
                        price: { max: 500 },
                    }
                )
            );
            return { ...hook, fetchMock };
        }

        it("adds the next listings and keeps the loaded ones and the ranges", async () => {
            const { result, fetchMock } = await searchPartly(
                page([item("검", 0), item("검", 100), item("검", 900)], null)
            );
            const [loaded] = result.current.items;
            expect(result.current.canLoadMore).toBe(true);
            await act(() => result.current.loadMore());

            const { searchParams } = new URL(
                fetchMock.mock.calls[1][0],
                "https://erinn.me"
            );
            expect(Object.fromEntries(searchParams)).toEqual({
                keyword: "검",
                cursor: "둘째",
                search_mode: "fallback",
            });
            expect(
                result.current.items.map(
                    listing => listing.auction_price_per_unit
                )
            ).toEqual([100, 300]);
            expect(result.current.items[1]).toBe(loaded);
            expect(result.current.loadedItemCount).toBe(3);
            expect(result.current.summary).toMatchObject({
                lowestUnitPrice: 100,
                listingCount: 3,
            });
            expect(
                new Set(result.current.items.map(({ listingId }) => listingId))
            ).toHaveProperty("size", 2);
            expect(result.current.hasMore).toBe(false);
            expect(result.current.canLoadMore).toBe(false);
        });

        it.each([
            ["a failed request", new Error("offline")],
            ["a repeated cursor", page([item("검", 100)], "둘째")],
        ])("keeps the results after %s and can retry", async (_name, bad) => {
            jest.spyOn(console, "error").mockImplementation();
            const { result } = await searchPartly(
                bad,
                page([item("검", 200)], null)
            );
            await act(() => result.current.loadMore());
            expect(result.current.loadMoreFailed).toBe(true);
            expect(result.current.errorMessage).toBeNull();
            expect(result.current.loadedItemCount).toBe(1);
            expect(result.current.hasMore).toBe(true);

            await act(() => result.current.loadMore());
            expect(result.current.loadMoreFailed).toBe(false);
            expect(result.current.loadedItemCount).toBe(2);
        });

        it("drops the pending listings when another search starts", async () => {
            const { result, fetchMock } = await searchPartly();
            const pending = deferred<Response>();
            fetchMock
                .mockReturnValueOnce(pending.promise)
                .mockResolvedValueOnce(response([item("활", 10)]));
            let more!: Promise<void>;
            act(() => void (more = result.current.loadMore()));
            expect(result.current.loadingMore).toBe(true);
            expect(result.current.items).toHaveLength(1);
            // A second press while one is pending must not request again.
            await act(() => result.current.loadMore());
            expect(fetchMock).toHaveBeenCalledTimes(2);

            await act(() => result.current.search("활", categories[0]));
            expect(fetchMock.mock.calls[1][1].signal.aborted).toBe(true);
            await act(async () => {
                pending.resolve(page([item("검", 1)], null));
                await more;
            });
            expect(
                result.current.items.map(({ item_name }) => item_name)
            ).toEqual(["활"]);
            expect(result.current.loadingMore).toBe(false);
        });
    });

    it("aborts the active request on unmount", () => {
        global.fetch = jest.fn(() => new Promise(() => undefined));
        const { result, unmount } = renderHook(() => useAuctionSearch());
        act(() => void result.current.search("검", categories[0]));
        const signal = jest.mocked(fetch).mock.calls[0][1]?.signal;
        unmount();
        expect(signal?.aborted).toBe(true);
    });
});

describe("prepareRecentSales", () => {
    it.each([
        [0, null],
        [1, null],
        [2, null],
        [3, 200],
        [4, 250],
    ])(
        "applies the three-transaction median threshold to %i sales",
        (count, median) => {
            const sales = [100, 200, 300, 400]
                .slice(0, count)
                .map((price, index) => sale(`sale-${index}`, price, index + 1));
            expect(prepareRecentSales(sales).summary).toEqual({
                transactionCount: count,
                totalQuantity: sales.reduce(
                    (sum, transaction) => sum + transaction.item_count,
                    0
                ),
                medianUnitPrice: median,
            });
        }
    );

    it("filters invalid sales and orders valid sales newest first", () => {
        const newest = sale("newest", 300, 3, "2026-08-20T03:00:00Z");
        const sameTimeA = sale("a", 100, 1, "2026-08-20T02:00:00Z");
        const sameTimeB = sale("b", 200, 2, "2026-08-20T02:00:00Z");
        const valid = [sameTimeB, newest, sameTimeA];
        const invalid = [
            sale("zero-price", 0),
            sale("bad-price", Number.NaN),
            sale("zero-quantity", 100, 0),
            sale("bad-date", 100, 1, "not-a-date"),
            sale("", 100),
        ];
        const input = [...valid, ...invalid];

        expect(
            prepareRecentSales(input).sales.map(
                transaction => transaction.auction_buy_id
            )
        ).toEqual(["newest", "a", "b"]);
        expect(input).toEqual([...valid, ...invalid]);
    });
});

describe("useRecentSales", () => {
    const originalFetch = global.fetch;

    afterEach(() => {
        jest.useRealTimers();
        global.fetch = originalFetch;
        jest.restoreAllMocks();
    });

    it("requests the item name and records successful summary metadata", async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date("2026-08-20T04:00:00Z"));
        const fetchMock = jest
            .fn()
            .mockResolvedValue(
                historyResponse([
                    sale("one", 100, 1),
                    sale("two", 200, 2),
                    sale("three", 300, 3),
                ])
            );
        global.fetch = fetchMock;
        const { result } = renderHook(() => useRecentSales());

        await act(async () => result.current.search(" 한글+&雪 "));
        expect(fetchMock.mock.calls[0][0]).toBe(
            "/api/auction/history?item_name=%ED%95%9C%EA%B8%80%2B%26%E9%9B%AA"
        );
        expect(result.current.summary).toEqual({
            transactionCount: 3,
            totalQuantity: 6,
            medianUnitPrice: 200,
        });
        expect(result.current.refreshedAt).toBe("2026-08-20T04:00:00.000Z");
        expect(result.current.queriedItemName).toBe("한글+&雪");
        expect(result.current.loading).toBe(false);
    });

    it("propagates an incomplete history response", async () => {
        global.fetch = jest
            .fn()
            .mockResolvedValue(historyResponse([sale("partial", 100)], true));
        const { result } = renderHook(() => useRecentSales());

        await act(async () => result.current.search("partial"));
        expect(result.current.hasMore).toBe(true);
    });

    it("clears recent sales without fetching for a blank item name", async () => {
        global.fetch = jest
            .fn()
            .mockResolvedValue(historyResponse([sale("old", 100)]));
        const { result } = renderHook(() => useRecentSales());
        await act(async () => result.current.search("old"));
        await act(async () => result.current.search("   "));
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(result.current.sales).toEqual([]);
        expect(result.current.summary).toBeNull();
        expect(result.current.queriedItemName).toBeNull();
        expect(result.current.refreshedAt).toBeNull();
    });

    it("aborts superseded requests and ignores stale responses", async () => {
        const oldRequest = deferred<Response>();
        const newRequest = deferred<Response>();
        const fetchMock = jest
            .fn()
            .mockReturnValueOnce(oldRequest.promise)
            .mockReturnValueOnce(newRequest.promise);
        global.fetch = fetchMock;
        const { result, unmount } = renderHook(() => useRecentSales());

        let oldSearch!: Promise<void>;
        let newSearch!: Promise<void>;
        act(() => {
            oldSearch = result.current.search("old");
        });
        const oldSignal = fetchMock.mock.calls[0][1].signal as AbortSignal;
        act(() => {
            newSearch = result.current.search("new");
        });
        expect(oldSignal.aborted).toBe(true);
        await act(async () => {
            newRequest.resolve(historyResponse([sale("new", 300)]));
            await newSearch;
        });
        await act(async () => {
            oldRequest.resolve(historyResponse([sale("old", 100)]));
            await oldSearch;
        });
        expect(result.current.sales[0].auction_buy_id).toBe("new");
        const latestSignal = fetchMock.mock.calls[1][1].signal as AbortSignal;
        unmount();
        expect(latestSignal.aborted).toBe(false);
    });

    it("keeps failures in the recent-sales state", async () => {
        const log = jest
            .spyOn(console, "error")
            .mockImplementation(() => undefined);
        global.fetch = jest.fn().mockResolvedValue({ ok: false });
        const { result } = renderHook(() => useRecentSales());
        await act(async () => result.current.search("failed"));
        expect(result.current.errorMessage).toBe(
            "최근 완료 거래를 불러오는 중 오류가 발생했습니다."
        );
        expect(result.current.summary).toBeNull();
        expect(log).toHaveBeenCalled();
    });

    it("treats an inexact item name as guidance instead of an error", async () => {
        global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 422 });
        const { result } = renderHook(() => useRecentSales());

        await act(async () => result.current.search("부분 이름"));
        expect(result.current.noticeMessage).toBe(
            "최근 완료 거래는 정확한 아이템명으로만 조회할 수 있습니다. 검색 제안에서 아이템을 선택해 주세요."
        );
        expect(result.current.errorMessage).toBeNull();
        expect(result.current.loading).toBe(false);
    });

    it("rejects malformed recent-sales responses", async () => {
        const log = jest
            .spyOn(console, "error")
            .mockImplementation(() => undefined);
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            json: () => Promise.resolve({ sales: null, hasMore: false }),
        });
        const { result } = renderHook(() => useRecentSales());

        await act(async () => result.current.search("malformed"));
        expect(result.current.errorMessage).toBe(
            "최근 완료 거래를 불러오는 중 오류가 발생했습니다."
        );
        expect(result.current.summary).toBeNull();
        expect(log).toHaveBeenCalled();
    });

    it("aborts the active recent-sales request on unmount", () => {
        global.fetch = jest.fn(() => new Promise(() => undefined));
        const { result, unmount } = renderHook(() => useRecentSales());
        act(() => void result.current.search("active"));
        const signal = jest.mocked(fetch).mock.calls[0][1]?.signal;
        unmount();
        expect(signal?.aborted).toBe(true);
    });
});

describe("useAuctionSuggestions", () => {
    const originalFetch = global.fetch;

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => {
        jest.useRealTimers();
        global.fetch = originalFetch;
    });

    it("aborts superseded suggestions and ignores stale results", async () => {
        const oldRequest = deferred<Response>();
        const newRequest = deferred<Response>();
        const fetchMock = jest
            .fn()
            .mockReturnValueOnce(oldRequest.promise)
            .mockReturnValueOnce(newRequest.promise);
        global.fetch = fetchMock;
        const { result, rerender, unmount } = renderHook(
            ({ term }) => useAuctionSuggestions(term),
            { initialProps: { term: "이전" } }
        );

        act(() => jest.advanceTimersByTime(300));
        const oldSignal = fetchMock.mock.calls[0][1].signal as AbortSignal;
        rerender({ term: "최신" });
        expect(oldSignal.aborted).toBe(true);
        act(() => jest.advanceTimersByTime(300));

        await act(async () => {
            oldRequest.resolve(suggestionResponse(["이전 결과"]));
            newRequest.resolve(suggestionResponse(["최신 결과"]));
            await Promise.resolve();
            await Promise.resolve();
        });
        expect(result.current.suggestions).toEqual(["최신 결과"]);
        const newSignal = fetchMock.mock.calls[1][1].signal as AbortSignal;
        unmount();
        expect(newSignal.aborted).toBe(true);
    });

    it("does not request suggestions for a short search term", () => {
        global.fetch = jest.fn();
        const { result } = renderHook(() => useAuctionSuggestions("한"));
        act(() => jest.advanceTimersByTime(300));
        expect(fetch).not.toHaveBeenCalled();
        expect(result.current.suggestions).toEqual([]);
        expect(result.current.isVisible).toBe(false);
    });

    it("keeps delayed suggestions hidden after the input loses focus", async () => {
        const request = deferred<Response>();
        global.fetch = jest.fn(() => request.promise);
        const input = document.createElement("input");
        document.body.append(input);
        const { result } = renderHook(() => useAuctionSuggestions("검색"));
        result.current.inputRef.current = input;
        input.focus();

        act(() => jest.advanceTimersByTime(300));
        input.blur();
        await act(async () => {
            request.resolve(suggestionResponse(["늦은 결과"]));
            await Promise.resolve();
            await Promise.resolve();
        });

        expect(result.current.suggestions).toEqual(["늦은 결과"]);
        expect(result.current.isVisible).toBe(false);
        input.remove();
    });

    it("scrolls the active suggestion through its React ref", () => {
        global.fetch = jest.fn();
        const scrollIntoView = jest.fn();
        const button = document.createElement("li");
        button.scrollIntoView = scrollIntoView;
        const { result } = renderHook(() => useAuctionSuggestions(""));
        result.current.activeSuggestionRef.current = button;
        act(() => result.current.setActiveIndex(1));
        expect(scrollIntoView).toHaveBeenCalledWith({
            block: "nearest",
            behavior: "smooth",
        });
    });
});

describe("AuctionMarketLine", () => {
    function recentSalesState(
        sales: AuctionSale[],
        overrides: Partial<RecentSalesState> = {}
    ): RecentSalesState {
        return {
            ...emptyRecentSales,
            ...prepareRecentSales(sales),
            refreshedAt: "2026-08-20T04:00:00Z",
            queriedItemName: "비교 아이템",
            ...overrides,
        };
    }

    function comparisonSales(prices = [100, 200, 300]) {
        return prices.map((price, index) =>
            sale(`comparison-${index}`, price, 1, `2026-08-20T0${index}:00:00Z`)
        );
    }

    function renderMarketLine({
        lowest = 100,
        recentSales = recentSalesState(comparisonSales()),
        hasMore = false,
        optionFilters = {},
        baseItemPlain = true,
    }: {
        lowest?: number;
        recentSales?: RecentSalesState;
        hasMore?: boolean;
        optionFilters?: AuctionOptionFilters;
        baseItemPlain?: boolean;
    } = {}) {
        render(
            <AuctionMarketLine
                auction={{
                    summary: {
                        lowestUnitPrice: lowest,
                        medianUnitPrice: 250,
                        listingCount: 1,
                        totalQuantity: 1,
                    },
                    itemCounts: [["비교 아이템", 1]],
                    baseItemPlain,
                    hasMore,
                    loading: false,
                }}
                recentSales={recentSales}
                optionFilters={optionFilters}
            />
        );
        return screen;
    }

    it("shows the lowest price, one-hour sales and listing median of the base item", () => {
        const { container } = render(
            <AuctionMarketLine
                auction={{
                    summary: {
                        lowestUnitPrice: 64_200,
                        medianUnitPrice: 70_000,
                        listingCount: 3,
                        totalQuantity: 6,
                    },
                    itemCounts: [["비교 아이템", 3]],
                    baseItemPlain: false,
                    hasMore: false,
                    loading: false,
                }}
                recentSales={recentSalesState(comparisonSales())}
                optionFilters={{}}
            />
        );
        expect(container).toHaveTextContent("등록 최저가 6만4200 Gold");
        expect(container).toHaveTextContent("최근 1시간 거래가 200 Gold (3건)");
        expect(container).toHaveTextContent("매물 중앙값 7만 Gold");
    });

    it.each([
        [{ optionFilters: { enchantPrefix: "여명" } }, "조건에 맞는 최저가"],
        [{ hasMore: true }, "불러온 매물 중 최저가"],
    ])("names the lowest price after its source", (props, label) => {
        renderMarketLine(props);
        expect(screen.getByText(new RegExp(`^${label}`))).toBeVisible();
        expect(screen.queryByText(/등록 최저가/)).not.toBeInTheDocument();
    });

    it("asks for one item instead of pricing mixed listings", () => {
        const { container } = render(
            <AuctionMarketLine
                auction={{
                    summary: null,
                    itemCounts: [
                        ["나이트브링어 워로드", 67],
                        ["나이트브링어 팔라딘", 40],
                    ],
                    baseItemPlain: true,
                    hasMore: false,
                    loading: false,
                }}
                recentSales={{
                    ...emptyRecentSales,
                    queriedItemName: "나이트브링어",
                    noticeMessage: "정확한 아이템명을 선택해 주세요.",
                }}
                optionFilters={{}}
            />
        );
        expect(container).toHaveTextContent(
            /^아이템 이름을 하나로 정하면 시세가 나옵니다\.$/
        );
    });

    it.each([
        [100, [100, 200, 300], "50% 낮음"],
        [300, [100, 200, 300], "50% 높음"],
        [200, [100, 200, 300], "0% 같음"],
        [100, [100, 300, 500], "66.7% 낮음"],
        [40_000, [2, 3, 4], "1,333,233.3% 높음"],
    ] as Array<[number, number[], string]>)(
        "shows a neutral one-hour comparison for lowest %d",
        (lowest, prices, expected) => {
            const panel = renderMarketLine({
                lowest,
                recentSales: recentSalesState(comparisonSales(prices)),
            });
            expect(
                panel.getByText(`· 거래 중앙값 대비 ${expected}`)
            ).toBeVisible();
        }
    );

    it("hides the percentage for items whose options set their price", () => {
        const panel = renderMarketLine({ baseItemPlain: false });
        expect(panel.queryByText(/거래 중앙값 대비/)).not.toBeInTheDocument();
    });

    it.each([
        ["enchantment", { enchantName: "여명" }],
        [
            "reforge",
            { reforges: [{ optionName: "볼트 대미지", minLevel: 10 }] },
        ],
        ["Erg", { erg: { grade: "S", minLevel: 40 } }],
        ["prefix", { enchantPrefix: "여명" }],
        ["suffix", { enchantSuffix: "여명" }],
        ["echo", { echostone: { color: 1 } }],
        ["relic", { murias: { effectId: 73020, minLevel: 1 } }],
        ["totem zero", { totem: { maxdamage: 0 } }],
    ] as Array<[string, AuctionOptionFilters]>)(
        "hides the comparison for the %s filter",
        (_name, optionFilters) => {
            const panel = renderMarketLine({ optionFilters });
            expect(
                panel.queryByText(/거래 중앙값 대비/)
            ).not.toBeInTheDocument();
        }
    );

    it.each([0, 1, 2])(
        "hides the comparison for %i valid recent sales",
        count => {
            const panel = renderMarketLine({
                recentSales: recentSalesState(
                    comparisonSales().slice(0, count)
                ),
            });
            expect(
                panel.queryByText(/거래 중앙값 대비/)
            ).not.toBeInTheDocument();
        }
    );

    it.each([
        ["partial current listings", { hasMore: true }],
        [
            "partial recent sales",
            {
                recentSales: recentSalesState(comparisonSales(), {
                    hasMore: true,
                }),
            },
        ],
        [
            "loading recent sales",
            {
                recentSales: recentSalesState(comparisonSales(), {
                    loading: true,
                }),
            },
        ],
        [
            "recent-sales guidance",
            {
                recentSales: recentSalesState(comparisonSales(), {
                    noticeMessage: "정확한 이름 필요",
                }),
            },
        ],
        [
            "a recent-sales error",
            {
                recentSales: recentSalesState(comparisonSales(), {
                    errorMessage: "요청 실패",
                }),
            },
        ],
    ] as const)("hides the comparison for %s", (_name, props) => {
        const panel = renderMarketLine(props);
        expect(panel.queryByText(/거래 중앙값 대비/)).not.toBeInTheDocument();
    });
});

describe("RecentSalesLauncher", () => {
    function recentSalesState(sales: AuctionSale[]): RecentSalesState {
        return {
            ...emptyRecentSales,
            ...prepareRecentSales(sales),
            refreshedAt: "2026-08-20T04:00:00Z",
            queriedItemName: "비교 아이템",
        };
    }

    async function openRecentSalesChart(sales: AuctionSale[]) {
        const user = userEvent.setup();
        render(<RecentSalesLauncher recentSales={recentSalesState(sales)} />);
        await user.click(
            screen.getByRole("button", { name: /^최근 1시간 거래/ })
        );
        return within(
            screen.getByRole("dialog", { name: "최근 1시간 완료 거래" })
        );
    }

    it("states when there were no sales", () => {
        const { container } = render(
            <RecentSalesLauncher recentSales={recentSalesState([])} />
        );
        expect(container).toHaveTextContent("최근 1시간 거래 없음");
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("reports recent-sales loading, guidance, and error states", () => {
        const state = { ...emptyRecentSales, queriedItemName: "아이템" };
        const { container, rerender } = render(
            <RecentSalesLauncher recentSales={{ ...state, loading: true }} />
        );
        expect(container).toHaveTextContent(
            "최근 1시간 거래를 불러오는 중입니다."
        );
        rerender(
            <RecentSalesLauncher
                recentSales={{
                    ...state,
                    noticeMessage: "정확한 아이템명을 선택해 주세요.",
                }}
            />
        );
        expect(container).toHaveTextContent("정확한 아이템명을 선택해 주세요.");
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        rerender(
            <RecentSalesLauncher
                recentSales={{ ...state, errorMessage: "요청 실패" }}
            />
        );
        expect(screen.getByRole("alert")).toHaveTextContent("요청 실패");
    });

    it("plots recent prices chronologically between the summary and table", async () => {
        const panel = await openRecentSalesChart([
            sale("latest", 300, 1, "2026-08-20T03:00:00Z"),
            sale("earliest", 100, 1, "2026-08-20T01:00:00Z"),
            sale("middle", 200, 1, "2026-08-20T02:00:00Z"),
        ]);
        const chart = panel.getByRole("img", {
            name: "최근 1시간 완료 거래 단가 추이",
        });
        const metrics = panel.getByText("거래 수").closest("dl");
        const table = panel.getByRole("table");

        expect(chart).toHaveAttribute("viewBox", "0 0 640 200");
        expect(chart).toHaveClass("w-full");
        expect(within(chart).getByText("완료 단가 (Gold)")).toBeInTheDocument();
        expect(within(chart).getByText("거래 시각")).toBeInTheDocument();
        expect(chart.querySelector("polyline")).toHaveAttribute(
            "points",
            "4,162 320,95 636,28"
        );
        expect(chart.querySelectorAll("circle")).toHaveLength(3);
        expect(chart.querySelectorAll("circle title")).toHaveLength(3);
        expect(
            metrics!.compareDocumentPosition(chart) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
        expect(
            chart.compareDocumentPosition(table) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
        expect(panel.getAllByRole("row")).toHaveLength(4);
    });

    it.each([
        [
            "identical times and prices",
            [
                sale("a", 100, 1, "2026-08-20T01:00:00Z"),
                sale("b", 100, 1, "2026-08-20T01:00:00Z"),
                sale("c", 100, 1, "2026-08-20T01:00:00Z"),
            ],
        ],
        [
            "closely spaced times with an outlier",
            [
                sale("a", 100, 1, "2026-08-20T01:00:00.000Z"),
                sale("b", 101, 1, "2026-08-20T01:00:00.001Z"),
                sale("c", 1_000_000_000, 1, "2026-08-20T01:00:00.002Z"),
            ],
        ],
        [
            "extreme finite prices",
            [
                sale("a", Number.MAX_VALUE / 2, 1, "2026-08-20T01:00:00Z"),
                sale("b", Number.MAX_VALUE, 1, "2026-08-20T02:00:00Z"),
                sale("c", Number.MAX_VALUE * 0.75, 1, "2026-08-20T03:00:00Z"),
            ],
        ],
    ] as Array<[string, AuctionSale[]]>)(
        "keeps %s inside the SVG bounds",
        async (_name, sales) => {
            const panel = await openRecentSalesChart(sales);
            const chart = panel.getByRole("img", {
                name: "최근 1시간 완료 거래 단가 추이",
            });
            const circles = Array.from(chart.querySelectorAll("circle"));
            const coordinates = circles.flatMap(circle => [
                Number(circle.getAttribute("cx")),
                Number(circle.getAttribute("cy")),
            ]);
            const lineCoordinates = Array.from(
                chart.querySelectorAll("line")
            ).flatMap(line =>
                ["x1", "x2", "y1", "y2"].map(attribute =>
                    Number(line.getAttribute(attribute))
                )
            );

            expect(coordinates.every(Number.isFinite)).toBe(true);
            expect(lineCoordinates.every(Number.isFinite)).toBe(true);
            circles.forEach(circle => {
                expect(
                    Number(circle.getAttribute("cx"))
                ).toBeGreaterThanOrEqual(4);
                expect(Number(circle.getAttribute("cx"))).toBeLessThanOrEqual(
                    636
                );
                expect(
                    Number(circle.getAttribute("cy"))
                ).toBeGreaterThanOrEqual(28);
                expect(Number(circle.getAttribute("cy"))).toBeLessThanOrEqual(
                    162
                );
            });
            if (_name === "identical times and prices") {
                expect(
                    circles.map(circle => circle.getAttribute("cx"))
                ).toEqual(["320", "320", "320"]);
                expect(
                    circles.map(circle => circle.getAttribute("cy"))
                ).toEqual(["95", "95", "95"]);
            }
        }
    );

    it("plots only the same latest ten sales exposed by the table", async () => {
        const user = userEvent.setup();
        const sales = Array.from({ length: 11 }, (_, index) =>
            sale(
                `sale-${index}`,
                (index + 1) * 100,
                1,
                `2026-08-20T${String(index).padStart(2, "0")}:00:00Z`
            )
        );
        render(<RecentSalesLauncher recentSales={recentSalesState(sales)} />);
        await user.click(
            screen.getByRole("button", {
                name: /^최근 1시간 거래.*11건/,
            })
        );
        const dialog = within(
            screen.getByRole("dialog", { name: "최근 1시간 완료 거래" })
        );

        expect(
            dialog
                .getByRole("img", {
                    name: "최근 1시간 완료 거래 단가 추이",
                })
                .querySelectorAll("circle")
        ).toHaveLength(10);
        expect(dialog.getAllByRole("row")).toHaveLength(11);
        expect(dialog.queryByText("sale-0")).not.toBeInTheDocument();
        expect(dialog.getByText("sale-10")).toBeInTheDocument();
    });

    it("shows low-sample sales without a median", async () => {
        const user = userEvent.setup();
        const sales = [sale("first", 100, 2), sale("second", 300, 4)];
        render(
            <RecentSalesLauncher
                recentSales={{
                    ...emptyRecentSales,
                    sales,
                    summary: prepareRecentSales(sales).summary,
                    refreshedAt: "2026-08-20T04:00:00Z",
                    queriedItemName: "적은 거래",
                }}
            />
        );
        await user.click(
            screen.getByRole("button", {
                name: /^최근 1시간 거래.*2건/,
            })
        );
        const panel = within(
            screen.getByRole("dialog", { name: "최근 1시간 완료 거래" })
        );
        expect(panel.getByText("2건")).toBeInTheDocument();
        expect(panel.getByText("6개")).toBeInTheDocument();
        expect(
            panel.getByText(
                "최근 거래가 3건 미만이므로 중앙값을 표시하지 않습니다."
            )
        ).toBeInTheDocument();
        expect(panel.queryByText("거래 단가 중앙값")).not.toBeInTheDocument();
        expect(
            panel.queryByRole("img", {
                name: "최근 1시간 완료 거래 단가 추이",
            })
        ).not.toBeInTheDocument();
        expect(panel.getByRole("table")).toBeVisible();
    });

    it("shows a complete median and partial-data limits", async () => {
        const user = userEvent.setup();
        const sales = Array.from({ length: 11 }, (_, index) =>
            sale(
                `sale-${index}`,
                (index + 1) * 100,
                index + 1,
                `2026-08-20T${String(index).padStart(2, "0")}:00:00Z`
            )
        );
        render(
            <RecentSalesLauncher
                recentSales={{
                    ...emptyRecentSales,
                    sales: prepareRecentSales(sales).sales,
                    summary: prepareRecentSales(sales).summary,
                    hasMore: true,
                    refreshedAt: "2026-08-20T12:00:00Z",
                    queriedItemName: "활발한 거래",
                }}
            />
        );
        const trigger = screen.getByRole("button", {
            name: /^최근 1시간 거래.*11건/,
        });
        await user.click(trigger);
        const dialog = screen.getByRole("dialog", {
            name: "최근 1시간 완료 거래",
        });
        const panel = within(dialog);
        expect(dialog).toHaveAttribute("aria-modal", "true");
        expect(panel.getAllByRole("button", { name: "닫기" })[0]).toHaveFocus();
        expect(panel.getByText("활발한 거래")).toBeInTheDocument();
        expect(panel.getByText(/조회 완료:/)).toBeInTheDocument();
        expect(panel.getByText("불러온 거래 수")).toBeInTheDocument();
        expect(panel.getByText("11건")).toBeInTheDocument();
        expect(panel.getByText("66개")).toBeInTheDocument();
        const median = panel
            .getByText("불러온 거래 단가 중앙값")
            .closest("div");
        expect(within(median!).getByText("600 Gold")).toBeInTheDocument();
        expect(
            panel.queryByRole("img", {
                name: "최근 1시간 완료 거래 단가 추이",
            })
        ).not.toBeInTheDocument();
        expect(
            panel.getByText("가장 최근 10건을 표시합니다.")
        ).toBeInTheDocument();
        expect(panel.queryByText("sale-0")).not.toBeInTheDocument();
        expect(
            panel.getByText(
                "최근 1시간 전체가 아닌 현재 불러온 일부 완료 거래만 반영했습니다."
            )
        ).toBeInTheDocument();
        await user.keyboard("{Escape}");
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();
    });
});

describe("AuctionResults", () => {
    const baseProps = {
        sort: { key: "price", direction: "asc" } as const,
        baseItemName: "아이템" as string | null,
        exactNameOnly: true,
        itemCounts: [["아이템", 2]] as Array<[string, number]>,
        loadedItemCount: 2,
        optionEvaluation: null,
        canLoadMore: false,
        loadingMore: false,
        loadMoreFailed: false,
        loadMore: jest.fn(() => Promise.resolve()),
        pageItems: [] as AuctionItem[],
        currentItem: null,
        comparisonItems: [],
        canSelectItem: true,
        onSort: jest.fn(),
        onSelectItem: jest.fn(),
        onOpenItem: jest.fn(),
        onToggleComparison: jest.fn(),
    };

    it("shows unit and total prices and time left, but no options", () => {
        jest.useFakeTimers({ now: new Date("2026-12-17T06:00:00Z") });
        const { container } = render(
            <AuctionResults
                {...baseProps}
                pageItems={[
                    {
                        ...item("대량", 64_200, 100),
                        date_auction_expire: "2026-12-19T17:25:00.000Z",
                        item_option: [
                            { option_type: "공격", option_value: "12345" },
                        ],
                    },
                ]}
            />
        );
        jest.useRealTimers();
        const cells = screen.getAllByRole("cell");
        expect(cells.map(cell => cell.textContent)).toEqual([
            "100대량",
            "2일 11시간",
            "개당 : 6만4200 Gold전체 : 642만 Gold",
            "",
        ]);
        expect(container).not.toHaveTextContent("12345");
        expect(
            screen.getByRole("checkbox", {
                name: "대량, 개당 6만4200 Gold, 100개, 남은 시간 2일 11시간 비교 선택",
            })
        ).toBeVisible();
        expect(
            screen.queryByRole("link", { name: "시세 페이지" })
        ).not.toBeInTheDocument();
    });

    it("sorts, opens, compares, and tells the sort direction", async () => {
        const user = userEvent.setup();
        const listing = item("아이템 0", 100);
        render(<AuctionResults {...baseProps} pageItems={[listing]} />);
        expect(
            screen.getByRole("columnheader", { name: "가격" })
        ).toHaveAttribute("aria-sort", "ascending");
        expect(
            screen.getByRole("columnheader", { name: "남은 시간" })
        ).not.toHaveAttribute("aria-sort");
        await user.click(screen.getByRole("button", { name: "남은 시간" }));
        expect(baseProps.onSort).toHaveBeenCalledWith("time");
        await user.click(screen.getByRole("button", { name: "아이템 0" }));
        expect(baseProps.onOpenItem).toHaveBeenCalledWith(listing);
        await user.click(screen.getByRole("checkbox"));
        expect(baseProps.onToggleComparison).toHaveBeenCalledWith(listing);
    });

    it("asks to choose one of the mixed items", async () => {
        const user = userEvent.setup();
        const props = {
            ...baseProps,
            baseItemName: null,
            itemCounts: [
                ["나이트브링어 워로드", 67],
                ["나이트브링어 팔라딘", 40],
            ] as Array<[string, number]>,
        };
        const { rerender } = render(<AuctionResults {...props} />);
        await user.selectOptions(
            screen.getByRole("combobox", { name: "아이템 선택" }),
            "나이트브링어 팔라딘"
        );
        expect(baseProps.onSelectItem.mock.calls).toEqual([
            ["나이트브링어 팔라딘"],
        ]);
        rerender(<AuctionResults {...props} canSelectItem={false} />);
        expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
        // Also while a base item exists but the other names are shown.
        const based = { ...props, baseItemName: "나이트브링어 워로드" };
        rerender(<AuctionResults {...based} />);
        expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
        rerender(<AuctionResults {...based} exactNameOnly={false} />);
        expect(screen.getByRole("combobox")).toBeVisible();
    });

    it("offers the remaining listings and a retry", async () => {
        const user = userEvent.setup();
        const props = {
            ...baseProps,
            loadedItemCount: 2500,
            canLoadMore: true,
        };
        const { rerender } = render(<AuctionResults {...props} />);
        expect(
            screen.getByText(/매물이 더 있습니다. 지금은 2,500개까지/)
        ).toBeVisible();
        const button = screen.getByRole("button", { name: "더 불러오기" });
        await user.click(button);
        expect(baseProps.loadMore).toHaveBeenCalledTimes(1);
        expect(button).toHaveFocus();
        rerender(<AuctionResults {...props} loadMoreFailed />);
        expect(screen.getByRole("alert")).toHaveTextContent(
            "매물을 더 불러오지 못했습니다."
        );
        expect(screen.getByRole("button", { name: "다시 시도" })).toBeVisible();
    });

    it("explains listings whose options could not be judged", () => {
        render(
            <AuctionResults
                {...baseProps}
                optionEvaluation={{
                    scannedCount: 1234,
                    unevaluableCount: 1000,
                    sourceComplete: true,
                }}
            />
        );
        expect(
            screen.getByText(
                "전체 1,234개 매물 가운데 옵션 값을 판정할 수 없는 1,000개는 결과에서 제외했습니다."
            )
        ).toBeVisible();
    });
});

describe("AuctionStatus", () => {
    const props = {
        auction: {
            loading: false,
            errorMessage: null as string | null,
            hasMore: false,
        },
        activeSearch: {
            itemName: "나이트브",
            category: categories[0],
            optionFilters: {} as AuctionOptionFilters,
        },
        suggestions: [] as string[],
        searchTerm: "나이트브",
        onRetry: jest.fn(),
        onClearOptions: jest.fn(),
        onSelectItem: jest.fn(),
    };

    it("only guides before the first search", () => {
        const { container } = render(
            <AuctionStatus {...props} activeSearch={null} />
        );
        expect(container).toHaveTextContent(
            /^아이템 이름이나 카테고리로 찾아보세요\.$/
        );
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("offers to drop the options first", async () => {
        const user = userEvent.setup();
        render(
            <AuctionStatus
                {...props}
                suggestions={["나이트브링어 워로드"]}
                activeSearch={{
                    ...props.activeSearch,
                    optionFilters: { enchantPrefix: "여명" },
                }}
            />
        );
        await user.click(
            screen.getByRole("button", { name: "세부 옵션 해제하고 다시 검색" })
        );
        expect(props.onClearOptions).toHaveBeenCalledTimes(1);
        expect(screen.getAllByRole("button")).toHaveLength(1);
    });

    it("then offers up to five similar names for the searched text", async () => {
        const user = userEvent.setup();
        const suggestions = ["나이트브", "가", "나", "다", "라", "마", "바"];
        const { rerender } = render(
            <AuctionStatus {...props} suggestions={suggestions} />
        );
        expect(
            screen.getAllByRole("button").map(button => button.textContent)
        ).toEqual(["가", "나", "다", "라", "마"]);
        await user.click(screen.getByRole("button", { name: "나" }));
        expect(props.onSelectItem.mock.calls).toEqual([["나"]]);
        rerender(
            <AuctionStatus
                {...props}
                suggestions={suggestions}
                searchTerm="다른 글자"
            />
        );
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
        expect(screen.getByText("지금 등록된 매물이 없습니다.")).toBeVisible();
    });

    it("does not claim an empty auction while listings are unloaded", () => {
        render(
            <AuctionStatus
                {...props}
                auction={{ ...props.auction, hasMore: true }}
            />
        );
        expect(
            screen.getByText(/불러온 매물 중에는 찾는 아이템이 없습니다/)
        ).toBeVisible();
        expect(screen.queryByText(/등록된 매물이 없/)).not.toBeInTheDocument();
    });

    it("retries after an error without calling it an empty result", async () => {
        const user = userEvent.setup();
        render(
            <AuctionStatus
                {...props}
                auction={{
                    ...props.auction,
                    errorMessage: "매물을 불러오지 못했습니다.",
                }}
            />
        );
        expect(screen.queryByText(/매물이 없습니다/)).not.toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "다시 시도" }));
        expect(props.onRetry).toHaveBeenCalledTimes(1);
    });
});

function OptionsDialogHarness({
    options = [
        {
            option_type: "인챈트",
            option_sub_type: "접두",
            option_value: "여명",
            option_desc: "최대 대미지 10 증가, 수리비 5% 증가",
        },
        {
            option_type: "인챈트 종류",
            option_sub_type: "접두",
            option_value: "여명",
        },
    ],
}: {
    options?: ItemOption[];
}) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" onClick={() => setOpen(true)}>
                옵션 열기
            </button>
            {open && (
                <ItemDetailWindow
                    item={{
                        listingId: "1",
                        item_name: "롱 소드",
                        item_display_name: "여명 롱 소드",
                        item_count: 1,
                        auction_price_per_unit: 1234567,
                        date_auction_expire: "2026-12-18T00:00:00Z",
                        item_option: options,
                    }}
                    compared={false}
                    onToggleComparison={jest.fn()}
                    onClose={() => setOpen(false)}
                />
            )}
        </>
    );
}

describe("auction dialogs", () => {
    it("focuses the item detail, closes it on Escape and restores the trigger", async () => {
        const user = userEvent.setup();
        render(<OptionsDialogHarness />);
        const trigger = screen.getByRole("button", { name: "옵션 열기" });
        await user.click(trigger);
        const dialog = await screen.findByRole("dialog", {
            name: "아이템 상세 정보",
        });
        expect(dialog).toHaveAttribute("aria-modal", "true");
        await within(dialog).findByText("[접두] 여명");
        expect(
            within(dialog).getByText("한손무기에 인챈트 가능")
        ).toBeInTheDocument();
        expect(
            screen.getAllByRole("button", { name: "닫기" })[0]
        ).toHaveFocus();
        await user.keyboard("{Escape}");
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();
    });

    it("shows the item name, price and expiry in Korean time", async () => {
        const user = userEvent.setup();
        render(<OptionsDialogHarness options={[]} />);
        await user.click(screen.getByRole("button", { name: "옵션 열기" }));
        const dialog = screen.getByRole("dialog");
        expect(
            within(dialog).getByRole("heading", { name: "여명 롱 소드" })
        ).toBeInTheDocument();
        expect(dialog).toHaveTextContent("판매가123만4567 Gold");
        expect(dialog).toHaveTextContent("만료: 2026. 12. 18. 오전 9:00:00");
        expect(dialog).toHaveTextContent("옵션이 없습니다.");
        expect(
            within(dialog).queryByRole("button", { name: /보기/ })
        ).not.toBeInTheDocument();
    });

    it("switches between detailed and compact options by button or Alt", async () => {
        const user = userEvent.setup();
        render(
            <OptionsDialogHarness
                options={[
                    {
                        option_type: "세공 옵션",
                        option_sub_type: "1",
                        option_value: "체력(20레벨:30.00 증가)",
                    },
                    {
                        option_type: "인챈트",
                        option_sub_type: "접미",
                        option_value: "미티어로이드 (랭크 4)",
                        option_desc: "배쉬 랭크 1 이상일 때 최대대미지 42 증가",
                    },
                ]}
            />
        );
        await user.click(screen.getByRole("button", { name: "옵션 열기" }));
        const dialog = screen.getByRole("dialog");
        await within(dialog).findByText("30.00 증가");
        expect(dialog).toHaveTextContent(
            "배쉬 랭크 1 이상일 때 최대대미지 42 증가 (22~48)"
        );

        await user.click(
            within(dialog).getByRole("button", { name: "간략히 보기(Alt)" })
        );
        expect(dialog).toHaveTextContent("체력(20 레벨)");
        expect(dialog).not.toHaveTextContent("30.00 증가");
        expect(dialog).toHaveTextContent("최대대미지 42 증가");
        expect(dialog).not.toHaveTextContent("배쉬 랭크");

        await user.keyboard("{Alt}");
        expect(dialog).toHaveTextContent("30.00 증가");
        expect(
            within(dialog).getByRole("button", { name: "간략히 보기(Alt)" })
        ).toBeInTheDocument();
    });

    it("offers no toggle when the compact view would be identical", async () => {
        const user = userEvent.setup();
        render(
            <OptionsDialogHarness
                options={[
                    {
                        option_type: "에코스톤 각성 능력",
                        option_value: "최대생명력 13 레벨",
                    },
                ]}
            />
        );
        await user.click(screen.getByRole("button", { name: "옵션 열기" }));
        await screen.findByText("최대생명력(13 레벨)");
        expect(
            screen.queryByRole("button", { name: /보기/ })
        ).not.toBeInTheDocument();
    });

    it("closes item options when the backdrop is clicked", async () => {
        const user = userEvent.setup();
        render(<OptionsDialogHarness />);
        await user.click(screen.getByRole("button", { name: "옵션 열기" }));
        const dialog = screen.getByRole("dialog");
        await user.click(dialog);
        expect(dialog).toBeInTheDocument();
        // Dragging out of the dialog, as when selecting text, is not a dismissal.
        await user.pointer([
            { target: dialog, keys: "[MouseLeft>]" },
            { target: dialog.parentElement!, keys: "[/MouseLeft]" },
        ]);
        expect(dialog).toBeInTheDocument();
        await user.pointer({
            target: dialog.parentElement!,
            keys: "[MouseRight]",
        });
        expect(dialog).toBeInTheDocument();
        await user.click(dialog.parentElement!);
        expect(dialog).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "옵션 열기" })).toHaveFocus();
    });
});
