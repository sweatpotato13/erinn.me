import { expect, type Locator, type Page, test } from "@playwright/test";

/** Answers every API with the given listings and records the auction searches. */
async function recordSearches(
    page: Page,
    { path = "/auction", items = [] as object[], status = 200 } = {}
) {
    const requests: URL[] = [];
    await page.route("**/api/**", async route => {
        const url = new URL(route.request().url());
        if (
            ["/api/auction", "/api/auction/keyword-search"].includes(
                url.pathname
            )
        )
            requests.push(url);
        await route.fulfill({
            status,
            json: {
                items,
                sales: [],
                fetchedAt: "2026-09-15T00:00:00Z",
                hasMore: false,
                nextCursor: null,
                evaluation: { scannedCount: 0, unevaluableCount: 0 },
                suggestions: [],
            },
        });
    });
    await page.goto(path, { waitUntil: "networkidle" });
    return requests;
}

function itemNameInput(page: Page) {
    return page.getByPlaceholder("아이템 이름을 입력하세요.");
}

async function openOptions(page: Page) {
    await page.getByRole("button", { name: /^세부 옵션 검색/ }).click();
    return page.getByRole("dialog", { name: "세부 옵션 검색" });
}

async function addOption(dialog: Locator, row: number, kind: string) {
    await dialog.getByLabel(`옵션 ${row} 종류`).selectOption({ label: kind });
    return dialog.getByRole("group", { name: `옵션 ${row}`, exact: true });
}

async function expectNoSidewaysScroll(page: Page) {
    expect(
        await page.evaluate(
            () =>
                document.documentElement.scrollWidth <=
                document.documentElement.clientWidth
        )
    ).toBe(true);
}

test("equipment options keep drafts, serialize, and restore on reload", async ({
    page,
}) => {
    const requests = await recordSearches(page);
    await itemNameInput(page).fill("검");
    const dialog = await openOptions(page);
    const prefix = (await addOption(dialog, 1, "접두 인챈트")).getByRole(
        "combobox",
        { name: "접두 인챈트 이름" }
    );
    await prefix.fill("여명");
    await prefix.press("ArrowDown");
    await prefix.press("Enter");
    expect(requests).toHaveLength(0);
    const suffix = await addOption(dialog, 2, "접미 인챈트");
    await suffix.getByLabel("접미 인챈트 이름").fill("수동 인챈트");
    for (const n of [1, 2, 3]) {
        const reforge = await addOption(dialog, n + 2, "세공");
        await reforge.getByLabel("세공 이름").fill(`수동 세공 ${n}`);
        await reforge.getByLabel("최소 레벨").fill(String(n));
    }
    await expect(dialog.getByRole("group")).toHaveCount(5);
    // Emptying a row closes the gap that it leaves between reforges.
    await dialog.getByLabel("옵션 4 종류").selectOption("");
    expect(requests).toHaveLength(0);
    await expectNoSidewaysScroll(page);
    await dialog.getByRole("button", { name: "찾기" }).click();
    await expect.poll(() => requests.length).toBe(1);
    const query = new URL(page.url()).searchParams;
    expect(Object.fromEntries(query)).toMatchObject({
        q: "검",
        option_enchant_suffix: "수동 인챈트",
        option_reforge_1: "수동 세공 1",
        option_reforge_2: "수동 세공 3",
        option_reforge_2_min_level: "3",
    });
    expect(query.has("option_reforge_3")).toBe(false);

    await page.reload({ waitUntil: "networkidle" });
    await expect.poll(() => requests.length).toBe(2);
    expect(new URL(page.url()).searchParams.toString()).toBe(query.toString());
    const active = page.getByRole("region", { name: "적용한 세부 옵션" });
    await expect(
        active.getByRole("button", { name: /조건 제거$/ })
    ).toHaveCount(4);
    await expectNoSidewaysScroll(page);
    await page
        .getByRole("button", { name: "세부 옵션 해제하고 다시 검색" })
        .click();
    await expect(active).not.toBeVisible();
    expect(new URL(page.url()).searchParams.get("q")).toBe("검");
});

test("echostone options target the chosen colour or the whole category", async ({
    page,
}) => {
    const requests = await recordSearches(page);
    await itemNameInput(page).fill("검");
    let dialog = await openOptions(page);
    const awakening = await addOption(dialog, 1, "에코스톤 각성");
    await awakening.getByLabel("에코스톤 각성 이름").fill("기준 밖 각성");
    await awakening.getByLabel("최소 레벨").fill("20");
    const innate = await addOption(dialog, 2, "에코스톤 고유 능력");
    await innate.getByLabel("고유 능력").selectOption("strength");
    await innate.getByLabel("최소 수치").fill("0");
    const color = await addOption(dialog, 3, "에코스톤 종류");
    await color
        .getByRole("combobox", { name: "에코스톤 종류" })
        .selectOption("3");
    // The innate stat follows the colour; the typed awakening stays.
    await expect(innate.getByLabel("고유 능력")).toHaveValue("dexterity");
    await expect(awakening.getByLabel("에코스톤 각성 이름")).toHaveValue(
        "기준 밖 각성"
    );
    await dialog.getByRole("button", { name: "찾기" }).click();
    await expect.poll(() => requests.length).toBe(1);
    await expect(itemNameInput(page)).toHaveValue("옐로 에코스톤");
    expect(requests[0].searchParams.get("option_echo_awakening")).toBe(
        "기준 밖 각성"
    );
    expect(
        requests[0].searchParams.get("option_echo_awakening_min_level")
    ).toBe("20");
    const query = new URL(page.url()).searchParams;
    expect(query.get("option_echo_min_value")).toBe("0");
    expect(query.has("category")).toBe(false);

    dialog = await openOptions(page);
    await dialog.getByRole("button", { name: "모두 지우기" }).click();
    const grade = await addOption(dialog, 1, "에코스톤 등급");
    await grade.getByLabel("최소 등급").fill("30");
    await dialog.getByRole("button", { name: "찾기" }).click();
    await expect.poll(() => requests.length).toBe(2);
    await expect(itemNameInput(page)).toHaveValue("");
    expect(requests[1].pathname).toBe("/api/auction");
    expect(requests[1].searchParams.get("auction_item_category")).toBe(
        "에코스톤"
    );
    expect(requests[1].searchParams.get("option_echo_min_grade")).toBe("30");
    expect(requests[1].searchParams.has("option_echo_awakening")).toBe(false);
    expect(
        requests[1].searchParams.has("option_echo_awakening_min_level")
    ).toBe(false);
});

const listing = (name: string) => ({
    item_name: name,
    item_display_name: name,
    item_count: 1,
    auction_price_per_unit: 1000,
    date_auction_expire: "2099-01-01T00:00:00Z",
    item_option: [],
});

test("a grade-only echostone search narrows to one colour and keeps the grade", async ({
    page,
}) => {
    const requests = await recordSearches(page, {
        path: "/auction?category=에코스톤&option_echo_min_grade=30",
        items: [listing("레드 에코스톤"), listing("블루 에코스톤")],
    });
    await expect.poll(() => requests.length).toBe(1);
    await page
        .getByRole("combobox", { name: "아이템 선택" })
        .selectOption("레드 에코스톤");
    await expect.poll(() => requests.length).toBe(2);
    expect(requests[1].pathname).toBe("/api/auction/keyword-search");
    expect(Object.fromEntries(requests[1].searchParams)).toMatchObject({
        keyword: "레드 에코스톤",
        option_echo_color: "1",
        option_echo_min_grade: "30",
    });
});

test("전체 searches the typed name, or clears a category search without one", async ({
    page,
}) => {
    const requests = await recordSearches(page);
    const tree = page.getByRole("navigation", { name: "카테고리" });
    // Phones keep the tree behind a button that takes the focus back.
    const disclosure = tree.getByRole("button", {
        name: /^카테고리:/,
        includeHidden: true,
    });
    const choose = async (...names: string[]) => {
        const folded = await disclosure.isVisible();
        if (folded) await disclosure.click();
        for (const name of names)
            await tree.getByRole("button", { name, exact: true }).click();
        if (folded) await expect(disclosure).toBeFocused();
    };
    await choose("소모품", "포션");
    await expect.poll(() => requests.length).toBe(1);
    await choose("전체");
    await expect.poll(() => new URL(page.url()).search).toBe("");
    await expect(disclosure).toHaveText(/모든 카테고리/);

    await choose("소모품", "포션");
    await expect.poll(() => requests.length).toBe(2);
    await itemNameInput(page).fill("축복의 포션");
    await choose("전체");
    await expect.poll(() => requests.length).toBe(3);
    expect(Object.fromEntries(requests[2].searchParams)).toEqual({
        keyword: "축복의 포션",
    });
    expect(new URL(page.url()).searchParams.has("category")).toBe(false);
});

test("an overlong name keeps the options window and its ranges open", async ({
    page,
}) => {
    const requests = await recordSearches(page);
    await itemNameInput(page).fill("가".repeat(101));
    const dialog = await openOptions(page);
    const range = await addOption(dialog, 1, "방어");
    await range.getByLabel("최대").fill("24");
    await dialog.getByRole("button", { name: "찾기" }).click();
    await expect(dialog.getByRole("alert")).toHaveText(
        "아이템 이름은 100자 이하로 입력해주세요."
    );
    await expect(range.getByLabel("최대")).toHaveValue("24");
    expect(requests).toHaveLength(0);
});

test("removing a range after a failed search sends no request", async ({
    page,
}) => {
    const requests = await recordSearches(page, { status: 500 });
    await itemNameInput(page).fill("검");
    const dialog = await openOptions(page);
    await (await addOption(dialog, 1, "방어")).getByLabel("최대").fill("24");
    await dialog.getByRole("button", { name: "찾기" }).click();
    await expect(page.getByText("매물을 불러오지 못했습니다.")).toBeVisible();
    expect(requests).toHaveLength(1);
    await page.getByRole("button", { name: /방어.*조건 제거$/ }).click();
    await expect(
        page.getByRole("region", { name: "적용한 세부 옵션" })
    ).not.toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(requests).toHaveLength(1);
});

test("options for different targets are refused without losing drafts", async ({
    page,
}) => {
    const requests = await recordSearches(page);
    const dialog = await openOptions(page);
    const relic = await addOption(dialog, 1, "무리아스의 유물");
    await relic.getByLabel("유물 효과").selectOption({ index: 1 });
    await relic.getByLabel("최소 레벨").fill("1");
    const grade = await addOption(dialog, 2, "에코스톤 등급");
    await grade.getByLabel("최소 등급").fill("17");
    await dialog.getByRole("button", { name: "찾기" }).click();
    await expect(dialog.getByRole("alert")).toContainText(
        "함께 적용할 수 없습니다"
    );
    expect(requests).toHaveLength(0);
    expect(new URL(page.url()).search).toBe("");
    await expect(grade.getByLabel("최소 등급")).toHaveValue("17");

    await dialog.getByLabel("옵션 2 종류").selectOption("");
    await dialog.getByRole("button", { name: "찾기" }).click();
    await expect.poll(() => requests.length).toBe(1);
    await expect(itemNameInput(page)).toHaveValue("무리아스의 유물");
    expect(requests[0].searchParams.get("keyword")).toBe("무리아스의 유물");
});

test("totem options target the totem category and keep every stat", async ({
    page,
}) => {
    const requests = await recordSearches(page);
    await itemNameInput(page).fill("검");
    const dialog = await openOptions(page);
    for (const [row, stat, value] of [
        [1, "maxdamage", "0"],
        [2, "strength", "5"],
    ] as const) {
        const totem = await addOption(dialog, row, "토템");
        await totem.getByLabel("토템 능력치").selectOption(stat);
        await totem.getByLabel(/^최소 수치/).fill(value);
    }
    await dialog.getByRole("button", { name: "찾기" }).click();
    await expect.poll(() => requests.length).toBe(1);
    await expect(itemNameInput(page)).toHaveValue("");
    expect(requests[0].pathname).toBe("/api/auction");
    expect(Object.fromEntries(requests[0].searchParams)).toMatchObject({
        auction_item_category: "토템",
        option_totem_maxdamage: "0",
        option_totem_strength: "5",
    });
    expect(requests[0].searchParams.has("item_name")).toBe(false);
    await page.reload({ waitUntil: "networkidle" });
    await expect.poll(() => requests.length).toBe(2);
    expect(new URL(page.url()).searchParams.get("category")).toBe("토템");

    // Typing another item replaces the target instead of being discarded.
    await itemNameInput(page).fill("축복의 포션");
    await itemNameInput(page).press("Enter");
    await expect.poll(() => requests.length).toBe(3);
    await expect(itemNameInput(page)).toHaveValue("축복의 포션");
    expect(requests[2].pathname).toBe("/api/auction/keyword-search");
    expect(Object.fromEntries(requests[2].searchParams)).toEqual({
        keyword: "축복의 포션",
    });
});
