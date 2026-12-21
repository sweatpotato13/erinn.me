import "@testing-library/jest-dom";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import SiteNavigation from "..";

let mockPathname = "/";
jest.mock("next/navigation", () => ({
    usePathname: () => mockPathname,
}));

Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
        configurable: true,
        value(this: HTMLDialogElement) {
            this.open = true;
        },
    },
    close: {
        configurable: true,
        value(this: HTMLDialogElement) {
            this.open = false;
            this.dispatchEvent(new Event("close"));
        },
    },
});

beforeEach(() => {
    mockPathname = "/";
});

test("the sidebar lists every tool by group and marks the current page", () => {
    mockPathname = "/simulators/reforge";
    render(<SiteNavigation />);
    const sidebar = screen.getByRole("navigation", { name: "카테고리 탐색" });

    for (const group of [
        "거래 및 조회",
        "강화 시뮬레이터",
        "아이템 비교",
        "생활 및 파티 계산",
        "도움",
    ])
        expect(
            within(sidebar).getByRole("heading", { name: group })
        ).toBeInTheDocument();
    expect(
        within(sidebar).getByRole("link", { name: "경매장" })
    ).toHaveAttribute("href", "/auction");
    expect(
        within(sidebar).getByRole("link", { name: "문의하기" })
    ).toHaveAttribute("href", "/contact");
    expect(
        within(sidebar).getByRole("link", { name: "세공 시뮬레이터" })
    ).toHaveAttribute("aria-current", "page");
    expect(
        within(sidebar).getByRole("link", { name: "경매장" })
    ).not.toHaveAttribute("aria-current");
});

test("a bottom tab opens its group's tools in a sheet and closing returns focus to the tab", async () => {
    const user = userEvent.setup();
    mockPathname = "/tools/totems";
    render(<SiteNavigation />);
    const tabs = screen.getByRole("navigation", { name: "분류 메뉴" });
    expect(within(tabs).queryByRole("button", { name: "도움" })).toBeNull();
    expect(
        within(tabs).getByRole("button", { name: "아이템 비교" })
    ).toHaveAttribute("aria-current", "true");
    const tab = within(tabs).getByRole("button", { name: "강화 시뮬레이터" });
    expect(tab).not.toHaveAttribute("aria-current");

    await user.click(tab);
    const sheet = screen.getByRole("dialog", { name: "강화 시뮬레이터" });
    expect(tab).toHaveAttribute("aria-expanded", "true");
    expect(
        within(sheet).getByRole("link", { name: "세공 시뮬레이터" })
    ).toHaveAttribute("href", "/simulators/reforge");
    expect(within(sheet).queryByRole("link", { name: "경매장" })).toBeNull();

    await user.click(within(sheet).getByRole("button", { name: "메뉴 닫기" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(tab).toHaveAttribute("aria-expanded", "false");
    expect(tab).toHaveFocus();
});

test("following a link in the sheet closes it", async () => {
    const user = userEvent.setup();
    render(<SiteNavigation />);
    await user.click(screen.getByRole("button", { name: "거래 및 조회" }));
    const sheet = screen.getByRole("dialog", { name: "거래 및 조회" });
    const link = within(sheet).getByRole("link", { name: "경매장" });
    // jsdom cannot navigate; the close is what is under test.
    link.addEventListener("click", e => e.preventDefault());
    await user.click(link);
    expect(screen.queryByRole("dialog")).toBeNull();
});
