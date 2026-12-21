import { expect, type Page, test } from "@playwright/test";

const couponDiscounts = [10, 20, 30, 50, 100];
const initialPrices = [240_000, 2_000_000, 2_000_000, 3_000_000, 5_000_000];
let requestCount: number;

async function mockCouponPrices(page: Page) {
    await page.route("**/api/auction/coupon-price-summary", route => {
        const batchIndex = requestCount++;
        return route.fulfill({
            json: Object.fromEntries(
                couponDiscounts.map((discount, index) => [
                    discount,
                    {
                        minPrice:
                            batchIndex === 1 && index === 0
                                ? 500_000
                                : initialPrices[index],
                        averagePrice: initialPrices[index],
                        availableQuantity: 1,
                        isComplete: true,
                    },
                ])
            ),
        });
    });
}

async function fillCalculation(page: Page) {
    await page.getByLabel("판매 금액 (Gold)").fill("100000000");
    await page.getByLabel("분배 인원").fill("4");
    await page.getByLabel("멤버십 수수료 4%").check();
}

async function expectRemovedFields(page: Page) {
    await expect(page.getByLabel("판매 아이템명 (선택)")).toHaveCount(0);
    await expect(page.getByLabel(/무리아스/)).toHaveCount(0);
    await expect(page.getByLabel("추가 비용 설명 (선택)")).toHaveCount(0);
}

async function expectCompactLayout(page: Page) {
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth + 1
        )
    ).toBe(true);
    const controls = await page
        .getByTestId("calculator-controls")
        .boundingBox();
    expect(controls?.height).toBeLessThan(
        (page.viewportSize()?.width ?? 0) >= 640 ? 320 : 560
    );
    const heading = await page
        .getByRole("heading", { name: "파티 분배 계산기" })
        .boundingBox();
    const shareButton = await page
        .getByRole("button", { name: "계산 링크 공유" })
        .boundingBox();
    expect(Math.abs((heading?.y ?? 0) - (shareButton?.y ?? 0))).toBeLessThan(
        20
    );
}

test.beforeEach(async ({ page }) => {
    requestCount = 0;
    await mockCouponPrices(page);
    await page.goto("/calculator");
    await expect(
        page.getByText("쿠폰 등록 최저가를 갱신했습니다.")
    ).toBeVisible();
    expect(requestCount).toBe(1);
});

test("calculates, freezes, restores, and refreshes a shared result", async ({
    page,
}) => {
    await page.getByLabel("판매 금액 (Gold)").fill("95200000");
    await expect(page.getByText("(95,200,000 | 9520만)")).toBeVisible();
    await fillCalculation(page);
    await expectRemovedFields(page);
    await expect(
        page.getByRole("article", { name: "10% 할인 쿠폰 (BEST)" })
    ).toBeVisible();
    await expect(
        page.getByRole("img", { name: "경매장 수수료 10% 할인 쿠폰" })
    ).toBeVisible();
    await expect(
        page.getByText("24,040,000 Gold", { exact: true }).first()
    ).toBeVisible();
    await expect
        .poll(() => new URL(page.url()).searchParams.get("c10"))
        .toBe("240000");
    const firstSnapshotUrl = page.url();

    await page
        .getByRole("button", { name: "현재 등록 최저가로 다시 계산" })
        .click();
    await expect.poll(() => requestCount).toBe(2);
    await expect
        .poll(() => new URL(page.url()).searchParams.get("c10"))
        .toBe("500000");
    await page.goBack();
    await expect(page).toHaveURL(firstSnapshotUrl);
    await expect(page.getByLabel("10% 할인 쿠폰 (Gold)")).toHaveValue("240000");
    expect(requestCount).toBe(2);
});

test("restores the earlier snapshot on Back while writes are still queued", async ({
    page,
}) => {
    await fillCalculation(page);
    await expect
        .poll(() => new URL(page.url()).searchParams.get("c10"))
        .toBe("240000");
    const firstSnapshotUrl = page.url();

    // Queue a pushed refresh write and an edit write without awaiting the URL.
    await page
        .getByRole("button", { name: "현재 등록 최저가로 다시 계산" })
        .click();
    await expect.poll(() => requestCount).toBe(2);
    const coupon = page.getByLabel("10% 할인 쿠폰 (Gold)");
    await expect(coupon).toHaveValue("500000");
    await coupon.fill("123456");

    await page.goBack();
    await expect(page).toHaveURL(firstSnapshotUrl);
    await expect(page.getByLabel("10% 할인 쿠폰 (Gold)")).toHaveValue("240000");
});

test("restores owned coupons and keeps the comparison prominent", async ({
    page,
}) => {
    await fillCalculation(page);
    await page.getByLabel("100% 할인 쿠폰 (Gold)").fill("0");
    await expect(
        page.getByRole("article", { name: "100% 할인 쿠폰 (BEST)" })
    ).toBeVisible();
    await expect(page.getByText("직접 입력 (보유 쿠폰)").first()).toBeVisible();
    await expect
        .poll(() => new URL(page.url()).searchParams.get("c100"))
        .toBe("0");

    await page.reload();
    await expect(page).toHaveTitle(
        "파티 분배 결과 - 100% 할인 쿠폰 | Erinn.me"
    );
    await expect(page.getByText("공유 스냅샷").first()).toBeVisible();
    expect(requestCount).toBe(1);
    const comparison = page.getByRole("region", { name: "선택지 비교" });
    await expect(comparison.getByRole("article")).toHaveCount(6);
    await expect(
        comparison.getByRole("article", { name: "100% 할인 쿠폰 (BEST)" })
    ).toHaveClass(/border-primary/);
    await expectCompactLayout(page);
});

test("refreshes from the keyboard without losing focus", async ({ page }) => {
    const refresh = page.getByRole("button", {
        name: "현재 등록 최저가로 다시 계산",
    });
    await refresh.focus();
    await expect(refresh).toBeFocused();
    await page.keyboard.press("Enter");
    await expect.poll(() => requestCount).toBe(2);
    await expect(
        page.getByText("쿠폰 등록 최저가를 갱신했습니다.")
    ).toBeVisible();
    await expect(refresh).toBeFocused();
});

test("keeps field positions stable while reporting independent errors", async ({
    page,
}) => {
    const amount = page.getByLabel("판매 금액 (Gold)");
    const members = page.getByLabel("분배 인원");
    const coupon = page.getByLabel("10% 할인 쿠폰 (Gold)");
    const top = () =>
        amount.evaluate(
            input => input.getBoundingClientRect().top + window.scrollY
        );
    const original = await top();
    await expect(amount).toHaveAttribute("aria-invalid", "false");
    await amount.fill("0");
    await members.fill("0");
    await coupon.fill("-1");
    await expect(amount).toHaveAccessibleDescription(/정수 판매가/);
    await expect(coupon).toHaveAccessibleDescription(/직접 입력.*정수 가격/);
    expect(await top()).toBe(original);
    await amount.fill("1000000");
    await members.fill("3");
    await expect(coupon).toHaveAttribute("aria-invalid", "true");
    await coupon.fill("240000");
    await expect(coupon).toHaveAttribute("aria-invalid", "false");
    await expect(page.getByText("316,666 Gold").first()).toBeVisible();
});

test("a cancelled or rejected refresh does not push a history entry", async ({
    page,
}) => {
    await fillCalculation(page);
    const length = await page.evaluate(() => history.length);
    const coupon = page.getByLabel("10% 할인 쿠폰 (Gold)");
    const refresh = page.getByRole("button", {
        name: "현재 등록 최저가로 다시 계산",
    });
    await page.route(
        "**/api/auction/coupon-price-summary",
        route => route.abort(),
        { times: 1 }
    );
    await refresh.click();
    await expect(page.getByText(/이전 가격 유지/)).toBeVisible();
    await coupon.fill("100");
    await expect
        .poll(() => new URL(page.url()).searchParams.get("c10"))
        .toBe("100");
    expect(await page.evaluate(() => history.length)).toBe(length);
    let release!: () => void;
    const pending = new Promise<void>(resolve => {
        release = resolve;
    });
    await page.route("**/api/auction/coupon-price-summary", async route => {
        await pending;
        await route.abort();
    });
    await refresh.click();
    await expect(
        page.getByRole("button", { name: "가격 조회 중" })
    ).toBeDisabled();
    await coupon.fill("200");
    release();
    await expect
        .poll(() => new URL(page.url()).searchParams.get("c10"))
        .toBe("200");
    expect(await page.evaluate(() => history.length)).toBe(length);
});

test("Back restores a calculation with no listings after a failed refresh and edit", async ({
    page,
}) => {
    const checkpoint = "/calculator?v=1&p=100000000&n=4&t=1788226000";
    await page.goto(checkpoint);
    await expect(page.getByLabel("분배 인원")).toHaveValue("4");
    const price = {
        minPrice: 500_000,
        averagePrice: 500_000,
        availableQuantity: 1,
        isComplete: true,
    };
    let release!: () => void;
    const pending = new Promise<void>(resolve => {
        release = resolve;
    });
    await page.route("**/api/auction/coupon-price-summary", async route => {
        await pending;
        await route.fulfill({
            json: { 10: null, 20: price, 30: price, 50: price, 100: price },
        });
    });
    await page
        .getByRole("button", { name: "현재 등록 최저가로 다시 계산" })
        .click();
    await expect(
        page.getByRole("button", { name: "가격 조회 중" })
    ).toBeDisabled();
    await page.getByLabel("분배 인원").fill("5");
    release();
    await expect(page.getByText(/이전 가격 유지/)).toBeVisible();
    await expect(page).toHaveURL(checkpoint.replace("n=4", "n=5"));
    await page.goBack();
    await expect(page).toHaveURL(checkpoint);
    await expect(page.getByLabel("분배 인원")).toHaveValue("4");
});
