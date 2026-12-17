import { expect, test } from "@playwright/test";

test("equipment and scrolls use local references and annotate only variable rolls", async ({
    page,
}) => {
    const referenceRequests: string[] = [];
    await page.route(
        /https:\/\/(?:[^/]+\.)?pril\.cc\/|https:\/\/prilus\.gitlab\.io\//,
        route => {
            referenceRequests.push(route.request().url());
            return route.abort();
        }
    );
    const items = [
        {
            item_display_name: "굴레 대형 낫",
            item_option: [
                {
                    option_type: "인챈트",
                    option_value: "굴레",
                    option_sub_type: "접미",
                    option_desc:
                        "피어싱 레벨 2 증가,마법 공격력 50 증가,지력 30 증가,수리비 200% 증가",
                },
            ],
        },
        {
            item_display_name: "어스름한 인챈트 스크롤",
            item_option: [
                {
                    option_type: "인챈트 종류",
                    option_value: "어스름한",
                    option_sub_type: "접두",
                },
            ],
        },
    ].map((item, index) => ({
        ...item,
        item_name: item.item_display_name,
        item_count: 1,
        auction_price_per_unit: 100 + index,
        date_auction_expire: "2026-09-30T00:00:00Z",
    }));
    await page.route("**/api/auction/**", route =>
        route.fulfill({
            json: new URL(route.request().url()).pathname.endsWith("/history")
                ? {
                      sales: [],
                      hasMore: false,
                      fetchedAt: "2026-09-05T00:00:00Z",
                  }
                : { items, hasMore: false, nextCursor: null },
        })
    );
    await page.route("**/api/suggest?**", route =>
        route.fulfill({ json: { suggestions: [] } })
    );
    await page.goto("/auction", { waitUntil: "networkidle" });
    await page.getByPlaceholder("아이템 이름을 입력하세요.").fill("인챈트");
    await page.getByRole("button", { name: "찾기", exact: true }).click();
    const listings = page.getByRole("table");
    await listings.getByRole("button", { name: "굴레 대형 낫" }).click();
    // Docked beside the list from 1280px, a window below.
    const dialog = page.getByLabel("아이템 상세 정보");
    await expect(
        dialog.getByRole("group", { name: "인챈트" }).getByRole("listitem")
    ).toHaveText([
        /^\[접미\] 굴레/,
        "피어싱 레벨 2 증가 (2~3)",
        "마법 공격력 50 증가 (40~55)",
        "지력 30 증가",
        "수리비 200% 증가",
    ]);
    await page.keyboard.press("Escape");
    await listings
        .getByRole("button", { name: "어스름한 인챈트 스크롤" })
        .click();
    await expect(dialog.getByText("어스름한 (접두:랭크 6)")).toBeVisible();
    await expect(
        dialog.getByText("아이스볼트 랭크 3단 이상일 때 마법 공격력 50~65 증가")
    ).toBeVisible();
    await expect(
        dialog.getByText("수리비 200% 증가", { exact: true })
    ).toBeVisible();
    expect(referenceRequests).toEqual([]);
});
