import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Asserts the site navigation lists the current tool under its group: in the
 * desktop sidebar, or in the group's sheet opened from the mobile bottom tabs.
 */
export async function expectToolInNavigation(
    page: Page,
    group: string,
    tool: string
) {
    const sidebar = page.getByRole("navigation", { name: "카테고리 탐색" });
    if (await sidebar.isVisible()) {
        await expect(
            sidebar.getByRole("link", { name: tool, exact: true })
        ).toHaveAttribute("aria-current", "page");
        return;
    }
    const tab = page
        .getByRole("navigation", { name: "분류 메뉴" })
        .getByRole("button", { name: group, exact: true });
    await expect(tab).toHaveAttribute("aria-current", "true");
    await tab.click();
    const sheet = page.getByRole("dialog", { name: group });
    await expect(sheet.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(
        sheet.getByRole("link", { name: tool, exact: true })
    ).toHaveAttribute("aria-current", "page");
    await page.keyboard.press("Escape");
    await expect(sheet).not.toBeVisible();
    await expect(tab).toBeFocused();
}

/** Asserts a fixed or sticky bar is not hidden under the sidebar or the bottom tabs. */
export async function expectClearOfNavigation(page: Page, bar: Locator) {
    await expect(bar).toBeVisible();
    const box = (await bar.boundingBox())!;
    const sidebar = page.getByRole("navigation", { name: "카테고리 탐색" });
    if (await sidebar.isVisible()) {
        const nav = (await sidebar.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(nav.x + nav.width - 1);
        return;
    }
    const tabs = (await page
        .getByRole("navigation", { name: "분류 메뉴" })
        .boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(tabs.y + 1);
}
