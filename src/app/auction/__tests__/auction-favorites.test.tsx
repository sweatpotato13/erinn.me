import {
    act,
    render,
    renderHook,
    screen,
    within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

import {
    FavoriteManageWindow,
    FavoriteRegisterWindow,
    FavoriteShortcuts,
} from "@/app/auction/auction-favorites";
import {
    type AuctionFavorite,
    FAVORITES_KEY,
    MAX_FAVORITES,
    parseStoredFavorites,
    prepareFavoriteSearch,
    useAuctionFavorites,
} from "@/app/auction/use-auction-favorites";
import type { AuctionUrlSearch } from "@/app/auction/use-auction-url-state";
import { categories } from "@/constant/categories";

const activeSearch: AuctionUrlSearch = {
    itemName: "검",
    category: "검",
    optionFilters: {
        enchantName: "여명",
        reforges: [{ optionName: "볼트 대미지", minLevel: 10 }],
        erg: { grade: "S", minLevel: 40 },
    },
};

function favorite(
    name: string,
    overrides: Partial<AuctionFavorite> = {}
): AuctionFavorite {
    return {
        name,
        itemName: "검",
        category: "검",
        optionFilters: { enchantName: "여명" },
        ...overrides,
    };
}

describe("auction favorite storage", () => {
    beforeEach(() => localStorage.clear());
    afterEach(() => jest.restoreAllMocks());

    it("keeps valid entries while normalizing and isolating bad data", () => {
        const parsed = parseStoredFavorites(
            JSON.stringify([
                favorite("  주력   검색  ", { itemName: "  검  " }),
                null,
                favorite("주력 검색"),
                favorite("폐기 카테고리", { category: "지원 종료" }),
            ])
        );

        expect(parsed).toEqual({
            favorites: [favorite("주력 검색")],
            discardedCount: 3,
        });
    });

    it.each([
        [null, 0],
        ["{broken", 1],
        [JSON.stringify({}), 1],
    ])("recovers from invalid storage: %p", (value, discardedCount) => {
        expect(parseStoredFavorites(value)).toEqual({
            favorites: [],
            discardedCount,
        });
    });

    it("allows category-only searches and keeps at most 40 unique favorites", () => {
        const stored = Array.from({ length: MAX_FAVORITES + 1 }, (_, index) =>
            favorite(`즐겨찾기 ${index}`, {
                itemName: "",
                category: categories[1],
            })
        );
        const parsed = parseStoredFavorites(JSON.stringify(stored));

        expect(parsed.favorites).toHaveLength(MAX_FAVORITES);
        expect(parsed.favorites[0]).toMatchObject({
            itemName: "",
            category: categories[1],
        });
        expect(parsed.discardedCount).toBe(1);
    });

    it("recovers supported conditions and reports obsolete ones", () => {
        const prepared = prepareFavoriteSearch(
            favorite("구형", {
                optionFilters: {
                    enchantName: "여명",
                    reforges: [{ optionName: "누락된 레벨" }],
                    erg: { grade: "A", minLevel: 20 },
                    socket: { count: 2 },
                },
            })
        );

        expect(prepared.search.optionFilters).toEqual({
            enchantName: "여명",
            erg: { grade: "A", minLevel: 20 },
        });
        expect(prepared.unsupportedConditions).toEqual([
            "세공 (reforges)",
            "지원하지 않는 조건 (socket)",
        ]);
    });

    it("adds, renames, and removes favorites in state and storage", () => {
        const { result } = renderHook(() => useAuctionFavorites());

        act(() => {
            expect(result.current.add("  주력   검색 ", activeSearch)).toEqual(
                expect.objectContaining({ success: true, kind: "success" })
            );
        });
        expect(result.current.favorites).toEqual([
            { name: "주력 검색", ...activeSearch },
        ]);

        act(() => {
            expect(result.current.rename("주력 검색", "새 이름")).toEqual(
                expect.objectContaining({ success: true })
            );
        });
        expect(result.current.favorites[0].name).toBe("새 이름");

        act(() => {
            expect(result.current.remove("새 이름")).toEqual(
                expect.objectContaining({ success: true })
            );
        });
        expect(result.current.favorites).toEqual([]);
        expect(JSON.parse(localStorage.getItem(FAVORITES_KEY)!)).toEqual([]);
    });

    it("rejects duplicate names and the forty-first favorite", () => {
        localStorage.setItem(
            FAVORITES_KEY,
            JSON.stringify(
                Array.from({ length: MAX_FAVORITES }, (_, index) =>
                    favorite(`즐겨찾기 ${index}`)
                )
            )
        );
        const setItem = jest.spyOn(Storage.prototype, "setItem");
        const { result } = renderHook(() => useAuctionFavorites());
        setItem.mockClear();

        let duplicate;
        let overLimit;
        act(() => {
            duplicate = result.current.add(" 즐겨찾기   0 ", activeSearch);
            overLimit = result.current.add("추가", activeSearch);
        });

        expect(duplicate).toEqual(
            expect.objectContaining({
                success: false,
                message: "같은 이름의 즐겨찾기가 이미 있습니다.",
            })
        );
        expect(overLimit).toEqual(
            expect.objectContaining({
                success: false,
                message: "즐겨찾기는 최대 40개까지 저장할 수 있습니다.",
            })
        );
        expect(setItem).not.toHaveBeenCalled();
    });

    it("rejects invalid names and rename collisions without writing", () => {
        localStorage.setItem(
            FAVORITES_KEY,
            JSON.stringify([favorite("첫 번째"), favorite("두 번째")])
        );
        const setItem = jest.spyOn(Storage.prototype, "setItem");
        const { result } = renderHook(() => useAuctionFavorites());
        setItem.mockClear();

        expect(result.current.add("   ", activeSearch)).toEqual(
            expect.objectContaining({
                success: false,
                message: "즐겨찾기 이름을 입력해주세요.",
            })
        );
        expect(result.current.add("가".repeat(51), activeSearch)).toEqual(
            expect.objectContaining({ success: false })
        );
        expect(result.current.rename("첫 번째", " 두   번째 ")).toEqual(
            expect.objectContaining({
                success: false,
                message: "같은 이름의 즐겨찾기가 이미 있습니다.",
            })
        );
        expect(setItem).not.toHaveBeenCalled();
    });

    it("keeps changes in memory and warns when storage is unavailable", () => {
        jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("full");
        });
        const { result } = renderHook(() => useAuctionFavorites());

        let operation;
        act(() => {
            operation = result.current.add("임시", activeSearch);
        });

        expect(operation).toEqual(
            expect.objectContaining({ success: true, kind: "warning" })
        );
        expect(result.current.favorites).toEqual([
            { name: "임시", ...activeSearch },
        ]);
        expect(result.current.storageWarning).toContain("현재 페이지");
    });

    it("keeps a favourite another tab saved after this tab loaded", () => {
        const { result } = renderHook(() => useAuctionFavorites());
        // Saved elsewhere, before this tab hears about it.
        localStorage.setItem(
            FAVORITES_KEY,
            JSON.stringify([favorite("다른 탭")])
        );

        act(() => {
            result.current.add("이 탭", activeSearch);
        });

        expect(
            JSON.parse(localStorage.getItem(FAVORITES_KEY)!).map(
                (saved: AuctionFavorite) => saved.name
            )
        ).toEqual(["다른 탭", "이 탭"]);
    });

    it("keeps unsaved favourites when storage is readable but full", () => {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify([favorite("기존")]));
        jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("full");
        });
        const { result } = renderHook(() => useAuctionFavorites());
        act(() => {
            result.current.add("첫째", activeSearch);
        });
        act(() => {
            result.current.add("둘째", activeSearch);
        });

        expect(result.current.favorites.map(saved => saved.name)).toEqual([
            "기존",
            "첫째",
            "둘째",
        ]);
    });

    it("shows the list another tab saved", () => {
        const { result } = renderHook(() => useAuctionFavorites());
        const send = (storageArea: Storage) =>
            act(() => {
                window.dispatchEvent(
                    new StorageEvent("storage", {
                        key: FAVORITES_KEY,
                        newValue: JSON.stringify([favorite("다른 탭")]),
                        storageArea,
                    })
                );
            });

        send(sessionStorage);
        expect(result.current.favorites).toEqual([]);
        send(localStorage);
        expect(result.current.favorites).toEqual([favorite("다른 탭")]);
    });

    it("rejects missing and structurally invalid active searches", () => {
        const { result } = renderHook(() => useAuctionFavorites());

        expect(result.current.add("없음", null)).toEqual(
            expect.objectContaining({ success: false })
        );
        expect(
            result.current.add("잘못됨", {
                ...activeSearch,
                optionFilters: {
                    reforges: [{ optionName: "레벨 없음" }],
                } as AuctionUrlSearch["optionFilters"],
            })
        ).toEqual(expect.objectContaining({ success: false }));
    });
});

describe("moving earlier favourites", () => {
    const OLD_KEYS = ["auctionOptionPresets", "favorites"] as const;
    const old = (index: number) => ({
        itemName: `아이템 ${index}`,
        category: categories[0],
    });
    function store(presets: unknown, favorites: unknown) {
        const stored = [presets, favorites].map(value => JSON.stringify(value));
        OLD_KEYS.forEach((key, at) => localStorage.setItem(key, stored[at]));
        return () => OLD_KEYS.map(key => localStorage.getItem(key));
    }
    const names = () =>
        renderHook(() => useAuctionFavorites()).result.current.favorites.map(
            ({ name }) => name
        );

    beforeEach(() => localStorage.clear());
    afterEach(() => jest.restoreAllMocks());

    it("keeps twenty of each and does not touch the old data", () => {
        const twenty = Array.from({ length: 20 }, (_, index) => index);
        const presets = twenty.map(index => favorite(`프리셋 ${index}`));
        const favorites = twenty.map(old);
        const readOld = store(presets, favorites);
        expect(names()).toEqual([
            ...presets.map(({ name }) => name),
            ...favorites.map(({ itemName }) => itemName),
        ]);
        expect(readOld()).toEqual([
            JSON.stringify(presets),
            JSON.stringify(favorites),
        ]);
    });

    it("moves them once, so deleted ones stay deleted", () => {
        store([favorite("주력")], [old(1)]);
        const { result, unmount } = renderHook(() => useAuctionFavorites());
        act(() => void result.current.remove("주력"));
        act(() => void result.current.remove("아이템 1"));
        unmount();
        expect(names()).toEqual([]);
    });

    it("numbers taken names and skips repeated searches", () => {
        store(
            [
                favorite("아이템 1"),
                favorite("같은 검색", { ...old(2), optionFilters: {} }),
            ],
            [
                old(1),
                { ...old(1), category: categories[1] },
                old(1),
                old(2),
                { ...old(3), category: "없어진 카테고리" },
                null,
            ]
        );
        const { result } = renderHook(() => useAuctionFavorites());
        expect(result.current.favorites.slice(2)).toEqual([
            { name: "아이템 1 2", ...old(1), optionFilters: {} },
            {
                name: "아이템 1 3",
                itemName: "아이템 1",
                category: categories[1],
                optionFilters: {},
            },
            { name: "아이템 3", ...old(3), optionFilters: {} },
        ]);
    });

    it("keeps a long item name within the name limit", () => {
        const itemName = "가".repeat(60);
        store(
            [],
            [
                { itemName, category: categories[0] },
                { itemName, category: categories[1] },
            ]
        );
        expect(names()).toEqual(["가".repeat(50), `${"가".repeat(48)} 2`]);
    });

    it("does not move them again over unreadable favourites", () => {
        store([favorite("주력")], [old(1)]);
        localStorage.setItem(FAVORITES_KEY, "{broken");
        expect(names()).toEqual([]);
    });

    it("shows them even when the new list cannot be written", () => {
        const readOld = store([favorite("주력")], [old(1)]);
        const before = readOld();
        jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("full");
        });
        const { result } = renderHook(() => useAuctionFavorites());
        expect(result.current.favorites).toHaveLength(2);
        expect(result.current.storageWarning).toContain("현재 페이지");
        expect(readOld()).toEqual(before);
    });
});

function WindowHarness({
    search = activeSearch,
    onSearch = jest.fn(),
}: {
    search?: AuctionUrlSearch | null;
    onSearch?: (search: AuctionUrlSearch) => void;
}) {
    const [open, setOpen] = useState<string | null>(null);
    const [review, setReview] = useState<string>();
    const favorites = useAuctionFavorites();
    const onClose = () => setOpen(null);
    return (
        <>
            <button onClick={() => setOpen("register")}>등록 열기</button>
            <button onClick={() => setOpen("manage")}>관리 열기</button>
            <FavoriteShortcuts
                favorites={favorites.favorites}
                onSearch={onSearch}
                onReview={name => {
                    setReview(name);
                    setOpen("manage");
                }}
            />
            {open === "register" && (
                <FavoriteRegisterWindow
                    {...{ favorites, search, onClose }}
                    onRegistered={jest.fn()}
                />
            )}
            {open === "manage" && (
                <FavoriteManageWindow
                    {...{ favorites, onSearch, onClose }}
                    initialName={review}
                />
            )}
        </>
    );
}

describe("favourite windows", () => {
    const press = (
        user: ReturnType<typeof userEvent.setup>,
        name: string | RegExp
    ) => user.click(screen.getByRole("button", { name }));

    beforeEach(() => localStorage.clear());

    it("registers the shown search under a name", async () => {
        const user = userEvent.setup();
        render(<WindowHarness />);
        expect(screen.getByText(/즐겨찾기에 등록하면/)).toBeVisible();
        await press(user, "등록 열기");
        const dialog = screen.getByRole("dialog", { name: "즐겨찾기 등록" });
        expect(dialog).toHaveTextContent(/세부 옵션.*여명.*볼트 대미지/);
        const name = screen.getByLabelText("즐겨찾기 이름");
        expect(name).toHaveFocus();
        expect(name).toHaveValue("검");
        await user.clear(name);
        await press(user, "확인");
        expect(screen.getByRole("alert")).toHaveTextContent(
            "즐겨찾기 이름을 입력해주세요."
        );
        await user.type(name, "주력{Enter}");
        expect(dialog).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: /^주력/ })).toBeVisible();
    });

    it("explains that there is nothing to register yet", async () => {
        const user = userEvent.setup();
        render(<WindowHarness search={null} />);
        await press(user, "등록 열기");
        await user.type(screen.getByLabelText("즐겨찾기 이름"), "주력");
        await press(user, "확인");
        expect(screen.getByRole("alert")).toHaveTextContent(
            "아이템 이름이나 카테고리를 먼저 정해주세요."
        );
    });

    it("renames, deletes and searches the selected favourite", async () => {
        const user = userEvent.setup();
        const onSearch = jest.fn();
        localStorage.setItem(
            FAVORITES_KEY,
            JSON.stringify([
                favorite("첫째"),
                favorite("둘째", {
                    itemName: "축복의 포션",
                    optionFilters: {},
                }),
            ])
        );
        render(<WindowHarness onSearch={onSearch} />);
        await press(user, "관리 열기");
        await press(user, "둘째");
        await press(user, "즐겨찾기 이름 변경");
        const name = screen.getByLabelText("즐겨찾기 이름");
        expect(name).toHaveFocus();
        await user.clear(name);
        await user.type(name, "첫째");
        await press(user, "이 이름으로 변경");
        expect(screen.getByRole("alert")).toHaveTextContent(
            "같은 이름의 즐겨찾기가 이미 있습니다."
        );
        await user.clear(name);
        await user.type(name, "포션{Enter}");
        expect(
            screen.getByRole("heading", { level: 3, name: "포션" })
        ).toBeVisible();
        const list = screen.getByRole("list", { name: "즐겨찾기 목록" });
        expect(
            within(list).getByRole("button", { name: "포션" })
        ).toHaveFocus();
        await press(user, "첫째");
        await press(user, "즐겨찾기 삭제");
        expect(screen.getByRole("status")).toHaveTextContent(
            "즐겨찾기를 삭제했습니다."
        );
        expect(
            within(list).getByRole("button", { name: "포션" })
        ).toHaveFocus();
        await press(user, "즐겨찾기 검색");
        expect(onSearch.mock.calls).toEqual([
            [{ itemName: "축복의 포션", category: "검", optionFilters: {} }],
        ]);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("moves the focus to the close button once the last favourite is deleted", async () => {
        const user = userEvent.setup();
        localStorage.setItem(FAVORITES_KEY, JSON.stringify([favorite("첫째")]));
        render(<WindowHarness />);
        await press(user, "관리 열기");
        await press(user, "즐겨찾기 삭제");
        expect(screen.getByText("등록한 즐겨찾기가 없습니다.")).toBeVisible();
        // The footer's button follows the title bar's ✕.
        expect(
            screen.getAllByRole("button", { name: "닫기" }).at(-1)
        ).toHaveFocus();
    });

    it("reviews a favourite with obsolete conditions before searching it", async () => {
        const user = userEvent.setup();
        const onSearch = jest.fn();
        localStorage.setItem(
            FAVORITES_KEY,
            JSON.stringify([
                favorite("정상"),
                favorite("구형", {
                    optionFilters: { enchantName: "여명", removedFilter: true },
                }),
            ])
        );
        render(<WindowHarness onSearch={onSearch} />);
        const supported = {
            itemName: "검",
            category: "검",
            optionFilters: { enchantName: "여명" },
        };
        await press(user, /^정상/);
        expect(onSearch.mock.calls).toEqual([[supported]]);
        await press(user, /^구형/);
        expect(onSearch).toHaveBeenCalledTimes(1);
        expect(screen.getByRole("alert")).toHaveTextContent("removedFilter");
        await press(user, "지원되는 조건으로 검색");
        expect(onSearch).toHaveBeenLastCalledWith(supported);
    });
});

it("migrates legacy reforge favorites in memory without rewriting storage", () => {
    const original = JSON.stringify([
        favorite("구형", {
            optionFilters: {
                enchantName: "여명",
                reforge: { optionName: "볼트 대미지", minLevel: 10 },
            },
        }),
    ]);
    localStorage.setItem(FAVORITES_KEY, original);
    const parsed = parseStoredFavorites(original);
    const prepared = prepareFavoriteSearch(parsed.favorites[0]);
    expect(prepared.search.optionFilters).toEqual({
        enchantName: "여명",
        reforges: [{ optionName: "볼트 대미지", minLevel: 10 }],
    });
    expect(prepared.unsupportedConditions).toEqual([]);
    expect(localStorage.getItem(FAVORITES_KEY)).toBe(original);
});

it("reports mixed old and new reforge groups even when their values agree", () => {
    const row = { optionName: "볼트 대미지", minLevel: 10 };
    const prepared = prepareFavoriteSearch(
        favorite("충돌", {
            optionFilters: {
                enchantName: "여명",
                reforge: row,
                reforges: [row],
            },
        })
    );
    expect(prepared.search.optionFilters).toEqual({ enchantName: "여명" });
    expect(prepared.unsupportedConditions).toHaveLength(1);
});

it.each([
    ["echostone", "murias"],
    ["echostone", "totem"],
    ["murias", "totem"],
    ["echostone", "murias", "totem"],
])("discards only conflicting target groups: %s / %s / %s", (...groups) => {
    const targetFilters: Record<string, unknown> = {
        echostone: { color: 1 },
        murias: { effectId: 73020, minLevel: 1 },
        totem: { maxdamage: 0 },
    };
    const stored = favorite("대상 충돌", {
        optionFilters: {
            ...activeSearch.optionFilters,
            ...Object.fromEntries(groups.map(key => [key, targetFilters[key]])),
        },
    });
    const original = JSON.stringify(stored);
    const prepared = prepareFavoriteSearch(stored);
    expect(prepared.search).toEqual(activeSearch);
    expect(prepared.unsupportedConditions).toHaveLength(groups.length);
    for (const key of groups) {
        expect(prepared.unsupportedConditions).toEqual(
            expect.arrayContaining([expect.stringContaining(`(${key}):`)])
        );
    }
    expect(JSON.stringify(stored)).toBe(original);
});

it("keeps a valid target group when the other target group is malformed", () => {
    const prepared = prepareFavoriteSearch(
        favorite("일부 복구", {
            optionFilters: {
                ...activeSearch.optionFilters,
                echostone: { color: 1 },
                murias: { effectId: 73020 },
            },
        })
    );
    expect(prepared.search.optionFilters).toEqual({
        ...activeSearch.optionFilters,
        echostone: { color: 1 },
    });
    expect(prepared.unsupportedConditions).toEqual(["무리아스 유물 (murias)"]);
});

it.each(["echo", "relic", "totem"])(
    "saves and restores %s with equipment filters",
    kind => {
        localStorage.clear();
        const search: AuctionUrlSearch = {
            ...activeSearch,
            optionFilters: {
                enchantName: "기존 이름",
                enchantPrefix: "여명",
                enchantSuffix: "편린",
                reforges: [1, 2, 3].map(n => ({
                    optionName: `효과${n}`,
                    minLevel: n,
                })),
                erg: {},
                echostone: {
                    color: 3,
                    minGrade: 30,
                    awakening: {
                        optionName: "보우 마스터리 최대 대미지",
                        minLevel: 20,
                    },
                    innate: { stat: "dexterity", minValue: 0 },
                },
            },
        };
        if (kind === "relic") {
            delete search.optionFilters.echostone;
            search.optionFilters.murias = { effectId: 73020, minLevel: 2 };
        }
        if (kind === "totem") {
            delete search.optionFilters.echostone;
            search.optionFilters.totem = { maxdamage: 0, strength: 5 };
        }
        const { result, unmount } = renderHook(() => useAuctionFavorites());
        act(() => {
            expect(result.current.add("전체 조건", search).success).toBe(true);
        });
        unmount();
        const restored = renderHook(() => useAuctionFavorites());
        expect(
            prepareFavoriteSearch(restored.result.current.favorites[0])
        ).toEqual({ search, unsupportedConditions: [] });
    }
);
