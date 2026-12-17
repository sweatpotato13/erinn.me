import {
    act,
    fireEvent,
    render,
    renderHook,
    screen,
    within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, useRef, useState } from "react";

import { AuctionControls } from "@/app/auction/auction-controls";
import {
    AuctionResults,
    ItemOptionsDialog,
} from "@/app/auction/auction-results";
import {
    FavoritesDialog,
    FavoriteToolbar,
} from "@/app/auction/favorites-dialog";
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
    parseStoredFavorites,
    useFavorites,
} from "@/app/auction/use-favorites";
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

describe("parseStoredFavorites", () => {
    it.each([
        ["null input", null],
        ["malformed JSON", "{"],
        ["non-array JSON", JSON.stringify({ itemName: "검" })],
        [
            "an array containing invalid entries",
            JSON.stringify([{ itemName: "검", category: "무기" }, null]),
        ],
    ])("returns an empty array for %s", (_case, value) => {
        expect(parseStoredFavorites(value)).toEqual([]);
    });

    it("preserves valid favorites", () => {
        const favorites = [
            { itemName: "검", category: "무기" },
            { itemName: "포션", category: "소모품" },
        ];
        expect(parseStoredFavorites(JSON.stringify(favorites))).toEqual(
            favorites
        );
    });
});

describe("AuctionControls", () => {
    function controls({
        optionFilters = {},
        onApplyOptionFilters = jest.fn(),
        onChangeOptionFilters = jest.fn(),
    }: {
        optionFilters?: AuctionOptionFilters;
        onApplyOptionFilters?: (filters: AuctionOptionFilters) => void;
        onChangeOptionFilters?: (filters: AuctionOptionFilters) => void;
    } = {}) {
        const setSearchTerm = jest.fn();
        const setActiveIndex = jest.fn();
        const setIsVisible = jest.fn();
        const suggestions = {
            suggestions: ["첫 번째", "두 번째"],
            activeIndex: 0,
            setActiveIndex,
            isVisible: true,
            setIsVisible,
            inputRef: createRef<HTMLInputElement>(),
            activeSuggestionRef: createRef<HTMLButtonElement>(),
        };
        render(
            <AuctionControls
                searchTerm="검색"
                setSearchTerm={setSearchTerm}
                suggestions={suggestions}
                selectedCategory={categories[0]}
                setSelectedCategory={jest.fn()}
                loading={false}
                canShare={false}
                sharing={false}
                feedback={null}
                onShare={jest.fn()}
                optionFilters={optionFilters}
                onApplyOptionFilters={onApplyOptionFilters}
                onChangeOptionFilters={onChangeOptionFilters}
            />
        );
        return { setSearchTerm, setActiveIndex, setIsVisible };
    }

    it("supports keyboard navigation and accessible suggestion buttons", async () => {
        const user = userEvent.setup();
        const model = controls();
        const input = screen.getByPlaceholderText("아이템명");
        fireEvent.keyDown(input, { key: "ArrowDown" });
        const update = model.setActiveIndex.mock.calls[0][0];
        expect(update(0)).toBe(1);

        fireEvent.keyDown(input, { key: "Enter" });
        expect(model.setSearchTerm).toHaveBeenCalledWith("첫 번째");
        expect(model.setIsVisible).toHaveBeenCalledWith(false);

        await user.click(screen.getByRole("button", { name: "두 번째" }));
        expect(model.setSearchTerm).toHaveBeenCalledWith("두 번째");
    });

    it("renders category choices as keyboard-focusable buttons", async () => {
        const user = userEvent.setup();
        const setSelectedCategory = jest.fn();
        const suggestions = {
            suggestions: [],
            activeIndex: 0,
            setActiveIndex: jest.fn(),
            isVisible: false,
            setIsVisible: jest.fn(),
            inputRef: createRef<HTMLInputElement>(),
            activeSuggestionRef: createRef<HTMLButtonElement>(),
        };
        render(
            <AuctionControls
                searchTerm=""
                setSearchTerm={jest.fn()}
                suggestions={suggestions}
                selectedCategory={categories[0]}
                setSelectedCategory={setSelectedCategory}
                loading={false}
                canShare={false}
                sharing={false}
                feedback={null}
                onShare={jest.fn()}
                optionFilters={{}}
                onApplyOptionFilters={jest.fn()}
                onChangeOptionFilters={jest.fn()}
            />
        );
        await user.click(screen.getByRole("button", { name: /^개조석$/ }));
        expect(setSelectedCategory).toHaveBeenCalledWith(categories[1]);
    });

    it("enables sharing only for an active search", async () => {
        const user = userEvent.setup();
        const onShare = jest.fn();
        const suggestions = {
            suggestions: [],
            activeIndex: 0,
            setActiveIndex: jest.fn(),
            isVisible: false,
            setIsVisible: jest.fn(),
            inputRef: createRef<HTMLInputElement>(),
            activeSuggestionRef: createRef<HTMLButtonElement>(),
        };
        const { rerender } = render(
            <AuctionControls
                searchTerm="검"
                setSearchTerm={jest.fn()}
                suggestions={suggestions}
                selectedCategory={categories[0]}
                setSelectedCategory={jest.fn()}
                loading={false}
                canShare={false}
                sharing={false}
                feedback={null}
                onShare={onShare}
                optionFilters={{}}
                onApplyOptionFilters={jest.fn()}
                onChangeOptionFilters={jest.fn()}
            />
        );
        expect(
            screen.getByRole("button", { name: "검색 공유" })
        ).toBeDisabled();

        rerender(
            <AuctionControls
                searchTerm="검"
                setSearchTerm={jest.fn()}
                suggestions={suggestions}
                selectedCategory={categories[0]}
                setSelectedCategory={jest.fn()}
                loading={false}
                canShare
                sharing={false}
                feedback={null}
                onShare={onShare}
                optionFilters={{}}
                onApplyOptionFilters={jest.fn()}
                onChangeOptionFilters={jest.fn()}
            />
        );
        await user.click(screen.getByRole("button", { name: "검색 공유" }));
        expect(onShare).toHaveBeenCalledTimes(1);
    });

    it.each(["검색", "조건 적용"])(
        "applies draft filters with %s",
        async buttonName => {
            const user = userEvent.setup();
            const onApplyOptionFilters = jest.fn();
            controls({ onApplyOptionFilters });

            await user.click(
                screen.getByText("검색 필터", { selector: "summary" })
            );
            await user.type(screen.getByLabelText("접두 인챈트"), "  여명  ");
            await user.type(
                screen.getByLabelText("세공 1 옵션 이름"),
                "볼트  대미지"
            );
            await user.type(screen.getByLabelText("세공 1 최소 레벨"), "10");
            await user.click(
                screen.getByRole("checkbox", { name: "에르그 있음" })
            );
            await user.selectOptions(screen.getByLabelText("에르그 등급"), "S");
            await user.type(screen.getByLabelText("에르그 최소 레벨"), "40");
            await user.click(screen.getByRole("button", { name: buttonName }));

            expect(onApplyOptionFilters).toHaveBeenCalledWith({
                enchantPrefix: "여명",
                reforges: [{ optionName: "볼트 대미지", minLevel: 10 }],
                erg: { grade: "S", minLevel: 40 },
            });
        }
    );

    it("explains incomplete filters without applying them", async () => {
        const user = userEvent.setup();
        const onApplyOptionFilters = jest.fn();
        controls({ onApplyOptionFilters });

        await user.click(
            screen.getByText("검색 필터", { selector: "summary" })
        );
        await user.type(screen.getByLabelText("세공 1 옵션 이름"), "볼트");
        await user.click(screen.getByRole("button", { name: "조건 적용" }));

        expect(screen.getByRole("alert")).toHaveTextContent(
            "세공 옵션 이름과 최소 레벨을 함께 입력해주세요."
        );
        expect(onApplyOptionFilters).not.toHaveBeenCalled();
    });

    it("keeps active filters visible and removes them independently", async () => {
        const user = userEvent.setup();
        const onChangeOptionFilters = jest.fn();
        controls({
            optionFilters: {
                enchantName: "여명",
                reforges: [{ optionName: "볼트 대미지", minLevel: 10 }],
                erg: { grade: "S", minLevel: 40 },
            },
            onChangeOptionFilters,
        });

        expect(
            within(
                screen.getByRole("region", { name: "활성 검색 필터 조건" })
            ).getByText(/모든 활성 조건을 만족/)
        ).toHaveTextContent("최근 완료 거래에는 적용되지 않습니다.");
        expect(screen.getByText("인챈트 (위치 무관): 여명")).toBeVisible();
        expect(screen.getByText("세공: 볼트 대미지 10레벨 이상")).toBeVisible();
        expect(
            screen.getByText("에르그: 있음, S등급, 40레벨 이상")
        ).toBeVisible();

        await user.click(
            screen.getByRole("button", {
                name: "세공: 볼트 대미지 10레벨 이상 조건 제거",
            })
        );
        expect(onChangeOptionFilters).toHaveBeenCalledWith({
            enchantName: "여명",
            erg: { grade: "S", minLevel: 40 },
        });

        await user.click(
            screen.getByRole("button", { name: "검색 필터 조건 전체 해제" })
        );
        expect(onChangeOptionFilters).toHaveBeenLastCalledWith({});
    });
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
        expect(result.current.sortDirection).toBeNull();
        await act(async () => pendingSearch);
    });

    it("sorts loaded prices in both directions", async () => {
        global.fetch = jest
            .fn()
            .mockResolvedValue(
                response([item("비싼 아이템", 20), item("싼 아이템", 10)])
            );
        const { result } = renderHook(() => useAuctionSearch());
        await act(async () => result.current.search("아이템", categories[0]));
        expect(
            result.current.items.map(value => value.auction_price_per_unit)
        ).toEqual([10, 20]);
        expect(result.current.items.map(value => value.listingId)).toEqual([
            "1-1",
            "1-0",
        ]);

        act(() => result.current.sortByPrice());
        expect(
            result.current.items.map(value => value.auction_price_per_unit)
        ).toEqual([10, 20]);
        act(() => result.current.sortByPrice());
        expect(
            result.current.items.map(value => value.auction_price_per_unit)
        ).toEqual([20, 10]);
        act(() => result.current.sortByPrice());
        expect(
            result.current.items.map(value => value.auction_price_per_unit)
        ).toEqual([10, 20]);
    });

    async function searchFilterableItems() {
        const items = [
            item("철 검", 100, 2, "철 검 +1"),
            item("철 검", 200, 3, "철 검 +2"),
            item("가죽 장갑", 200, 4),
            item("", 300, 5, "이름 없는 매물"),
        ];
        const fetchMock = jest.fn().mockResolvedValue(response(items));
        global.fetch = fetchMock;
        const { result } = renderHook(() => useAuctionSearch());
        await act(async () => result.current.search("장비", categories[0]));
        return { result, fetchMock };
    }

    it("filters the loaded snapshot by exact name and inclusive price", async () => {
        const { result, fetchMock } = await searchFilterableItems();
        expect(result.current.loadedItemCount).toBe(4);
        expect(result.current.exactItemNames).toEqual(["가죽 장갑", "철 검"]);
        act(() =>
            result.current.applyResultFilters({
                exactItemName: "철 검",
                minUnitPrice: 100,
                maxUnitPrice: 200,
            })
        );
        expect(
            result.current.items.map(value => value.item_display_name)
        ).toEqual(["철 검 +1", "철 검 +2"]);
        expect(result.current.summary).toEqual({
            lowestUnitPrice: 100,
            medianUnitPrice: 150,
            listingCount: 2,
            totalQuantity: 5,
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("supports minimum, maximum, and equal price boundaries", async () => {
        const { result } = await searchFilterableItems();
        act(() => result.current.applyResultFilters({ minUnitPrice: 200 }));
        expect(
            result.current.items.map(value => value.auction_price_per_unit)
        ).toEqual([200, 200, 300]);
        act(() => result.current.applyResultFilters({ maxUnitPrice: 200 }));
        expect(
            result.current.items.map(value => value.auction_price_per_unit)
        ).toEqual([100, 200, 200]);
        act(() =>
            result.current.applyResultFilters({
                minUnitPrice: 200,
                maxUnitPrice: 200,
            })
        );
        expect(result.current.items).toHaveLength(2);
    });

    it("keeps the selected sort when result filters are cleared", async () => {
        const { result } = await searchFilterableItems();
        act(() => result.current.applyResultFilters({ maxUnitPrice: 200 }));
        act(() => result.current.sortByPrice());
        act(() => result.current.sortByPrice());
        act(() => result.current.clearResultFilters());
        expect(
            result.current.items.map(value => value.auction_price_per_unit)
        ).toEqual([300, 200, 200, 100]);
    });

    it("returns an empty summary when local filters match nothing", async () => {
        const { result, fetchMock } = await searchFilterableItems();
        act(() => result.current.applyResultFilters({ minUnitPrice: 999 }));
        expect(result.current.items).toEqual([]);
        expect(result.current.summary).toBeNull();
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("clears result filters for a new search and reset", async () => {
        global.fetch = jest
            .fn()
            .mockResolvedValueOnce(response([item("첫 결과", 100)]))
            .mockResolvedValueOnce(response([item("다음 결과", 200)]));
        const { result } = renderHook(() => useAuctionSearch());

        await act(async () => result.current.search("첫 검색", categories[0]));
        act(() => result.current.applyResultFilters({ minUnitPrice: 100 }));
        expect(result.current.resultFilters).toEqual({ minUnitPrice: 100 });

        await act(async () =>
            result.current.search("다음 검색", categories[0])
        );
        expect(result.current.resultFilters).toEqual({});
        expect(result.current.items[0].item_name).toBe("다음 결과");

        act(() => result.current.applyResultFilters({ maxUnitPrice: 200 }));
        act(() => result.current.reset());
        expect(result.current.resultFilters).toEqual({});
        expect(result.current.loadedItemCount).toBe(0);
    });

    it("updates summary metadata for each successful search", async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date("2026-08-19T01:00:00.000Z"));
        global.fetch = jest
            .fn()
            .mockResolvedValueOnce(
                response(
                    [item("첫 아이템", 100, 2), item("둘째 아이템", 300, 4)],
                    true
                )
            )
            .mockResolvedValueOnce(response([item("최신 아이템", 500, 3)]));
        const { result } = renderHook(() => useAuctionSearch());

        await act(async () => result.current.search("첫 검색", categories[0]));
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
            result.current.search("다음 검색", categories[0])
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
            .mockResolvedValueOnce(response([item("이전 결과", 100)], true))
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
        const button = document.createElement("button");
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

describe("useFavorites", () => {
    afterEach(() => jest.restoreAllMocks());

    it("survives storage read and write failures", () => {
        jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("full");
        });
        const { result } = renderHook(() => useFavorites());
        expect(result.current.favorites).toEqual([]);
        act(() => result.current.add("검", categories[0]));
        expect(result.current.favorites).toEqual([
            { itemName: "검", category: categories[0] },
        ]);
    });

    it("rejects an empty favorite without persisting it", () => {
        const alert = jest.spyOn(window, "alert").mockImplementation();
        const setItem = jest.spyOn(Storage.prototype, "setItem");
        const { result } = renderHook(() => useFavorites());
        act(() => result.current.add("", categories[0]));
        expect(alert).toHaveBeenCalledWith("아이템 이름을 입력해주세요.");
        expect(setItem).not.toHaveBeenCalled();
    });
});

describe("AuctionResults", () => {
    const baseProps = {
        currentPage: 1,
        sortDirection: null,
        summary: null,
        hasMore: false,
        refreshedAt: null,
        errorMessage: null,
        loading: false,
        optionEvaluation: null,
        optionFilters: {},
        loadedItemCount: 0,
        exactItemNames: [],
        resultFilters: {},
        applyResultFilters: jest.fn(),
        clearResultFilters: jest.fn(),
        onSort: jest.fn(),
        onItemClick: jest.fn(),
        comparisonItems: [],
        comparisonNotice: null,
        onToggleComparison: jest.fn(),
        onRemoveComparison: jest.fn(),
        onClearComparison: jest.fn(),
        setCurrentPage: jest.fn(),
        recentSales: emptyRecentSales,
    };
    const refreshedAt = "2026-08-19T01:00:00.000Z";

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

    function renderComparison({
        lowest = 100,
        recentSales = recentSalesState(comparisonSales()),
        hasMore = false,
        optionFilters = {},
        resultFilters = {},
    }: {
        lowest?: number;
        recentSales?: RecentSalesState;
        hasMore?: boolean;
        optionFilters?: AuctionOptionFilters;
        resultFilters?: typeof baseProps.resultFilters;
    } = {}) {
        render(
            <AuctionResults
                {...baseProps}
                items={[item("비교 아이템", lowest)]}
                summary={{
                    lowestUnitPrice: lowest,
                    medianUnitPrice: lowest,
                    listingCount: 1,
                    totalQuantity: 1,
                }}
                hasMore={hasMore}
                refreshedAt={refreshedAt}
                recentSales={recentSales}
                optionFilters={optionFilters}
                resultFilters={resultFilters}
            />
        );
        return within(screen.getByRole("region", { name: "현재 등록 매물" }));
    }

    async function openRecentSalesChart(sales: AuctionSale[]) {
        const user = userEvent.setup();
        render(
            <AuctionResults
                {...baseProps}
                items={[]}
                recentSales={recentSalesState(sales)}
            />
        );
        expect(
            screen.queryByRole("img", {
                name: "최근 1시간 완료 거래 단가 추이",
            })
        ).not.toBeInTheDocument();
        await user.click(
            screen.getByRole("button", {
                name: `최근 1시간 완료 거래 ${sales.length}건 보기`,
            })
        );
        return within(
            screen.getByRole("dialog", { name: "최근 1시간 완료 거래" })
        );
    }

    it("does not link results to a price page", () => {
        render(<AuctionResults {...baseProps} items={[item("불타래", 100)]} />);
        expect(
            screen.queryByRole("link", { name: "시세 페이지" })
        ).not.toBeInTheDocument();
    });

    function renderCurrentMarketSnapshot() {
        render(
            <AuctionResults
                {...baseProps}
                items={[item("아이템", 100, 6)]}
                summary={{
                    lowestUnitPrice: 100,
                    medianUnitPrice: 200,
                    listingCount: 3,
                    totalQuantity: 6,
                }}
                refreshedAt={refreshedAt}
            />
        );
        const snapshot = screen.getByRole("region", {
            name: "경매 시장 현황",
        });
        const currentListings = within(snapshot).getByRole("region", {
            name: "현재 등록 매물",
        });
        return { snapshot, currentListings };
    }

    function expectMetric(
        currentListings: HTMLElement,
        label: string,
        value: string
    ) {
        const metric = within(currentListings).getByText(label).closest("div");
        expect(within(metric!).getByText(value)).toBeInTheDocument();
    }

    it("does not render or mutate pagination for empty results", () => {
        render(<AuctionResults {...baseProps} items={[]} />);
        expect(screen.getByText("결과가 없습니다.")).toBeInTheDocument();
        expect(
            screen.queryByRole("region", { name: "경매 시장 현황" })
        ).not.toBeInTheDocument();
        expect(screen.queryByLabelText("다음 페이지")).not.toBeInTheDocument();
        expect(baseProps.setCurrentPage).not.toHaveBeenCalled();
    });

    it("renders the named market snapshot with distinct data sources", () => {
        const { snapshot, currentListings } = renderCurrentMarketSnapshot();
        expect(
            within(snapshot).getByText(
                "현재 매물은 판매자의 제시 가격이며, 최근 거래는 최근 1시간 동안 실제 완료된 가격입니다."
            )
        ).toBeInTheDocument();
        expect(
            within(snapshot).getByRole("heading", {
                level: 2,
                name: "경매 시장 현황",
            })
        ).toBeInTheDocument();
        expect(
            within(currentListings).getByRole("heading", {
                level: 3,
                name: "현재 등록 매물",
            })
        ).toBeInTheDocument();
        expect(
            within(currentListings).getByText(
                "판매자가 현재 제시한 매물의 가격과 수량입니다."
            )
        ).toBeInTheDocument();
    });

    it("renders current listing metrics and refresh metadata", () => {
        const { currentListings } = renderCurrentMarketSnapshot();
        expectMetric(currentListings, "최저 단가", "100 Gold");
        expectMetric(currentListings, "매물 단가 중앙값", "200 Gold");
        expectMetric(currentListings, "매물 수", "3개");
        expectMetric(currentListings, "총 수량", "6개");
        const panel = within(currentListings);
        expect(panel.getByText(/조회 완료:/)).toBeInTheDocument();
        expect(
            panel.getByText(/조회 완료:/).querySelector("time")
        ).toHaveAttribute("datetime", refreshedAt);
        expect(
            panel.queryByText(
                "필터 선택지와 요약은 현재 불러온 일부 매물만 반영합니다."
            )
        ).not.toBeInTheDocument();
        expect(panel.getByRole("button", { name: "아이템" })).toBeVisible();
        expect(
            panel.getByText("최저 단가").closest(".rounded-lg")
        ).not.toContainElement(panel.getByRole("table"));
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
            const panel = renderComparison({
                lowest,
                recentSales: recentSalesState(comparisonSales(prices)),
            });
            const metric = panel.getByText("최저 단가").closest("div");
            const badge = within(metric!).getByText(
                `최근 1시간 거래 중앙값 대비 ${expected}`
            );

            expect(badge).toHaveClass("badge-outline");
            expect(
                within(metric!).getByText(`${lowest.toLocaleString()} Gold`)
            ).toBeInTheDocument();
            expect(badge).not.toHaveTextContent(/저렴|비쌈|추천|구매/);
        }
    );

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
            const panel = renderComparison({ optionFilters });
            expect(
                panel.queryByText(/최근 1시간 거래 중앙값 대비/)
            ).not.toBeInTheDocument();
        }
    );

    it.each([0, 1, 2])(
        "hides the comparison for %i valid recent sales",
        count => {
            const panel = renderComparison({
                recentSales: recentSalesState(
                    comparisonSales().slice(0, count)
                ),
            });
            expect(
                panel.queryByText(/최근 1시간 거래 중앙값 대비/)
            ).not.toBeInTheDocument();
        }
    );

    it("hides the recent-sales comparison for local result filters", () => {
        const panel = renderComparison({
            resultFilters: { minUnitPrice: 90 },
        });
        expect(
            panel.queryByText(/최근 1시간 거래 중앙값 대비/)
        ).not.toBeInTheDocument();
    });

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
        const panel = renderComparison(props);
        expect(
            panel.queryByText(/최근 1시간 거래 중앙값 대비/)
        ).not.toBeInTheDocument();
    });

    it("renders empty and incomplete states without zero-valued statistics", () => {
        render(
            <AuctionResults
                {...baseProps}
                items={[]}
                hasMore={true}
                refreshedAt="2026-08-19T01:00:00.000Z"
            />
        );
        const summary = within(
            screen.getByRole("region", { name: "현재 등록 매물" })
        );
        expect(
            summary.getByText("현재 검색 조건에 유효한 매물이 없습니다.")
        ).toBeInTheDocument();
        expect(
            summary.getByText(
                "필터 선택지와 요약은 현재 불러온 일부 매물만 반영합니다."
            )
        ).toBeInTheDocument();
        expect(summary.queryByText(/0 Gold/)).not.toBeInTheDocument();
    });

    it("explains complete option-filter evaluation", () => {
        render(
            <AuctionResults
                {...baseProps}
                items={[item("필터 결과", 100)]}
                summary={{
                    lowestUnitPrice: 100,
                    medianUnitPrice: 100,
                    listingCount: 1,
                    totalQuantity: 1,
                }}
                refreshedAt="2026-08-20T04:00:00Z"
                optionEvaluation={{
                    scannedCount: 1234,
                    unevaluableCount: 1000,
                    sourceComplete: true,
                }}
            />
        );

        expect(
            screen.getByText(
                /검색 필터 조건으로 전체 1,234개 매물을 확인했습니다/
            )
        ).toHaveTextContent(
            "옵션 값을 판정할 수 없는 1,000개 매물은 결과에서 제외했습니다."
        );
    });

    it("uses buttons for sorting, item options, and non-empty pagination", async () => {
        const user = userEvent.setup();
        const onSort = jest.fn();
        const onItemClick = jest.fn();
        const onToggleComparison = jest.fn();
        const setCurrentPage = jest.fn();
        const items = Array.from({ length: 11 }, (_, index) =>
            item(`아이템 ${index}`, index)
        );
        render(
            <AuctionResults
                {...baseProps}
                items={items}
                onSort={onSort}
                onItemClick={onItemClick}
                onToggleComparison={onToggleComparison}
                setCurrentPage={setCurrentPage}
                refreshedAt="2026-08-20T04:00:00Z"
            />
        );
        await user.click(
            screen.getByRole("button", { name: "가격 기준 정렬" })
        );
        expect(onSort).toHaveBeenCalled();
        await user.click(screen.getByRole("button", { name: "아이템 0" }));
        expect(onItemClick).toHaveBeenCalledWith(items[0]);
        await user.click(
            screen.getByRole("checkbox", { name: /아이템 0.*비교 선택/ })
        );
        expect(onToggleComparison).toHaveBeenCalledWith(items[0]);
        await user.click(screen.getByLabelText("다음 페이지"));
        expect(setCurrentPage.mock.calls[0][0](1)).toBe(2);
    });

    it("applies a validated result filter and restores trigger focus", async () => {
        const user = userEvent.setup();
        const applyResultFilters = jest.fn();
        const setCurrentPage = jest.fn();
        render(
            <AuctionResults
                {...baseProps}
                items={[item("철 검", 100), item("가죽 장갑", 200)]}
                loadedItemCount={2}
                exactItemNames={["가죽 장갑", "철 검"]}
                refreshedAt={refreshedAt}
                applyResultFilters={applyResultFilters}
                setCurrentPage={setCurrentPage}
            />
        );

        const trigger = screen.getByRole("button", { name: "결과 필터" });
        await user.click(trigger);
        const dialog = screen.getByRole("dialog", { name: "결과 필터" });
        expect(dialog).toHaveAttribute("aria-modal", "true");
        expect(
            within(dialog).getByRole("button", { name: "닫기" })
        ).toHaveFocus();
        await user.selectOptions(
            within(dialog).getByLabelText("정확한 아이템"),
            "철 검"
        );
        await user.type(within(dialog).getByLabelText("최소 단가"), "100");
        await user.type(within(dialog).getByLabelText("최대 단가"), "200");
        await user.click(within(dialog).getByRole("button", { name: "적용" }));

        expect(applyResultFilters).toHaveBeenCalledWith({
            exactItemName: "철 검",
            minUnitPrice: 100,
            maxUnitPrice: 200,
        });
        expect(setCurrentPage.mock.calls[0][0](9)).toBe(1);
        expect(trigger).toHaveFocus();
    });

    it("shows one logical range count, clears it, and resets pagination", async () => {
        const user = userEvent.setup();
        const clearResultFilters = jest.fn();
        const setCurrentPage = jest.fn();
        render(
            <AuctionResults
                {...baseProps}
                items={[item("철 검", 100)]}
                loadedItemCount={1}
                exactItemNames={["가죽 장갑", "철 검"]}
                resultFilters={{
                    exactItemName: "철 검",
                    minUnitPrice: 100,
                    maxUnitPrice: 200,
                }}
                refreshedAt={refreshedAt}
                clearResultFilters={clearResultFilters}
                setCurrentPage={setCurrentPage}
            />
        );

        expect(
            screen.getByRole("button", { name: "결과 필터, 2개 적용" })
        ).toBeVisible();
        await user.click(
            screen.getByRole("button", { name: "결과 필터 전체 해제" })
        );
        expect(clearResultFilters).toHaveBeenCalledTimes(1);
        expect(setCurrentPage.mock.calls[0][0](3)).toBe(1);
    });

    it("omits a redundant exact-item selector and discards a closed draft", async () => {
        const user = userEvent.setup();
        render(
            <AuctionResults
                {...baseProps}
                items={[item("철 검", 100)]}
                loadedItemCount={1}
                exactItemNames={["철 검"]}
                resultFilters={{ minUnitPrice: 100 }}
                refreshedAt={refreshedAt}
            />
        );

        const trigger = screen.getByRole("button", {
            name: "결과 필터, 1개 적용",
        });
        await user.click(trigger);
        expect(
            screen.queryByLabelText("정확한 아이템")
        ).not.toBeInTheDocument();
        const minimum = screen.getByLabelText("최소 단가");
        expect(minimum).toHaveValue(100);
        await user.clear(minimum);
        await user.type(minimum, "200");
        await user.click(screen.getByRole("button", { name: "닫기" }));
        await user.click(trigger);
        expect(screen.getByLabelText("최소 단가")).toHaveValue(100);
    });

    it.each(["0", "-1", "1.5", "9007199254740992"])(
        "rejects invalid unit price %s without applying",
        async value => {
            const user = userEvent.setup();
            const applyResultFilters = jest.fn();
            render(
                <AuctionResults
                    {...baseProps}
                    items={[item("철 검", 100)]}
                    loadedItemCount={1}
                    exactItemNames={["철 검"]}
                    refreshedAt={refreshedAt}
                    applyResultFilters={applyResultFilters}
                />
            );
            await user.click(screen.getByRole("button", { name: "결과 필터" }));
            await user.type(screen.getByLabelText("최소 단가"), value);
            await user.click(screen.getByRole("button", { name: "적용" }));

            expect(screen.getByRole("alert")).toHaveTextContent(
                "단가는 1 이상의 정수로 입력해주세요."
            );
            expect(applyResultFilters).not.toHaveBeenCalled();
        }
    );

    it("rejects bad native numeric input and reversed ranges", async () => {
        const user = userEvent.setup();
        const applyResultFilters = jest.fn();
        render(
            <AuctionResults
                {...baseProps}
                items={[item("철 검", 100)]}
                loadedItemCount={1}
                exactItemNames={["철 검"]}
                refreshedAt={refreshedAt}
                applyResultFilters={applyResultFilters}
            />
        );
        await user.click(screen.getByRole("button", { name: "결과 필터" }));
        const minimum = screen.getByLabelText("최소 단가");
        fireEvent.change(minimum, { target: { value: "1e3" } });
        fireEvent.submit(minimum.closest("form")!);
        expect(screen.getByRole("alert")).toHaveTextContent(
            "단가는 1 이상의 정수로 입력해주세요."
        );
        expect(applyResultFilters).not.toHaveBeenCalled();

        fireEvent.change(minimum, { target: { value: "" } });
        Object.defineProperty(minimum, "validity", {
            configurable: true,
            value: { badInput: true },
        });
        fireEvent.submit(minimum.closest("form")!);
        expect(screen.getByRole("alert")).toHaveTextContent(
            "단가는 1 이상의 정수로 입력해주세요."
        );
        expect(applyResultFilters).not.toHaveBeenCalled();

        Object.defineProperty(minimum, "validity", {
            configurable: true,
            value: { badInput: false },
        });
        await user.type(minimum, "200");
        await user.type(screen.getByLabelText("최대 단가"), "100");
        await user.click(screen.getByRole("button", { name: "적용" }));
        expect(screen.getByRole("alert")).toHaveTextContent(
            "최소 단가는 최대 단가보다 클 수 없습니다."
        );
        expect(applyResultFilters).not.toHaveBeenCalled();
    });

    it("traps filter focus and closes on Escape", async () => {
        const user = userEvent.setup();
        render(
            <AuctionResults
                {...baseProps}
                items={[item("철 검", 100), item("가죽 장갑", 200)]}
                loadedItemCount={2}
                exactItemNames={["가죽 장갑", "철 검"]}
                refreshedAt={refreshedAt}
            />
        );
        const trigger = screen.getByRole("button", { name: "결과 필터" });
        await user.click(trigger);
        const dialog = screen.getByRole("dialog", { name: "결과 필터" });
        const close = within(dialog).getByRole("button", { name: "닫기" });
        const apply = within(dialog).getByRole("button", { name: "적용" });
        expect(close).toHaveFocus();
        await user.tab({ shift: true });
        expect(apply).toHaveFocus();
        await user.tab();
        expect(close).toHaveFocus();
        await user.keyboard("{Escape}");
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();
    });

    it("shows a filtered no-match state and separate price and quantity", () => {
        const largeItem = item("대량", 1_000_000, 2_000);
        const { rerender } = render(
            <AuctionResults
                {...baseProps}
                items={[]}
                loadedItemCount={2}
                exactItemNames={["가죽 장갑", "철 검"]}
                resultFilters={{ minUnitPrice: 999 }}
                refreshedAt={refreshedAt}
            />
        );
        expect(
            screen.getByText("적용한 결과 필터와 일치하는 매물이 없습니다.")
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "결과 필터 전체 해제" })
        ).toBeVisible();

        rerender(
            <AuctionResults
                {...baseProps}
                items={[item("한 개", 100), largeItem]}
                loadedItemCount={2}
                refreshedAt={refreshedAt}
            />
        );
        const singleRow = screen
            .getByRole("button", { name: "한 개" })
            .closest("tr")!;
        expect(within(singleRow).getByText("100 Gold")).toBeInTheDocument();
        expect(within(singleRow).getByText("1")).toBeInTheDocument();
        const largeRow = screen
            .getByRole("button", { name: "대량" })
            .closest("tr")!;
        expect(
            within(largeRow).getByText("1,000,000 Gold")
        ).toBeInTheDocument();
        expect(within(largeRow).getByText("2000")).toBeInTheDocument();
        expect(
            screen.getByRole("checkbox", {
                name: /대량, 1,000,000 Gold, 2000개/,
            })
        ).toBeVisible();
        expect(screen.getAllByRole("columnheader")).toHaveLength(6);
    });

    it("renders the dedicated empty recent-sales state", () => {
        render(
            <AuctionResults
                {...baseProps}
                items={[]}
                recentSales={{
                    ...baseProps.recentSales,
                    summary: {
                        transactionCount: 0,
                        totalQuantity: 0,
                        medianUnitPrice: null,
                    },
                    refreshedAt: "2026-08-20T04:00:00Z",
                    queriedItemName: "거래 없음",
                }}
            />
        );
        const trigger = screen.getByRole("button", {
            name: "최근 1시간 완료 거래 없음",
        });
        expect(trigger).toBeDisabled();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(screen.queryByText(/0 Gold/)).not.toBeInTheDocument();
    });

    it("announces recent-sales loading, guidance, and error states", () => {
        const { rerender } = render(
            <AuctionResults
                {...baseProps}
                items={[]}
                recentSales={{
                    ...emptyRecentSales,
                    queriedItemName: "조회 중",
                    loading: true,
                }}
            />
        );
        expect(screen.getByRole("status")).toHaveTextContent(
            "최근 1시간 완료 거래를 불러오는 중입니다."
        );

        rerender(
            <AuctionResults
                {...baseProps}
                items={[]}
                recentSales={{
                    ...emptyRecentSales,
                    queriedItemName: "부분 이름",
                    noticeMessage: "정확한 아이템명을 선택해 주세요.",
                }}
            />
        );
        expect(screen.getByRole("status")).toHaveTextContent(
            "정확한 아이템명을 선택해 주세요."
        );
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();

        rerender(
            <AuctionResults
                {...baseProps}
                items={[]}
                recentSales={{
                    ...emptyRecentSales,
                    queriedItemName: "오류",
                    errorMessage: "요청 실패",
                }}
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
        render(
            <AuctionResults
                {...baseProps}
                items={[]}
                recentSales={recentSalesState(sales)}
            />
        );
        await user.click(
            screen.getByRole("button", {
                name: "최근 1시간 완료 거래 11건 보기",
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
            <AuctionResults
                {...baseProps}
                items={[]}
                recentSales={{
                    ...baseProps.recentSales,
                    sales,
                    summary: prepareRecentSales(sales).summary,
                    refreshedAt: "2026-08-20T04:00:00Z",
                    queriedItemName: "적은 거래",
                }}
            />
        );
        await user.click(
            screen.getByRole("button", {
                name: "최근 1시간 완료 거래 2건 보기",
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
            <AuctionResults
                {...baseProps}
                items={[]}
                recentSales={{
                    ...baseProps.recentSales,
                    sales: prepareRecentSales(sales).sales,
                    summary: prepareRecentSales(sales).summary,
                    hasMore: true,
                    refreshedAt: "2026-08-20T12:00:00Z",
                    queriedItemName: "활발한 거래",
                }}
            />
        );
        const trigger = screen.getByRole("button", {
            name: "최근 1시간 완료 거래 11건 보기",
        });
        await user.click(trigger);
        const dialog = screen.getByRole("dialog", {
            name: "최근 1시간 완료 거래",
        });
        const panel = within(dialog);
        expect(dialog).toHaveAttribute("aria-modal", "true");
        expect(panel.getByRole("button", { name: "닫기" })).toHaveFocus();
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

    it("restores focus to the market heading when a search remounts an open sales modal", async () => {
        const user = userEvent.setup();
        const sales = [sale("first", 100), sale("second", 200)];
        const recentSales = {
            ...emptyRecentSales,
            sales,
            summary: prepareRecentSales(sales).summary,
            refreshedAt: "2026-08-20T04:00:00Z",
            queriedItemName: "첫 검색",
        };
        const { rerender } = render(
            <AuctionResults
                {...baseProps}
                items={[]}
                recentSales={recentSales}
            />
        );
        await user.click(
            screen.getByRole("button", {
                name: "최근 1시간 완료 거래 2건 보기",
            })
        );

        rerender(
            <AuctionResults
                {...baseProps}
                items={[]}
                recentSales={{
                    ...recentSales,
                    refreshedAt: "2026-08-20T05:00:00Z",
                    queriedItemName: "새 검색",
                }}
            />
        );

        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: "경매 시장 현황" })
        ).toHaveFocus();
    });

    it("keeps current and recent request states independent", () => {
        const sales = [
            sale("first", 100),
            sale("second", 200),
            sale("third", 300),
        ];
        const recentSales = {
            ...emptyRecentSales,
            sales,
            summary: prepareRecentSales(sales).summary,
            refreshedAt: "2026-08-20T04:00:00Z",
            queriedItemName: "독립 상태",
        };
        const { rerender } = render(
            <AuctionResults
                {...baseProps}
                items={[]}
                loading={true}
                recentSales={recentSales}
            />
        );
        expect(screen.getByRole("status")).toHaveTextContent(
            "현재 등록 매물을 불러오는 중입니다."
        );
        expect(
            screen.getByRole("button", {
                name: "최근 1시간 완료 거래 3건 보기",
            })
        ).toBeInTheDocument();

        rerender(
            <AuctionResults
                {...baseProps}
                items={[]}
                errorMessage="현재 매물 요청 실패"
                refreshedAt="2026-08-20T04:00:00Z"
                recentSales={recentSales}
            />
        );
        const currentListings = within(
            screen.getByRole("region", { name: "현재 등록 매물" })
        );
        expect(currentListings.getByRole("alert")).toHaveTextContent(
            "현재 매물 요청 실패"
        );
        expect(
            currentListings.queryByText(/조회 완료:/)
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("button", {
                name: "최근 1시간 완료 거래 3건 보기",
            })
        ).toBeInTheDocument();
    });
});

function FavoritesDialogHarness() {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    return (
        <>
            <FavoriteToolbar
                addButtonText="즐겨찾기 등록"
                onAdd={jest.fn()}
                onShow={() => setOpen(true)}
                showButtonRef={triggerRef}
            />
            {open && (
                <FavoritesDialog
                    favorites={[{ itemName: "검", category: "무기" }]}
                    onSelect={jest.fn()}
                    onRemove={jest.fn()}
                    onClose={() => setOpen(false)}
                    triggerRef={triggerRef}
                />
            )}
        </>
    );
}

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
                <ItemOptionsDialog
                    item={{
                        listingId: "1",
                        item_name: "롱 소드",
                        item_display_name: "여명 롱 소드",
                        item_count: 1,
                        auction_price_per_unit: 1234567,
                        date_auction_expire: "2026-12-18T00:00:00Z",
                        item_option: options,
                    }}
                    onClose={() => setOpen(false)}
                />
            )}
        </>
    );
}

describe("auction dialogs", () => {
    it("traps focus, closes on Escape, and restores the favorites trigger", async () => {
        const user = userEvent.setup();
        render(<FavoritesDialogHarness />);
        const trigger = screen.getByRole("button", { name: "즐겨찾기 보기" });
        await user.click(trigger);
        const dialog = screen.getByRole("dialog", { name: "즐겨찾기 목록" });
        expect(dialog).toHaveAttribute("aria-modal", "true");
        const favorite = screen.getByRole("button", { name: "검 (무기)" });
        const close = screen.getByRole("button", { name: "닫기" });
        expect(favorite).toHaveFocus();
        await user.tab({ shift: true });
        expect(close).toHaveFocus();
        await user.tab();
        expect(favorite).toHaveFocus();
        await user.keyboard("{Escape}");
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();
    });

    it("applies the same focus and Escape behavior to item options", async () => {
        const user = userEvent.setup();
        render(<OptionsDialogHarness />);
        const trigger = screen.getByRole("button", { name: "옵션 열기" });
        await user.click(trigger);
        const dialog = await screen.findByRole("dialog", {
            name: "여명 롱 소드 아이템 옵션",
        });
        expect(dialog).toHaveAttribute("aria-modal", "true");
        await within(dialog).findByText("[접두] 여명");
        expect(
            within(dialog).getByText("한손무기에 인챈트 가능")
        ).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "닫기" })).toHaveFocus();
        await user.keyboard("{Escape}");
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();
    });

    it("shows the item name and price like the in-game tooltip", async () => {
        const user = userEvent.setup();
        render(<OptionsDialogHarness options={[]} />);
        await user.click(screen.getByRole("button", { name: "옵션 열기" }));
        const dialog = screen.getByRole("dialog");
        expect(
            within(dialog).getByRole("heading", { name: "여명 롱 소드" })
        ).toBeInTheDocument();
        expect(dialog).toHaveTextContent("경매장 가격 : 1,234,567 골드");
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
