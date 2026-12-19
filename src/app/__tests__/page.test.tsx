import "@testing-library/jest-dom";

import { render, screen, within } from "@testing-library/react";
import React from "react";

// Wrapper component for testing with Next.js app router
import Page from "../page";

// Mock necessary Next.js components using jest.mock
jest.mock("next/link", () => {
    const MockLink = ({
        children,
        href,
    }: {
        children: React.ReactNode;
        href: string;
    }) => {
        return <a href={href}>{children}</a>;
    };
    MockLink.displayName = "MockLink";
    return MockLink;
});

describe("Homepage Component", () => {
    beforeEach(() => {
        render(<Page />);
    });

    test("Navigation cards should render correctly", () => {
        // Check if each navigation card is rendered - using heading elements
        expect(
            screen.getByRole("heading", { name: "경매장" })
        ).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: "파티 분배 계산기" })
        ).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: "캐시 패키지 비교" })
        ).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: "NPC 상점" })
        ).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: "뿔피리 조회" })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "문의하기" })
        ).not.toBeInTheDocument();
    });

    test("Navigation links should have correct href attributes", () => {
        // Check auction link - access by heading element
        const auctionHeading = screen.getByRole("heading", { name: "경매장" });
        const auctionLink = auctionHeading.closest("a");
        expect(auctionLink).toHaveAttribute("href", "/auction");

        const calculatorHeading = screen.getByRole("heading", {
            name: "파티 분배 계산기",
        });
        expect(calculatorHeading.closest("a")).toHaveAttribute(
            "href",
            "/calculator"
        );
        expect(
            screen
                .getByRole("heading", { name: "캐시 패키지 비교" })
                .closest("a")
        ).toHaveAttribute("href", "/tools/cash-packages");

        // Check shop link
        const shopHeading = screen.getByRole("heading", { name: "NPC 상점" });
        const shopLink = shopHeading.closest("a");
        expect(shopLink).toHaveAttribute("href", "/npc-shop");

        // Check horn link
        const hornHeading = screen.getByRole("heading", {
            name: "뿔피리 조회",
        });
        const hornLink = hornHeading.closest("a");
        expect(hornLink).toHaveAttribute("href", "/horn");
        expect(
            screen
                .getByRole("heading", { name: "물물교환 준비 계산기" })
                .closest("a")
        ).toHaveAttribute("href", "/tools/barter");
    });

    test("Each tool sits once inside its group's section", () => {
        const enhance = screen.getByRole("region", { name: "강화 시뮬레이터" });
        expect(
            within(enhance).getByRole("heading", { level: 2 })
        ).toHaveTextContent("강화 시뮬레이터");
        expect(
            within(enhance).getByRole("link", { name: /세공 시뮬레이터/ })
        ).toHaveAttribute("href", "/simulators/reforge");
        expect(
            within(enhance).queryByRole("link", { name: /경매장/ })
        ).toBeNull();
        expect(
            screen.getAllByRole("link", { name: /세공 시뮬레이터/ })
        ).toHaveLength(1);
        expect(screen.queryByRole("region", { name: "도움" })).toBeNull();
    });

    test("Retired feature links should not render", () => {
        expect(document.querySelector('a[href="/dungeon"]')).toBeNull();
        expect(document.querySelector('a[href="/crafting"]')).toBeNull();
    });
});
