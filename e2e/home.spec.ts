import { expect, test } from "@playwright/test";

import auctionCatalog from "../src/data/auction-item-catalog.json";
import { expectClearOfNavigation } from "./site-navigation";

const publicPages = [
    {
        path: "/simulators/ogham",
        title: "마비노기 오검 효과 재설정 시뮬레이터 | Erinn.me",
        description:
            "오검의 현재 효과와 레벨을 설정하고 원하는 효과를 잠근 채 재설정해 보세요. 골드, 오검 파편과 재료의 누적 소모량을 확인할 수 있습니다.",
        canonical: "https://erinn.me/simulators/ogham",
        heading: "마비노기 오검 효과 재설정 시뮬레이터",
        summary:
            "간직할 효과는 잠그고, 나머지 효과를 다시 뽑아 보세요. 현재 효과 직접 설정은 무료입니다.",
    },
    {
        path: "/tools/crafting",
        title: "마비노기 제작 원가 계산기 | Erinn.me",
        description:
            "만들 물품에 필요한 전체 재료와 제작 원가를 계산하고, 완제품 구매 가격과 비교하세요.",
        canonical: "https://erinn.me/tools/crafting",
        heading: "마비노기 제작 원가 계산기",
        summary:
            "만들 물품을 고르면, 필요한 재료와 구매·제작 비용을 비교할 수 있어요.",
    },
    {
        path: "/tools/cash-packages",
        title: "마비노기 캐시 패키지 비교 | Erinn.me",
        description:
            "2026 한가위 캐시 패키지 3종의 경매장 예상 수령액과 손익을 비교하세요.",
        canonical: "https://erinn.me/tools/cash-packages",
        heading: "캐시 패키지 비교",
    },
    {
        path: "/",
        title: "Erinn.me - 마비노기 도우미",
        description:
            "시세 확인부터 세공 시뮬레이션, 파티 정산까지. 에린 생활에 필요한 도구를 모았습니다.",
        canonical: "https://erinn.me",
        heading: "에린 생활 정보, 한곳에서",
        summary:
            "시세 확인부터 세공 시뮬레이션, 파티 정산까지. 에린 생활에 필요한 도구를 모았습니다.",
    },
    {
        path: "/auction",
        title: "마비노기 경매장 시세·옵션 검색 | Erinn.me",
        description:
            "마비노기 경매장 아이템의 현재 매물과 최근 거래가를 검색하고, 카테고리·세부 옵션·비교 기능으로 시세를 확인하세요.",
        canonical: "https://erinn.me/auction",
        heading: "마비노기 경매장 시세 조회",
        summary:
            "아이템명·카테고리·세부 옵션으로 현재 매물을 검색하고 최근 거래가와 비교하세요.",
    },
    {
        path: "/calculator",
        title: "마비노기 파티 분배 계산기 | Erinn.me",
        description:
            "경매 수수료 할인 쿠폰 가격과 공통 비용을 비교해 파티 분배액을 계산하고 결과를 공유하세요.",
        canonical: "https://erinn.me/calculator",
        heading: "파티 분배 계산기",
        summary:
            "경매 수수료, 쿠폰 구매가와 공통 비용을 뺀 뒤 파티 분배액을 비교합니다.",
    },
    {
        path: "/horn",
        title: "마비노기 뿔피리 조회·키워드 알림 | Erinn.me",
        description:
            "마비노기 서버별 거대한 외침의 뿔피리 내역을 닉네임과 내용으로 검색하고, 저장한 키워드의 새 메시지 알림을 설정하세요.",
        canonical: "https://erinn.me/horn",
        heading: "마비노기 뿔피리 조회",
        summary:
            "서버별 뿔피리 내역을 닉네임과 내용으로 검색하고, 원하면 저장한 키워드의 새 메시지 알림을 설정하세요.",
    },
    {
        path: "/npc-shop",
        title: "마비노기 NPC 상점 재고 조회 | Erinn.me",
        description:
            "마비노기 서버·채널·NPC를 선택해 NPC 상점의 판매 아이템과 가격 정보를 조회하세요.",
        canonical: "https://erinn.me/npc-shop",
        heading: "NPC 상점 조회",
        summary:
            "서버·채널·NPC를 선택해 상점 탭별 판매 아이템과 가격 정보를 확인하세요.",
    },
];

test.describe("Homepage Tests", () => {
    test("Homepage loads correctly", async ({ page }) => {
        await page.goto("/");
        await expect(page).toHaveTitle(/Erinn/);
        await expect(page.locator("main")).toBeVisible();
    });

    test("Public pages expose distinct search metadata and context", async ({
        page,
    }) => {
        for (const route of publicPages) {
            await test.step(route.path, async () => {
                const response = await page.goto(route.path);

                expect(response?.status()).toBe(200);
                await expect(page).toHaveTitle(route.title);
                await expect(
                    page.locator('meta[name="description"]')
                ).toHaveAttribute("content", route.description);
                await expect(
                    page.locator('link[rel="canonical"]')
                ).toHaveAttribute("href", route.canonical);

                const heading = page.getByRole("heading", {
                    level: 1,
                    name: route.heading,
                });
                await expect(heading).toHaveCount(1);
                await expect(heading).toBeVisible();
                if (route.summary)
                    await expect(page.getByText(route.summary)).toBeVisible();
            });
        }
    });

    test("Contact page is excluded from indexing", async ({ page }) => {
        const response = await page.goto("/contact");

        expect(response?.status()).toBe(200);
        await expect(page).toHaveTitle("문의하기 | Erinn.me");
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
            "content",
            /noindex/
        );
    });

    test("robots.txt exposes the crawler policy", async ({ request }) => {
        const response = await request.get("/robots.txt");
        const body = await response.text();

        expect(response.status()).toBe(200);
        for (const directive of [
            "Allow: /",
            "Disallow: /api/",
            "Disallow: /_offline",
            "Sitemap: https://erinn.me/sitemap.xml",
            "Host: https://erinn.me",
        ])
            expect(body).toContain(directive);
    });

    test("sitemap.xml contains the public pages and reviewed auction items", async ({
        request,
    }) => {
        const response = await request.get("/sitemap.xml");
        const body = await response.text();
        const locations = [...body.matchAll(/<loc>(.*?)<\/loc>/g)].map(
            match => match[1]
        );

        expect(response.status()).toBe(200);
        expect(locations.toSorted()).toEqual(
            [
                ...publicPages.map(route =>
                    new URL(route.path, "https://erinn.me").toString()
                ),
                "https://erinn.me/simulators/reforge",
                "https://erinn.me/simulators/echostone",
                "https://erinn.me/tools/miniatures",
                "https://erinn.me/tools/murias-relics",
                "https://erinn.me/tools/murias-relics/simulator",
                "https://erinn.me/tools/totems",
                "https://erinn.me/tools/barter",
                "https://erinn.me/auction/items",
                ...auctionCatalog.items.map(
                    item => `https://erinn.me/auction/items/${item.id}`
                ),
            ].toSorted()
        );
        for (const excluded of [
            "/api/",
            "/_offline",
            "/contact",
            "/dungeon",
            "/crafting",
            "/changelog",
        ])
            expect(body).not.toContain(`https://erinn.me${excluded}`);
        expect(body).not.toContain("<lastmod>");
    });

    test("reviewed auction item pages stay discoverable without live API data", async ({
        page,
        request,
    }) => {
        const item = auctionCatalog.items[0];
        const previewUrl = `https://erinn.me/auction/items/${item.id}/preview`;
        const imageAlt = `${item.name} 경매장 현재 매물 및 최근 1시간 완료 거래 요약`;
        const response = await page.goto(`/auction/items/${item.id}`);

        expect(response?.status()).toBe(200);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(
            `${item.name} 경매장 시세`
        );
        await expect(page).toHaveTitle(`${item.name} 경매장 시세 | Erinn.me`);
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
            "href",
            `https://erinn.me/auction/items/${item.id}`
        );
        await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
            "content",
            previewUrl
        );
        await expect(
            page.locator('meta[property="og:image:width"]')
        ).toHaveAttribute("content", "1200");
        await expect(
            page.locator('meta[property="og:image:height"]')
        ).toHaveAttribute("content", "630");
        await expect(
            page.locator('meta[property="og:image:type"]')
        ).toHaveAttribute("content", "image/png");
        await expect(
            page.locator('meta[property="og:image:alt"]')
        ).toHaveAttribute("content", imageAlt);
        await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
            "content",
            "summary_large_image"
        );
        await expect(
            page.locator('meta[name="twitter:image"]')
        ).toHaveAttribute("content", previewUrl);
        await expect(
            page.locator('meta[name="twitter:image:alt"]')
        ).toHaveAttribute("content", imageAlt);
        await expect(
            page.getByRole("link", {
                name: "경매장에서 상세 매물·옵션 보기",
            })
        ).toHaveAttribute(
            "href",
            `/auction?${new URLSearchParams({ q: item.name })}`
        );

        const indexResponse = await request.get("/auction/items");
        const indexBody = await indexResponse.text();
        expect(indexResponse.status()).toBe(200);
        expect(indexBody).toContain(`/auction/items/${item.id}`);
        expect(
            (await request.get("/auction/items/UNKNOWN_SAFE_ID")).status()
        ).toBe(404);
    });

    test("retired auction item links retain their page and sharing metadata", async ({
        page,
    }) => {
        const response = await page.goto("/auction/items/2230015");
        expect(response?.status()).toBe(200);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(
            "리파인드 마제스틱 나이트 아머(여성용) 경매장 시세"
        );
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
            "href",
            "https://erinn.me/auction/items/2230015"
        );
        await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
            "content",
            "https://erinn.me/auction/items/2230015/preview"
        );
    });

    test("link crawlers receive complete auction item metadata in the initial head", async ({
        request,
    }) => {
        const item = auctionCatalog.items[0];
        const previewUrl = `https://erinn.me/auction/items/${item.id}/preview`;

        for (const userAgent of [
            "kakaotalk-scrap/1.0",
            "AdsBot-Google (+http://www.google.com/adsbot.html)",
            "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
            "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
            "Discordbot/2.0",
            "Twitterbot/1.0",
        ]) {
            const response = await request.get(`/auction/items/${item.id}`, {
                headers: { "user-agent": userAgent },
            });
            const body = await response.text();
            const head = body.slice(0, body.indexOf("</head>"));

            expect(response.status()).toBe(200);
            expect(head).toContain('property="og:image"');
            expect(head).toContain('name="twitter:card"');
            expect(head).toContain(previewUrl);
        }
    });

    test("auction item preview routes return public PNG responses", async ({
        request,
    }) => {
        const item = auctionCatalog.items[0];
        const longestItem = auctionCatalog.items.reduce((longest, candidate) =>
            [...candidate.name].length > [...longest.name].length
                ? candidate
                : longest
        );
        const plusItem = auctionCatalog.items.find(candidate =>
            candidate.name.includes("+")
        )!;
        for (const itemId of [
            item.id,
            longestItem.id,
            plusItem.id,
            "3160099",
            "2230015",
            "40081",
            "UNKNOWN_SAFE_ID",
        ]) {
            const response = await request.get(
                `/auction/items/${itemId}/preview`
            );

            expect(response.status()).toBe(200);
            expect(response.headers()["content-type"]).toContain("image/png");
            expect(response.headers()["cache-control"]).toBe(
                "public, max-age=600, s-maxage=600, stale-while-revalidate=60"
            );
            expect([
                ...new Uint8Array(await response.body()).slice(0, 8),
            ]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
        }
    });

    test("auction searches keep generic social metadata", async ({
        request,
    }) => {
        const item = auctionCatalog.items[0];
        const paths = [
            `/auction?q=${encodeURIComponent(item.name)}`,
            `/auction?q=${encodeURIComponent(item.name.slice(0, 2))}`,
            `/auction?category=${encodeURIComponent("검")}`,
            `/auction?q=${encodeURIComponent(item.name)}&option_erg=present`,
            `/auction?q=${encodeURIComponent("카탈로그에 없는 아이템")}`,
        ];

        for (const path of paths) {
            const response = await request.get(path);
            const body = await response.text();
            const head = body.slice(0, body.indexOf("</head>"));

            expect(response.status()).toBe(200);
            expect(head).not.toContain("/auction/items/");
            expect(head).not.toContain("/preview");
        }
    });

    test("Navigation works correctly", async ({ page, browserName }) => {
        await page.goto("/");

        // Start scrolled down so the jump is observable.
        await page.evaluate(() => window.scrollTo(0, 400));
        // WebKit follows the platform convention: Option-Tab includes links.
        await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
        await expect(
            page.getByRole("link", { name: "본문으로 건너뛰기" })
        ).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/#main-content$/);
        // The main content starts right below the fixed header, not under it.
        await expect
            .poll(async () => {
                const header = (await page.locator("header").boundingBox())!;
                const main = (await page
                    .locator("#main-content")
                    .boundingBox())!;
                return Math.abs(main.y - (header.y + header.height));
            })
            .toBeLessThanOrEqual(1);
        await expect(page.locator("header")).toBeVisible();
        for (const path of ["/auction", "/calculator", "/npc-shop", "/horn"]) {
            await expect(page.locator(`main a[href="${path}"]`)).toBeVisible();
        }
        await expect(page.locator('main a[href="/contact"]')).toHaveCount(0);
        await expect(page.locator('footer a[href="/contact"]')).toBeVisible();

        await page.setViewportSize({ width: 1440, height: 900 });
        const sidebar = page.getByRole("navigation", { name: "카테고리 탐색" });
        for (const path of [
            "/auction",
            "/simulators/reforge",
            "/tools/totems",
            "/tools/crafting",
            "/contact",
        ])
            await expect(sidebar.locator(`a[href="${path}"]`)).toBeVisible();
        await expect(
            page.getByRole("navigation", { name: "분류 메뉴" })
        ).toBeHidden();

        await page.setViewportSize({ width: 390, height: 844 });
        await expect(sidebar).toBeHidden();
        await page
            .getByRole("navigation", { name: "분류 메뉴" })
            .getByRole("button", { name: "강화 시뮬레이터", exact: true })
            .click();
        const sheet = page.getByRole("dialog", { name: "강화 시뮬레이터" });
        await expect(page.locator('a[href="/dungeon"]')).toHaveCount(0);
        await expect(page.locator('a[href="/crafting"]')).toHaveCount(0);
        for (const path of ["/simulators/reforge", "/simulators/ogham"])
            await expect(sheet.locator(`a[href="${path}"]`)).toBeVisible();
        await expect(sheet.locator('a[href="/auction"]')).toHaveCount(0);
        await sheet.getByRole("button", { name: "메뉴 닫기" }).click();
        await expect(sheet).toBeHidden();

        await page.locator('main a[href="/auction"]').click();
        await expect(page).toHaveURL(/auction/);
        await expect(page.locator('main a[href="/calculator"]')).toHaveCount(0);
    });

    test("bottom bars stay above the mobile tab bar", async ({ page }) => {
        // Short enough that the auction bar sticks even without listings.
        await page.setViewportSize({ width: 390, height: 560 });
        for (const [path, bar] of [
            ["/auction", page.locator("main footer")],
            ["/tools/barter", page.locator('a[href="#barter-shopping"]')],
        ] as const) {
            await test.step(path, async () => {
                await page.goto(path);
                await expectClearOfNavigation(page, bar);
            });
        }
    });

    for (const path of ["/dungeon", "/crafting", "/changelog"]) {
        test(`${path} returns the standard not-found page`, async ({
            page,
        }) => {
            const response = await page.goto(path);

            expect(response?.status()).toBe(404);
            await expect(
                page.getByRole("heading", { name: "404" })
            ).toBeVisible();
        });
    }
});
