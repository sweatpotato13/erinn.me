import { expect, type Locator, type Page, test } from "@playwright/test";

const marketOptions = [
    [
        { option_type: "공격", option_value: "10", option_value2: "20" },
        { option_type: "밸런스", option_value: "30" },
        {
            option_type: "인챈트",
            option_sub_type: "접두",
            option_value: "여명",
            option_desc: "최대 대미지 10 증가, 수리비 5% 증가",
        },
    ],
    [
        {
            option_type: "인챈트",
            option_sub_type: "접두",
            option_value: "여명",
            option_desc: "수리비 7% 증가, 최대 대미지 15 증가",
        },
        { option_type: "공격", option_value: "12", option_value2: "20" },
    ],
    [
        { option_type: "에르그", option_sub_type: "A", option_value: "10" },
        { option_type: "공격", option_value: "9", option_value2: "20" },
    ],
    [{ option_type: "공격", option_value: "14", option_value2: "22" }],
];
const marketItems = Array.from({ length: 11 }, (_, index) => ({
    item_name: index < 4 ? "공통 아이템" : "기타 아이템",
    item_display_name: `아이템 ${index + 1}`,
    item_count: index + 1,
    auction_price_per_unit: (index + 1) * 100,
    date_auction_expire: "2026-08-20T00:00:00Z",
    item_option: marketOptions[index] ?? [],
}));
const marketFetchedAt = "2026-08-20T04:00:00.000Z";
const marketSales = [
    {
        item_name: "아이템",
        item_display_name: "두 번째 거래",
        item_count: 2,
        auction_price_per_unit: 200,
        date_auction_buy: "2026-08-20T02:00:00Z",
        auction_buy_id: "second",
        item_option: [],
    },
    {
        item_name: "아이템",
        item_display_name: "가장 최근 거래",
        item_count: 3,
        auction_price_per_unit: 300,
        date_auction_buy: "2026-08-20T03:00:00Z",
        auction_buy_id: "latest",
        item_option: [],
    },
    {
        item_name: "아이템",
        item_display_name: "첫 번째 거래",
        item_count: 1,
        auction_price_per_unit: 100,
        date_auction_buy: "2026-08-20T01:00:00Z",
        auction_buy_id: "first",
        item_option: [],
    },
];

type MarketRouteOptions = {
    currentHasMore?: boolean;
    recentHasMore?: boolean;
};

async function setupMarketRoutes(
    page: Page,
    { currentHasMore = true, recentHasMore = false }: MarketRouteOptions = {}
) {
    const counts = { auction: 0, history: 0 };
    const auctionResponse = (url: string) => {
        const filtered = Array.from(new URL(url).searchParams.keys()).some(
            key => key.startsWith("option_")
        );
        return filtered
            ? {
                  items: marketItems,
                  hasMore: false,
                  nextCursor: null,
                  evaluation: {
                      scannedCount: marketItems.length,
                      unevaluableCount: 1,
                  },
              }
            : {
                  items: marketItems,
                  hasMore: currentHasMore,
                  nextCursor: currentHasMore ? "next" : null,
              };
    };
    await page.route("**/api/suggest?**", route =>
        route.fulfill({ json: { suggestions: [] } })
    );
    await page.route("**/api/auction/keyword-search?**", route => {
        counts.auction += 1;
        return route.fulfill({ json: auctionResponse(route.request().url()) });
    });
    await page.route("**/api/auction?**", route => {
        counts.auction += 1;
        return route.fulfill({ json: auctionResponse(route.request().url()) });
    });
    await page.route("**/api/auction/history?**", route => {
        counts.history += 1;
        return route.fulfill({
            json: {
                sales: marketSales,
                hasMore: recentHasMore,
                fetchedAt: marketFetchedAt,
            },
        });
    });
    return counts;
}

async function openMarket(page: Page, options?: MarketRouteOptions) {
    const counts = await setupMarketRoutes(page, options);
    await page.goto("/auction", { waitUntil: "networkidle" });
    return counts;
}

function searchInput(page: Page) {
    return page.getByPlaceholder("아이템 이름을 입력하세요.");
}

/** Searches with Enter, as the in-game auction does. */
async function searchMarket(page: Page, itemName = "공통 아이템") {
    await searchInput(page).fill(itemName);
    await Promise.all([
        page.waitForResponse(
            response =>
                new URL(response.url()).pathname ===
                    "/api/auction/keyword-search" && response.ok()
        ),
        page.waitForResponse(
            response =>
                new URL(response.url()).pathname === "/api/auction/history" &&
                response.ok()
        ),
        searchInput(page).press("Enter"),
    ]);
    await expect(listingsOf(page).getByRole("table")).toBeVisible();
}

/** Narrows the mixed "아이템" listings to every loaded one. */
async function showAllListings(page: Page) {
    await page.getByRole("checkbox", { name: "이름 일치" }).uncheck();
}

function listingsOf(page: Page) {
    return page.getByRole("region", { name: "매물" });
}

function optionWindow(page: Page) {
    return page.getByRole("dialog", { name: "세부 옵션 검색" });
}

function conditionsOf(page: Page) {
    return page.getByRole("region", { name: "적용한 세부 옵션" });
}

async function openOptionWindow(page: Page) {
    await page.getByRole("button", { name: /^세부 옵션 검색/ }).click();
    return optionWindow(page);
}

async function addOption(dialog: Locator, row: number, kind: string) {
    await dialog.getByLabel(`옵션 ${row} 종류`).selectOption({ label: kind });
    return dialog.getByRole("group", { name: `옵션 ${row}`, exact: true });
}

async function selectCategory(page: Page, group: string, category: string) {
    const tree = page.getByRole("navigation", { name: "카테고리" });
    const toggle = tree.getByRole("button", { name: /^카테고리:/ });
    if (await toggle.isVisible()) await toggle.click();
    await tree.getByRole("button", { name: group }).click();
    await tree.getByRole("button", { name: category, exact: true }).click();
}

async function expectNoSidewaysScroll(page: Page) {
    await expect
        .poll(() =>
            page.evaluate(
                () =>
                    document.documentElement.scrollWidth <=
                    document.documentElement.clientWidth
            )
        )
        .toBe(true);
}

function recentSalesButton(page: Page) {
    return page.getByRole("button", { name: /^최근 1시간 거래.*3건/ });
}

/** From 1280px the detail is docked; below, it is a window. */
function itemDetail(page: Page) {
    const role =
        page.viewportSize()!.width >= 1280 ? "complementary" : "dialog";
    return page.getByRole(role, { name: "아이템 상세 정보" });
}

function recentSalesDialog(page: Page) {
    return page.getByRole("dialog", { name: "최근 1시간 완료 거래" });
}

async function expectRecentSalesChart(dialog: Locator) {
    const chart = dialog.getByRole("img", {
        name: "최근 1시간 완료 거래 단가 추이",
    });
    await expect(chart).toBeVisible();
    await expect(
        dialog.getByText("최근 1시간 완료 거래 단가 추이")
    ).toBeVisible();
    await expect(chart.getByText("완료 단가 (Gold)")).toBeVisible();
    await expect(chart.getByText("거래 시각", { exact: true })).toBeVisible();
    await expect(dialog.locator("tbody tr")).toHaveCount(3);
    await expect(chart.locator("circle")).toHaveCount(3);
    expect(
        await chart.evaluate(svg => {
            const figure = svg.closest("figure");
            return (
                figure?.previousElementSibling?.tagName === "DL" &&
                figure.nextElementSibling?.querySelector("table") !== null
            );
        })
    ).toBe(true);
    const chartBox = await chart.boundingBox();
    const contentBox = await chart.locator("..").boundingBox();
    expect(chartBox).not.toBeNull();
    expect(contentBox).not.toBeNull();
    expect(chartBox!.width).toBeLessThanOrEqual(contentBox!.width + 1);
}

async function closeRecentSalesChart(
    page: Page,
    dialog: Locator,
    trigger: Locator,
    listings: Locator
) {
    await dialog.getByRole("button", { name: "닫기" }).last().click();
    await expect(trigger).toBeFocused();
    await expect(searchInput(page)).toHaveValue("공통 아이템");
    await expect(listings.getByRole("table")).toBeVisible();
}

function comparisonCheckbox(page: Page, itemNumber: number) {
    return page.getByRole("checkbox", {
        name: new RegExp(`^아이템 ${itemNumber}, .*비교 선택$`),
    });
}

async function selectComparisonItems(page: Page, itemNumbers: number[]) {
    for (const itemNumber of itemNumbers) {
        const checkbox = comparisonCheckbox(page, itemNumber);
        await checkbox.click();
        await expect(checkbox).toBeChecked();
    }
}

const filteredFavorite = {
    name: "주력 장비",
    itemName: "공통 아이템",
    category: "검",
    optionFilters: {
        enchantPrefix: "여명",
        reforges: [{ optionName: "볼트 대미지", minLevel: 10 }],
        erg: { grade: "S", minLevel: 40 },
    },
};
const FILTERED_QUERY = new URLSearchParams({
    q: "공통 아이템",
    category: "검",
    option_enchant_prefix: "여명",
    option_reforge_1: "볼트 대미지",
    option_reforge_1_min_level: "10",
    option_erg: "present",
    option_erg_grade: "S",
    option_erg_min_level: "40",
});

async function readStorage(page: Page, key: string): Promise<unknown> {
    return page.evaluate(
        name => JSON.parse(localStorage.getItem(name)!) as unknown,
        key
    );
}

/** Seeds storage once, so a reload keeps what the page wrote since. */
async function seedStorage(page: Page, values: Record<string, unknown>) {
    await page.addInitScript(entries => {
        if (sessionStorage.getItem("seeded")) return;
        sessionStorage.setItem("seeded", "true");
        for (const [key, value] of Object.entries(entries))
            localStorage.setItem(
                key,
                typeof value === "string" ? value : JSON.stringify(value)
            );
    }, values);
}

async function manageFavorites(page: Page) {
    await page.getByRole("button", { name: "즐겨찾기 관리" }).click();
    return page.getByRole("dialog", { name: "즐겨찾기 관리" });
}

async function installHornNotificationFake(page: Page) {
    await page.addInitScript(() => {
        const notifications: Array<{
            title: string;
            options?: NotificationOptions;
        }> = [];
        class FakeNotification {
            static permission: NotificationPermission = "default";
            static requestPermission() {
                FakeNotification.permission = "granted";
                return Promise.resolve(FakeNotification.permission);
            }
            onclick: (() => void) | null = null;

            constructor(
                public title: string,
                public options?: NotificationOptions
            ) {
                notifications.push({ title, options });
            }

            close() {}
        }
        Object.defineProperty(window, "Notification", {
            configurable: true,
            value: FakeNotification,
        });
        Object.assign(window, { __hornNotifications: notifications });
        localStorage.setItem(
            "hornPreferences",
            JSON.stringify({
                selectedServer: "울프",
                alertKeywords: ["거래", "메시지"],
                soundEnabled: false,
                browserNotificationsEnabled: false,
            })
        );
    });
}

async function capturedHornNotifications(page: Page) {
    return page.evaluate(
        () =>
            (
                window as typeof window & {
                    __hornNotifications: Array<{
                        title: string;
                        options?: NotificationOptions;
                    }>;
                }
            ).__hornNotifications
    );
}

test("auction URL restores on open and refresh", async ({ page }) => {
    const counts = await setupMarketRoutes(page);
    await page.goto(
        "/auction?q=한글+검&category=검&option_enchant=여명&option_erg=present&option_erg_grade=S",
        { waitUntil: "networkidle" }
    );

    await expect(searchInput(page)).toHaveValue("한글 검");
    await expect(
        page
            .getByRole("navigation", { name: "카테고리" })
            .locator('[aria-current="true"]')
    ).toHaveText("검");
    await expect(page.getByText("인챈트 (위치 무관): 여명")).toBeVisible();
    await expect(page.getByText("에르그: 있음, S등급")).toBeVisible();
    await expect.poll(() => counts).toEqual({ auction: 1, history: 1 });

    await page.reload({ waitUntil: "networkidle" });
    await expect(searchInput(page)).toHaveValue("한글 검");
    await expect(page.getByText("인챈트 (위치 무관): 여명")).toBeVisible();
    await expect.poll(() => counts).toEqual({ auction: 2, history: 2 });
});

test("auction options validate, search, remove, clear, and follow history", async ({
    page,
}) => {
    const counts = await setupMarketRoutes(page);
    await page.goto("/auction", { waitUntil: "networkidle" });
    await searchInput(page).fill("공통 아이템");
    const dialog = await openOptionWindow(page);
    const reforge = await addOption(dialog, 1, "세공");
    await reforge.getByLabel("세공 이름").fill("볼트 대미지");
    await reforge.getByLabel("최소 레벨").press("Enter");
    await expect(dialog.getByRole("alert")).toHaveText(
        "세공 옵션 이름과 최소 레벨을 함께 입력해주세요."
    );
    expect(counts).toEqual({ auction: 0, history: 0 });
    expect(new URL(page.url()).searchParams.has("q")).toBe(false);

    await reforge.getByLabel("최소 레벨").fill("10");
    const prefix = await addOption(dialog, 2, "접두 인챈트");
    await prefix.getByLabel("접두 인챈트 이름").fill("여명");
    const erg = await addOption(dialog, 3, "에르그");
    await erg.getByLabel("에르그 등급").selectOption("S");
    await erg.getByLabel("최소 레벨").fill("40");
    await erg.getByLabel("최소 레벨").press("Enter");
    await expect(dialog).not.toBeVisible();

    await expect.poll(() => counts).toEqual({ auction: 1, history: 1 });
    const applied = new URL(page.url()).searchParams;
    for (const [key, value] of FILTERED_QUERY)
        expect(applied.get(key)).toBe(key === "category" ? null : value);

    const active = conditionsOf(page);
    await expect(active).toContainText("최근 거래가에는 적용되지 않습니다.");
    await expect(
        page.getByRole("button", { name: "세부 옵션 검색 (3)" })
    ).toBeVisible();
    await expect(
        listingsOf(page).getByText(
            "전체 11개 매물 가운데 옵션 값을 판정할 수 없는 1개는 결과에서 제외했습니다."
        )
    ).toBeVisible();
    await expect(page.getByRole("search")).toContainText(
        "조건에 맞는 최저가 100 Gold"
    );
    await expect(page.getByText(/거래 중앙값 대비/)).toHaveCount(0);

    await searchInput(page).fill("미제출 검색어");
    await active
        .getByRole("button", {
            name: "세공: 볼트 대미지 10레벨 이상 조건 제거",
        })
        .click();
    await expect.poll(() => counts.auction).toBe(2);
    await expect(searchInput(page)).toHaveValue("공통 아이템");
    expect(new URL(page.url()).searchParams.get("q")).toBe("공통 아이템");
    expect(new URL(page.url()).searchParams.has("option_reforge_1")).toBe(
        false
    );

    await active.getByRole("button", { name: "모두 지우기" }).click();
    await expect.poll(() => counts.auction).toBe(3);
    expect(Array.from(new URL(page.url()).searchParams.keys())).toEqual(["q"]);
    await expect(active).not.toBeVisible();

    await page.goBack();
    await expect(page.getByText("접두 인챈트: 여명")).toBeVisible();
    await expect.poll(() => counts.auction).toBe(4);
    await page.goForward();
    await expect(page.getByText("접두 인챈트: 여명")).not.toBeVisible();
    await expect.poll(() => counts.auction).toBe(5);
    await expectNoSidewaysScroll(page);
});

test("auction favourites save the committed search and drop current options", async ({
    page,
}) => {
    const counts = await setupMarketRoutes(page);
    await page.goto(`/auction?${FILTERED_QUERY}`, { waitUntil: "networkidle" });
    await searchInput(page).fill("저장하면 안 되는 초안");
    await page.getByRole("button", { name: "즐겨찾기 등록" }).click();
    const dialog = page.getByRole("dialog", { name: "즐겨찾기 등록" });
    await expect(
        dialog.getByText("세공: 볼트 대미지 10레벨 이상")
    ).toBeVisible();
    await dialog.getByLabel("즐겨찾기 이름").fill(filteredFavorite.name);
    await dialog.getByLabel("즐겨찾기 이름").press("Enter");
    await expect(
        page.getByRole("status").filter({ hasText: "즐겨찾기를 저장했습니다." })
    ).toBeVisible();
    expect(await readStorage(page, "auctionFavorites")).toEqual([
        filteredFavorite,
    ]);

    await page.goto("/auction", { waitUntil: "networkidle" });
    const beforeLoad = counts.auction;
    await page.getByRole("button", { name: /^주력 장비/ }).click();
    await expect.poll(() => counts.auction).toBe(beforeLoad + 1);
    await expect(searchInput(page)).toHaveValue("공통 아이템");
    await expect(
        conditionsOf(page).getByRole("button", { name: /조건 제거$/ })
    ).toHaveCount(3);
});

test("earlier favourites and presets move once without being changed", async ({
    page,
}) => {
    const old = {
        auctionOptionPresets: Array.from({ length: 20 }, (_, index) => ({
            name: `프리셋 ${index}`,
            itemName: "공통 아이템",
            category: "모든 카테고리",
            optionFilters: { enchantName: "여명" },
        })),
        favorites: Array.from({ length: 20 }, (_, index) => ({
            itemName: `예전 아이템 ${index}`,
            category: "모든 카테고리",
        })),
    };
    await seedStorage(page, old);
    await setupMarketRoutes(page);
    await page.goto("/auction", { waitUntil: "networkidle" });
    let dialog = await manageFavorites(page);
    const rows = dialog
        .getByRole("list", { name: "즐겨찾기 목록" })
        .getByRole("button");
    await expect(rows).toHaveCount(40);
    await rows.filter({ hasText: /^예전 아이템 19$/ }).click();
    await dialog.getByRole("button", { name: "즐겨찾기 이름 변경" }).click();
    await dialog.getByLabel("즐겨찾기 이름").fill(" 프리셋   0 ");
    await dialog.getByRole("button", { name: "이 이름으로 변경" }).click();
    await expect(dialog.getByRole("alert")).toHaveText(
        "같은 이름의 즐겨찾기가 이미 있습니다."
    );
    await dialog.getByRole("button", { name: "즐겨찾기 삭제" }).click();
    await expect(rows).toHaveCount(39);

    await page.reload({ waitUntil: "networkidle" });
    dialog = await manageFavorites(page);
    await expect(rows).toHaveCount(39);
    expect(await readStorage(page, "auctionOptionPresets")).toEqual(
        old.auctionOptionPresets
    );
    expect(await readStorage(page, "favorites")).toEqual(old.favorites);
});

test("a favourite with obsolete options is reviewed before searching", async ({
    page,
}) => {
    await seedStorage(page, {
        auctionFavorites: [
            {
                name: "구형 검색",
                itemName: "복구 검",
                category: "모든 카테고리",
                optionFilters: { enchantName: "여명", removedFilter: true },
            },
        ],
    });
    const counts = await openMarket(page);
    await page.getByRole("button", { name: /^구형 검색/ }).click();
    const dialog = page.getByRole("dialog", { name: "즐겨찾기 관리" });
    await expect(dialog.getByRole("alert")).toContainText("removedFilter");
    await expect(dialog.getByText("인챈트 (위치 무관): 여명")).toBeVisible();
    expect(counts.auction).toBe(0);
    await dialog
        .getByRole("button", { name: "지원되는 조건으로 검색" })
        .click();
    await expect.poll(() => counts.auction).toBe(1);
    await expect(searchInput(page)).toHaveValue("복구 검");
    const params = new URL(page.url()).searchParams;
    expect(params.get("option_enchant")).toBe("여명");
    expect(params.has("option_removedFilter")).toBe(false);
});

test("auction URL removes invalid option filters with visible feedback", async ({
    page,
}) => {
    const counts = await setupMarketRoutes(page);
    await page.goto("/auction?q=한글+검&option_reforge=볼트", {
        waitUntil: "networkidle",
    });

    await expect(searchInput(page)).toHaveValue("한글 검");
    await expect(
        page.getByRole("alert").filter({
            hasText: "세공 옵션 이름과 최소 레벨을 함께 입력해주세요.",
        })
    ).toBeVisible();
    expect(new URL(page.url()).searchParams.has("option_reforge")).toBe(false);
    expect(counts).toEqual({ auction: 1, history: 1 });
});

test("auction history follows committed searches without duplicate entries", async ({
    page,
}) => {
    const counts = await setupMarketRoutes(page);
    await page.goto("/auction?view=compact", { waitUntil: "networkidle" });

    await searchMarket(page, "첫 검색");
    expect(new URL(page.url()).searchParams.get("view")).toBe("compact");
    expect(new URL(page.url()).searchParams.get("q")).toBe("첫 검색");
    await searchMarket(page, "첫 검색");
    await searchMarket(page, "두 번째 검색");
    expect(counts).toEqual({ auction: 3, history: 3 });

    await page.goBack();
    await expect(searchInput(page)).toHaveValue("첫 검색");
    await expect.poll(() => counts.auction).toBe(4);
    await page.goBack();
    await expect(searchInput(page)).toHaveValue("");
    expect(new URL(page.url()).searchParams.get("view")).toBe("compact");
    expect(new URL(page.url()).searchParams.has("q")).toBe(false);

    await page.goForward();
    await expect(searchInput(page)).toHaveValue("첫 검색");
    await expect.poll(() => counts.auction).toBe(5);
    await page.goForward();
    await expect(searchInput(page)).toHaveValue("두 번째 검색");
    await expect.poll(() => counts.auction).toBe(6);
});

test("auction URL replaces obsolete values with visible feedback", async ({
    page,
}) => {
    const counts = await setupMarketRoutes(page);
    await page.goto("/auction?view=compact&q=한글+검&category=폐기된카테고리", {
        waitUntil: "networkidle",
    });

    const url = new URL(page.url());
    expect(url.searchParams.get("view")).toBe("compact");
    expect(url.searchParams.get("q")).toBe("한글 검");
    expect(url.searchParams.has("category")).toBe(false);
    await expect(
        page.getByRole("alert").filter({
            hasText:
                "유효하지 않은 검색 링크의 일부 조건을 기본값으로 복원했습니다.",
        })
    ).toBeVisible();
    await expect(
        page
            .getByRole("navigation", { name: "카테고리" })
            .locator('[aria-current="true"]')
    ).toHaveText("전체");
    expect(counts).toEqual({ auction: 1, history: 1 });
});

test("auction search uses native sharing without listing data", async ({
    page,
}) => {
    const prohibitedParams = [
        "cursor",
        "listingId",
        "price",
        "item_count",
        "item_option",
        "date_auction_expire",
    ];
    await page.addInitScript(() => {
        Object.defineProperty(navigator, "share", {
            configurable: true,
            value: (data: ShareData) => {
                Object.assign(window, { __auctionShare: data });
                return Promise.resolve();
            },
        });
    });
    await setupMarketRoutes(page);
    const query = new URLSearchParams({ view: "compact", q: "한글 검" });
    query.set("option_enchant", "여명");
    prohibitedParams.forEach(key => query.set(key, "stale"));
    await page.goto(`/auction?${query}`, {
        waitUntil: "networkidle",
    });
    for (const key of prohibitedParams) {
        await expect
            .poll(() => new URL(page.url()).searchParams.has(key))
            .toBe(false);
    }
    await page.getByRole("button", { name: "검색 공유" }).click();

    await expect(page.getByText("검색 링크를 공유했습니다.")).toBeVisible();
    const shared = await page.evaluate(
        () =>
            (
                window as typeof window & {
                    __auctionShare: ShareData;
                }
            ).__auctionShare
    );
    expect(shared.title).toBe("Erinn.me 경매장 검색");
    const sharedUrl = new URL(shared.url ?? "");
    expect(sharedUrl.searchParams.get("q")).toBe("한글 검");
    expect(sharedUrl.searchParams.get("option_enchant")).toBe("여명");
    expect(sharedUrl.searchParams.get("view")).toBe("compact");
    for (const key of prohibitedParams) {
        expect(sharedUrl.searchParams.has(key)).toBe(false);
    }
});

test("auction search copies the URL when native sharing is unavailable", async ({
    page,
}) => {
    await page.addInitScript(() => {
        Object.defineProperty(navigator, "share", {
            configurable: true,
            value: undefined,
        });
        Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: {
                writeText: (url: string) => {
                    Object.assign(window, { __auctionCopy: url });
                    return Promise.resolve();
                },
            },
        });
    });
    await setupMarketRoutes(page);
    await page.goto("/auction?q=복사+검색", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "검색 공유" }).click();

    await expect(page.getByText("검색 링크를 복사했습니다.")).toBeVisible();
    const copied = await page.evaluate(
        () =>
            (
                window as typeof window & {
                    __auctionCopy: string;
                }
            ).__auctionCopy
    );
    expect(new URL(copied).searchParams.get("q")).toBe("복사 검색");
});

test("auction search reports a copy failure", async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(navigator, "share", {
            configurable: true,
            value: undefined,
        });
        Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: {
                writeText: () => Promise.reject(new Error("denied")),
            },
        });
    });
    await setupMarketRoutes(page);
    await page.goto("/auction?q=실패+검색", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "검색 공유" }).click();

    await expect(
        page.getByRole("alert").filter({
            hasText: "검색 링크를 공유하거나 복사하지 못했습니다.",
        })
    ).toBeVisible();
});

test("the market line covers only the searched item", async ({ page }) => {
    const counts = await openMarket(page);
    await searchMarket(page);
    const search = page.getByRole("search");
    // Four of the eleven loaded listings carry the searched name.
    await expect(search).toContainText("불러온 매물 중 최저가 100 Gold");
    await expect(listingsOf(page).locator("tbody tr")).toHaveCount(4);
    await expect(page.getByText(/거래 중앙값 대비/)).toHaveCount(0);
    await expect(recentSalesButton(page)).toBeVisible();
    await expect(recentSalesDialog(page)).not.toBeVisible();
    await showAllListings(page);
    await expect(listingsOf(page).locator("tbody tr")).toHaveCount(10);
    await expect(search).toContainText("불러온 매물 중 최저가 100 Gold");
    expect(counts).toEqual({ auction: 1, history: 1 });
});

test("mixed listings ask for one item before showing a market", async ({
    page,
}) => {
    const counts = await openMarket(page);
    await searchMarket(page, "아이템");
    await expect(page.getByRole("search")).toContainText(
        "아이템 이름을 하나로 정하면 시세가 나옵니다."
    );
    await page
        .getByRole("combobox", { name: "아이템 선택" })
        .selectOption("기타 아이템");
    await expect(searchInput(page)).toHaveValue("기타 아이템");
    await expect(page.getByRole("search")).toContainText("최저가 500 Gold");
    await expect.poll(() => counts).toEqual({ auction: 2, history: 2 });
});

test("ranges narrow the loaded listings without fetching", async ({ page }) => {
    const counts = await openMarket(page);
    await searchMarket(page);
    await showAllListings(page);
    await comparisonCheckbox(page, 5).click();
    await page.getByRole("button", { name: "다음 쪽" }).click();
    await expect(page.getByText("[ 2 / 2 ]")).toBeVisible();

    const dialog = await openOptionWindow(page);
    const price = await addOption(dialog, 1, "개당 가격(Gold)");
    await price.getByLabel("최소").fill("300");
    await price.getByLabel("최대").fill("600");
    await price.getByLabel("최대").press("Enter");
    const rows = listingsOf(page).locator("tbody tr");
    await expect(rows).toHaveCount(4);
    await expect(page.getByText("[ 1 / 1 ]")).toBeVisible();
    await expect(page.getByRole("search")).toContainText("최저가 100 Gold");

    const sort = listingsOf(page).getByRole("button", { name: /^가격/ });
    await sort.click();
    await expect(rows.first()).toContainText("아이템 6");
    await expect(
        listingsOf(page).getByRole("columnheader", { name: /^가격/ })
    ).toHaveAttribute("aria-sort", "descending");

    await conditionsOf(page)
        .getByRole("button", {
            name: "개당 가격(Gold): 300 이상 600 이하 조건 제거",
        })
        .click();
    await expect(page.getByText("[ 1 / 2 ]")).toBeVisible();
    await expect(comparisonCheckbox(page, 5)).toBeChecked();
    expect(counts).toEqual({ auction: 1, history: 1 });

    const again = await openOptionWindow(page);
    await (
        await addOption(again, 1, "개당 가격(Gold)")
    )
        .getByLabel("최소")
        .fill("300");
    await again.getByRole("button", { name: "찾기" }).click();
    await searchMarket(page, "새 아이템");
    await expect(conditionsOf(page)).not.toBeVisible();
    await page.goBack({ waitUntil: "networkidle" });
    await expect(searchInput(page)).toHaveValue("공통 아이템");
    await expect(conditionsOf(page)).not.toBeVisible();
});

test("every listing cell lines up with its header", async ({ page }) => {
    await openMarket(page);
    await searchMarket(page);
    await expectNoSidewaysScroll(page);
    const listings = listingsOf(page);
    const boxes = await listings.locator("tr").evaluateAll(rows =>
        rows.map(row =>
            Array.from(row.children, cell => {
                const { left, right } = cell.getBoundingClientRect();
                return [Math.round(left), Math.round(right)];
            })
        )
    );
    if (page.viewportSize()!.width >= 768) {
        for (const row of boxes) expect(row).toEqual(boxes[0]);
        return;
    }
    // Stacked on phones: the name, price and time share a left edge in that order.
    const row = listings.locator("tbody tr").first();
    const name = (await row.getByRole("button").boundingBox())!;
    const price = (await row.getByText("개당 :").boundingBox())!;
    expect(price.x).toBeCloseTo(name.x, 0);
    expect(price.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
});

test("recent sales stay inline and open on demand", async ({ page }) => {
    const counts = await openMarket(page, { currentHasMore: false });
    await page.unroute("**/api/auction/keyword-search?**");
    await page.route("**/api/auction/keyword-search?**", route => {
        counts.auction += 1;
        return route.fulfill({
            json: {
                items: marketItems.map(item => ({ ...item, item_option: [] })),
                hasMore: false,
                nextCursor: null,
            },
        });
    });
    await searchMarket(page);
    const listings = listingsOf(page);
    const trigger = recentSalesButton(page);
    await expect(page.getByRole("search")).toContainText(
        /등록 최저가 100 Gold\s*· 거래 중앙값 대비 50% 낮음/
    );
    await expect(
        page.getByRole("img", { name: "최근 1시간 완료 거래 단가 추이" })
    ).toHaveCount(0);

    await trigger.click();
    const dialog = recentSalesDialog(page);
    await expectRecentSalesChart(dialog);
    await closeRecentSalesChart(page, dialog, trigger, listings);
    expect(counts).toEqual({ auction: 1, history: 1 });
});

test("loading more keeps the comparison and updates the market", async ({
    page,
}) => {
    await openMarket(page);
    await page.unroute("**/api/auction/keyword-search?**");
    let failing = true;
    await page.route("**/api/auction/keyword-search?**", route => {
        const cursor = new URL(route.request().url()).searchParams.get(
            "cursor"
        );
        if (!cursor)
            return route.fulfill({
                json: { items: marketItems, hasMore: true, nextCursor: "next" },
            });
        if (failing) return route.fulfill({ status: 502, json: {} });
        return route.fulfill({
            json: {
                items: [
                    {
                        ...marketItems[0],
                        item_display_name: "이어 받은 매물",
                        auction_price_per_unit: 50,
                    },
                ],
                hasMore: false,
                nextCursor: null,
            },
        });
    });
    await searchMarket(page);
    await comparisonCheckbox(page, 1).click();
    const listings = listingsOf(page);
    await listings.getByRole("button", { name: "더 불러오기" }).click();
    await expect(listings.getByRole("alert")).toHaveText(
        "매물을 더 불러오지 못했습니다."
    );
    await expect(listings.locator("tbody tr")).toHaveCount(4);
    failing = false;
    await listings.getByRole("button", { name: "다시 시도" }).click();
    await expect(listings.locator("tbody tr")).toHaveCount(5);
    await expect(listings.locator("tbody tr").first()).toContainText(
        "이어 받은 매물"
    );
    await expect(page.getByRole("search")).toContainText("등록 최저가 50 Gold");
    await expect(comparisonCheckbox(page, 1)).toBeChecked();
    await expect(listings).toBeFocused();
});

test("auction comparison limits and clears selected listings", async ({
    page,
}) => {
    await openMarket(page);
    await searchMarket(page);
    await showAllListings(page);
    const list = listingsOf(page).getByRole("table");
    const before = await list.evaluate(
        node => node.getBoundingClientRect().top + window.scrollY
    );
    await selectComparisonItems(page, [1, 2, 3, 4]);
    expect(
        await list.evaluate(
            node => node.getBoundingClientRect().top + window.scrollY
        )
    ).toBe(before);

    await expect(page.getByRole("button", { name: "비교 4/4" })).toBeVisible();
    await comparisonCheckbox(page, 5).click();
    await expect(
        page
            .getByRole("alert")
            .filter({ hasText: "최대 4개까지 비교할 수 있습니다." })
    ).toBeVisible();
    await expect(comparisonCheckbox(page, 5)).not.toBeChecked();
    await page.getByRole("button", { name: "비교 4/4" }).click();
    await page.getByRole("button", { name: /아이템 1 비교에서 빼기/ }).click();
    await expect(
        page.getByRole("dialog", { name: "매물 비교 3/4" })
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "비교 비우기" }).click();
    await expect(page.getByRole("button", { name: "비교 0/4" })).toBeDisabled();
});

test("auction comparison aligns options in an accessible dialog", async ({
    page,
}) => {
    const counts = await openMarket(page);
    await searchMarket(page);
    await selectComparisonItems(page, [1, 2]);
    const trigger = page.getByRole("button", { name: "비교 2/4" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "매물 비교 2/4" });

    const price = dialog.getByRole("row", { name: /^개당 가격/ });
    await expect(price).toContainText("100 Gold");
    // Both values fit on screen together, also at 390px.
    for (const cell of await price.getByRole("cell").all())
        await expect(cell).toBeInViewport({ ratio: 1 });
    await expect(dialog.getByRole("row", { name: /^공격/ })).toContainText(
        "수치 차이 있음"
    );
    await expect(
        dialog.getByRole("row", { name: /^밸런스/ }).getByText("없음")
    ).toHaveCount(1);
    await expect(
        dialog.getByRole("row", { name: /최대 대미지 증가/ })
    ).toContainText("최대 대미지 10 증가");
    // The site header must not cover the window.
    await expect(dialog.getByRole("heading")).toBeInViewport({ ratio: 1 });
    await dialog.getByRole("button", { name: "닫기" }).first().click();
    await expect(trigger).toBeFocused();
    expect(counts).toEqual({ auction: 1, history: 1 });
});

test("inexact item names show recent-sales guidance", async ({ page }) => {
    await openMarket(page);
    await page.unroute("**/api/auction/history?**");
    await page.route("**/api/auction/history?**", route =>
        route.fulfill({
            status: 422,
            json: { error: "Exact item name required" },
        })
    );

    await searchInput(page).fill("부분 이름");
    await Promise.all([
        page.waitForResponse(
            response =>
                new URL(response.url()).pathname ===
                    "/api/auction/keyword-search" && response.ok()
        ),
        page.waitForResponse(
            response =>
                new URL(response.url()).pathname === "/api/auction/history" &&
                response.status() === 422
        ),
        page.getByRole("button", { name: "찾기", exact: true }).click(),
    ]);
    await expect(page.getByRole("search")).toContainText(
        "아이템 이름을 하나로 정하면 시세가 나옵니다."
    );
    await expect(listingsOf(page).getByRole("alert")).not.toBeVisible();
});

test("auction comparison survives pagination and resets on search", async ({
    page,
}) => {
    const counts = await openMarket(page);
    await searchMarket(page);
    await showAllListings(page);
    await comparisonCheckbox(page, 1).click();
    await page.getByRole("button", { name: "다음 쪽" }).click();
    await comparisonCheckbox(page, 11).click();
    await expect(page.getByRole("button", { name: "비교 2/4" })).toBeEnabled();

    await searchMarket(page, "새 아이템");
    await expect(page.getByRole("button", { name: "비교 0/4" })).toBeVisible();
    await expect(comparisonCheckbox(page, 1)).not.toBeChecked();
    expect(counts).toEqual({ auction: 2, history: 2 });
});

test("recent sales and item detail preserve the search without requests", async ({
    page,
}) => {
    const counts = await openMarket(page);
    await searchMarket(page);
    const trigger = recentSalesButton(page);
    await trigger.click();
    const dialog = recentSalesDialog(page);
    await expect(dialog.locator("tbody tr td:nth-child(2)")).toHaveText([
        "가장 최근 거래",
        "두 번째 거래",
        "첫 번째 거래",
    ]);
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
    await listingsOf(page)
        .getByRole("button", { name: "아이템 2", exact: true })
        .click();
    const detail = itemDetail(page);
    await expect(
        detail.getByRole("heading", { name: "아이템 2" })
    ).toBeVisible();
    await expect(detail.getByText("공격 12~20")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(searchInput(page)).toHaveValue("공통 아이템");
    expect(counts).toEqual({ auction: 1, history: 1 });
});

test("long item options scroll inside the detail window", async ({ page }) => {
    await page.setViewportSize({
        width: Math.min(1024, page.viewportSize()!.width),
        height: 800,
    });
    await openMarket(page);
    await page.unroute("**/api/auction/keyword-search?**");
    await page.route("**/api/auction/keyword-search?**", route =>
        route.fulfill({
            json: {
                items: marketItems.map((item, index) =>
                    index === 0
                        ? {
                              ...item,
                              item_option: Array.from(
                                  { length: 60 },
                                  (_, optionIndex) => ({
                                      option_type: "세공 옵션",
                                      option_sub_type: `긴 옵션 ${optionIndex + 1}`,
                                      option_value: String(optionIndex + 1),
                                  })
                              ),
                          }
                        : item
                ),
                hasMore: false,
                nextCursor: null,
            },
        })
    );
    await searchMarket(page);
    await page.getByRole("button", { name: "아이템 1", exact: true }).click();

    const dialog = page.getByRole("dialog", { name: "아이템 상세 정보" });
    const scroll = dialog.getByTestId("auction-window-body");
    await expect(scroll.getByText("60", { exact: true })).toBeAttached();
    const buttons = dialog.getByRole("button", { name: "닫기" });
    await scroll.evaluate(node => {
        node.scrollTop = node.scrollHeight;
    });
    expect(await scroll.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
    for (const button of await buttons.all())
        await expect(button).toBeInViewport({ ratio: 1 });
    await buttons.last().click();
    await expect(dialog).not.toBeVisible();
});

test("pagination survives the recent-sales window and resets on search", async ({
    page,
}) => {
    const counts = await openMarket(page);
    await searchMarket(page);
    await showAllListings(page);
    await page.getByRole("button", { name: "다음 쪽" }).click();
    const last = listingsOf(page).getByRole("button", { name: "아이템 11" });
    await expect(last).toBeVisible();
    await recentSalesButton(page).click();
    await page.keyboard.press("Escape");
    await expect(last).toBeVisible();
    expect(counts).toEqual({ auction: 1, history: 1 });

    await searchMarket(page, "새 아이템");
    await expect(page.getByText("[ 1 / 2 ]")).toBeVisible();
    await expect(
        listingsOf(page).getByRole("button", { name: "아이템 1", exact: true })
    ).toBeVisible();
    expect(counts).toEqual({ auction: 2, history: 2 });
});

test("favorite click uses the selected favorite in its first request", async ({
    page,
}) => {
    const auctionRequests: URL[] = [];
    const historyRequests: URL[] = [];
    await page.addInitScript(() => {
        localStorage.setItem(
            "favorites",
            JSON.stringify([{ itemName: "테스트+검", category: "검" }])
        );
    });
    await page.route("**/api/auction?**", route => {
        auctionRequests.push(new URL(route.request().url()));
        return route.fulfill({
            json: { items: [], hasMore: false, nextCursor: null },
        });
    });
    await page.route("**/api/auction/history?**", route => {
        historyRequests.push(new URL(route.request().url()));
        return route.fulfill({
            json: { sales: [], hasMore: false, fetchedAt: marketFetchedAt },
        });
    });

    await page.goto("/auction", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /^테스트\+검/ }).click();
    await expect.poll(() => auctionRequests.length).toBe(1);
    await expect.poll(() => historyRequests.length).toBe(1);
    expect(auctionRequests[0].searchParams.get("item_name")).toBe("테스트+검");
    expect(auctionRequests[0].searchParams.get("auction_item_category")).toBe(
        "검"
    );
    expect(historyRequests[0].searchParams.get("item_name")).toBe("테스트+검");
});

test("corrupt favourite storage does not crash auction", async ({ page }) => {
    const errors: Error[] = [];
    page.on("pageerror", error => errors.push(error));
    await seedStorage(page, {
        favorites: "{broken",
        auctionOptionPresets: "{broken",
    });
    await page.goto("/auction", { waitUntil: "networkidle" });
    const dialog = await manageFavorites(page);
    await expect(dialog.getByText("등록한 즐겨찾기가 없습니다.")).toBeVisible();
    await expect(dialog.getByRole("alert")).toHaveText(
        "읽을 수 없는 즐겨찾기 1개를 제외했습니다."
    );
    expect(errors).toEqual([]);
});

test("empty and failed searches say what to do next", async ({ page }) => {
    await page.route("**/api/suggest?**", route =>
        route.fulfill({
            json: { suggestions: ["나이트브링어 워로드", "나이트브링어 로그"] },
        })
    );
    await page.route("**/api/auction/history?**", route =>
        route.fulfill({ status: 422, json: {} })
    );
    let status = 200;
    await page.route("**/api/auction/keyword-search?**", route =>
        route.fulfill({
            status,
            json: { items: [], hasMore: false, nextCursor: null },
        })
    );
    await page.goto("/auction", { waitUntil: "networkidle" });
    await expect(page.getByText(/매물이 없습니다/)).toHaveCount(0);
    await page.goto("/auction?q=나이트브", { waitUntil: "networkidle" });
    await listingsOf(page)
        .getByRole("button", { name: "나이트브링어 로그" })
        .click();
    await expect(searchInput(page)).toHaveValue("나이트브링어 로그");

    status = 502;
    await page.getByRole("button", { name: "찾기", exact: true }).click();
    await expect(
        listingsOf(page).getByRole("button", { name: "다시 시도" })
    ).toBeVisible();
    await expect(page.getByText(/매물이 없습니다/)).toHaveCount(0);
});

test("retrying a failed search keeps its ranges, also from a %20 link", async ({
    page,
}) => {
    await openMarket(page);
    await page.unroute("**/api/auction/keyword-search?**");
    let failing = false;
    const keywords: string[] = [];
    await page.route("**/api/auction/keyword-search?**", route => {
        const params = new URL(route.request().url()).searchParams;
        keywords.push(params.get("keyword")!);
        return failing
            ? route.fulfill({ status: 502, json: {} })
            : route.fulfill({
                  json: {
                      items: marketItems,
                      hasMore: false,
                      nextCursor: null,
                      evaluation: { scannedCount: 11, unevaluableCount: 0 },
                  },
              });
    });
    await searchMarket(page);
    failing = true;
    const dialog = await openOptionWindow(page);
    await addOption(dialog, 1, "에르그");
    const price = await addOption(dialog, 2, "개당 가격(Gold)");
    await price.getByLabel("최소").fill("300");
    await dialog.getByRole("button", { name: "찾기" }).click();
    const retry = listingsOf(page).getByRole("button", { name: "다시 시도" });
    await expect(retry).toBeVisible();
    failing = false;
    await retry.click();
    await expect(listingsOf(page).locator("tbody tr")).toHaveCount(2);
    await expect(conditionsOf(page)).toContainText("300 이상");

    failing = true;
    await page.goto(
        "/auction?q=%EA%B3%B5%ED%86%B5%20%EC%95%84%EC%9D%B4%ED%85%9C"
    );
    await expect(retry).toBeVisible();
    failing = false;
    const before = keywords.length;
    await retry.click();
    await expect(listingsOf(page).locator("tbody tr")).toHaveCount(4);
    expect(keywords.slice(before)).toEqual(["공통 아이템"]);
});

test("the comparison limit is explained inside the detail window", async ({
    page,
}) => {
    await page.setViewportSize({
        width: Math.min(1024, page.viewportSize()!.width),
        height: 800,
    });
    await openMarket(page);
    await searchMarket(page);
    await showAllListings(page);
    await selectComparisonItems(page, [1, 2, 3, 4]);
    await listingsOf(page)
        .getByRole("button", { name: "아이템 5", exact: true })
        .click();
    const dialog = itemDetail(page);
    await dialog.getByRole("button", { name: "비교에 담기" }).click();
    await expect(dialog.getByRole("alert")).toHaveText(
        "최대 4개까지 비교할 수 있습니다."
    );
});

test("a category lists at once and drops the typed name", async ({ page }) => {
    const requests: URL[] = [];
    await setupMarketRoutes(page);
    page.on("request", request => {
        const url = new URL(request.url());
        if (url.pathname === "/api/auction") requests.push(url);
    });
    await page.goto("/auction", { waitUntil: "networkidle" });
    await searchInput(page).fill("지워질 이름");
    await selectCategory(page, "근거리 장비", "검");
    await expect.poll(() => requests.length).toBe(1);
    expect(requests[0].searchParams.get("auction_item_category")).toBe("검");
    expect(requests[0].searchParams.has("item_name")).toBe(false);
    await expect(searchInput(page)).toHaveValue("");
    await page.getByRole("button", { name: "검색 초기화" }).click();
    await expect(
        page.getByText("아이템 이름이나 카테고리로 찾아보세요.")
    ).toBeVisible();
    expect(new URL(page.url()).search).toBe("");
});

test("superseded suggestions cannot overwrite the latest results", async ({
    page,
}) => {
    let releaseOld: (() => void) | undefined;
    const oldRequestReleased = new Promise<void>(resolve => {
        releaseOld = resolve;
    });
    await page.route("**/api/suggest?**", async route => {
        const query = new URL(route.request().url()).searchParams.get("q");
        if (query === "오래된") {
            await oldRequestReleased;
            await route.fulfill({ json: { suggestions: ["오래된 결과"] } });
            return;
        }
        await route.fulfill({ json: { suggestions: ["최신 결과"] } });
    });

    await page.goto("/auction", { waitUntil: "networkidle" });
    const input = searchInput(page);
    const oldRequest = page.waitForRequest(request => {
        const url = new URL(request.url());
        return (
            url.pathname === "/api/suggest" &&
            url.searchParams.get("q") === "오래된"
        );
    });
    await input.fill("오래된");
    await oldRequest;
    await input.fill("최신");
    await expect(page.getByText("최신 결과")).toBeVisible();
    releaseOld?.();
    await page.waitForTimeout(100);
    await expect(page.getByText("오래된 결과")).toHaveCount(0);
});

test("contact failure preserves the form and shows an error", async ({
    page,
}) => {
    await page.route("**/api/contact", route =>
        route.fulfill({ status: 429, json: { error: "Too many requests" } })
    );
    await page.goto("/contact", { waitUntil: "networkidle" });
    await page.getByLabel("닉네임").fill("테스터");
    await page.getByLabel("이메일").fill("user@example.com");
    await page.getByLabel("제목").fill("문의 제목");
    await page.getByLabel("메시지").fill("열 글자가 넘는 문의 메시지입니다.");
    await Promise.all([
        page.waitForResponse(
            response => new URL(response.url()).pathname === "/api/contact"
        ),
        page.getByRole("button", { name: "전송" }).click(),
    ]);
    await expect(page.getByText("Too many requests")).toBeVisible();
    await expect(page.getByLabel("닉네임")).toHaveValue("테스터");
});

test("contact success clears the form", async ({ page }) => {
    await page.route("**/api/contact", route =>
        route.fulfill({ status: 200, json: { message: "ok" } })
    );
    await page.goto("/contact", { waitUntil: "networkidle" });
    await page.getByLabel("닉네임").fill("테스터");
    await page.getByLabel("이메일").fill("user@example.com");
    await page.getByLabel("제목").fill("문의 제목");
    await page.getByLabel("메시지").fill("열 글자가 넘는 문의 메시지입니다.");
    await Promise.all([
        page.waitForResponse(
            response => new URL(response.url()).pathname === "/api/contact"
        ),
        page.getByRole("button", { name: "전송" }).click(),
    ]);
    await expect(
        page.getByText("문의가 성공적으로 전송되었습니다.")
    ).toBeVisible();
    await expect(page.getByLabel("닉네임")).toHaveValue("");
});

test("auction keeps a short item name and both prices readable without horizontal scrolling", async ({
    page,
}) => {
    await setupMarketRoutes(page);
    const name = "6단계 붉은 개조석";
    await page.route("**/api/auction/keyword-search?**", route =>
        route.fulfill({
            json: {
                items: [
                    {
                        ...marketItems[1],
                        item_name: name,
                        item_display_name: name,
                    },
                ],
                hasMore: false,
                nextCursor: null,
            },
        })
    );
    await page.goto(`/auction?q=${name}`);
    const listings = listingsOf(page);
    const item = listings.getByRole("button", { name, exact: true });
    await expect(item).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const lines = await item.evaluate(button => {
        const range = document.createRange();
        range.selectNodeContents(button);
        return range.getClientRects().length;
    });
    expect(lines).toBe(1);
    const unit = listings.getByText("200 Gold", { exact: true });
    const total = listings.getByText("400 Gold", { exact: true });
    await expect(unit).toBeVisible();
    await expect(total).toBeVisible();
    if (page.viewportSize()!.width < 768) {
        const unitBox = (await unit.boundingBox())!;
        const totalBox = (await total.boundingBox())!;
        expect(totalBox.y).toBeLessThan(unitBox.y + unitBox.height);
        expect(totalBox.x).toBeGreaterThanOrEqual(unitBox.x + unitBox.width);
    }
    expect(
        await page.evaluate(() => document.body.scrollWidth)
    ).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test("horn keeps long messages within the viewport and stacks them below the sender on phones", async ({
    page,
}) => {
    const message = "글렌".repeat(50);
    await page.route("**/api/horn?**", route =>
        route.fulfill({
            json: {
                horn_bugle_world_history: [
                    {
                        character_name: "새벽별",
                        message,
                        date_send: "2026-08-23T00:00:00Z",
                    },
                ],
            },
        })
    );
    await page.goto("/horn");
    const sender = page.getByRole("button", { name: "새벽별" });
    const body = page.getByText(message, { exact: true });
    await expect(body).toBeVisible();
    await expect(sender).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const author = (await sender.boundingBox())!;
    const text = (await body.boundingBox())!;
    const width = page.viewportSize()!.width;
    expect(text.x + text.width).toBeLessThanOrEqual(width);
    if (width < 640) {
        expect(text.y).toBeGreaterThanOrEqual(author.y + author.height);
        expect(text.width).toBeGreaterThan(width * 0.75);
    } else {
        expect(text.x).toBeGreaterThanOrEqual(author.x + author.width);
    }
});

test("horn preferences restore before automatic refresh and polling", async ({
    page,
}) => {
    const hornRequests: URL[] = [];
    await page.clock.install();
    await page.addInitScript(() => {
        if (!localStorage.getItem("hornPreferences")) {
            localStorage.setItem(
                "hornPreferences",
                JSON.stringify({
                    selectedServer: "울프",
                    alertKeywords: ["거래"],
                    soundEnabled: false,
                })
            );
        }
    });
    await page.route("**/api/horn?**", route => {
        hornRequests.push(new URL(route.request().url()));
        return route.fulfill({
            json: {
                horn_bugle_world_history: [
                    {
                        character_name: "테스터",
                        message: "거래 메시지",
                        date_send: "2026-08-23T00:00:00Z",
                    },
                ],
            },
        });
    });

    await page.goto("/horn");
    await expect.poll(() => hornRequests.length).toBeGreaterThan(0);
    expect(
        hornRequests.every(
            request => request.searchParams.get("server_name") === "울프"
        )
    ).toBe(true);
    await expect(
        page.getByRole("article").filter({ hasText: "거래 메시지" })
    ).toBeVisible();
    const requestCount = hornRequests.length;
    const lute = page.getByRole("button", { name: "류트", exact: true });
    await lute.click();
    await expect.poll(() => hornRequests.length).toBeGreaterThan(requestCount);
    expect(hornRequests.at(-1)?.searchParams.get("server_name")).toBe("류트");
    const changedServerRequestCount = hornRequests.length;
    await page.clock.fastForward(60_000);
    await expect
        .poll(() => hornRequests.length)
        .toBeGreaterThan(changedServerRequestCount);
    expect(hornRequests.at(-1)?.searchParams.get("server_name")).toBe("류트");
    await expect(lute).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(lute).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: /알림 설정/ }).click();
    await expect(
        page.getByRole("dialog").getByText("거래", { exact: true })
    ).toBeVisible();
    await expect(
        page.getByRole("checkbox", { name: "소리 알림 사용" })
    ).not.toBeChecked();
});

test("horn browser notifications require consent and avoid duplicate alerts", async ({
    page,
}) => {
    const routeState = { includeNew: false };
    await installHornNotificationFake(page);
    await page.route("**/api/horn?**", route =>
        route.fulfill({
            json: {
                horn_bugle_world_history: routeState.includeNew
                    ? [
                          {
                              character_name: "신규",
                              message: "거래 메시지",
                              date_send: "2026-08-23T00:01:00Z",
                          },
                      ]
                    : [],
            },
        })
    );
    await page.goto("/horn");
    await page.getByRole("button", { name: /알림 설정/ }).click();
    await expect(
        page.getByText(/Erinn.me가 열려 있을 때만 최선을 다해 전달/)
    ).toBeVisible();
    await page.getByRole("button", { name: "브라우저 알림 켜기" }).click();
    await expect(
        page.getByText("브라우저 알림이 켜져 있습니다.")
    ).toBeVisible();
    await page.getByRole("button", { name: "닫기" }).click();

    routeState.includeNew = true;
    await page.getByRole("button", { name: "새로고침", exact: true }).click();
    await expect
        .poll(async () => (await capturedHornNotifications(page)).length)
        .toBe(1);
    expect(await capturedHornNotifications(page)).toEqual([
        { title: "울프 · 신규", options: { body: "거래 메시지" } },
    ]);
    await page.getByRole("button", { name: "새로고침", exact: true }).click();
    await expect
        .poll(async () => (await capturedHornNotifications(page)).length)
        .toBe(1);
});

test("npc shop validates and renders upstream images without page errors", async ({
    page,
}) => {
    const errors: Error[] = [];
    page.on("pageerror", error => errors.push(error));
    await page.route("**/_next/image?**", route =>
        route.fulfill({
            status: 200,
            contentType: "image/png",
            body: Buffer.from(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
                "base64"
            ),
        })
    );
    await page.route("**/api/npc-shop?**", route =>
        route.fulfill({
            json: {
                shop_tab_count: 1,
                shop: [
                    {
                        tab_name: "일반",
                        item: [
                            {
                                item_display_name: "테스트 아이템",
                                image_url:
                                    "https://open.api.nexon.com/static/mabinogi/img/2a6edef8ae26db199589dcc94e518766?q=4b455a545a465d4387464e515e544f555d8a50425e415c494e55844350525953494e4e8f4c434c424d4e4a558848494960524b5449",
                                price: [
                                    { price_type: "골드", price_value: 100 },
                                ],
                            },
                        ],
                    },
                ],
                date_inquire: "2026-09-02T00:00:00Z",
                date_shop_next_update: "2026-09-02T00:36:00Z",
            },
        })
    );
    await page.goto("/npc-shop");
    await page.locator("#npc_name").selectOption("델");
    await page.locator("#server_name").selectOption("류트");
    await page.locator("#channel").fill("1");
    await page.getByRole("button", { name: "상점 조회", exact: true }).click();
    await expect(page.getByText("테스트 아이템")).toBeVisible();
    const image = page.getByAltText("테스트 아이템");
    await expect(image).toHaveAttribute("width", "64");
    await expect(image).toHaveAttribute("height", "64");
    await expect(image).toHaveAttribute(
        "src",
        /_next\/image\?url=https%3A%2F%2Fopen\.api\.nexon\.com%2Fstatic%2Fmabinogi%2Fimg%2F/
    );
    expect(errors).toEqual([]);
});
