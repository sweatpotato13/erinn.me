import { render } from "@testing-library/react";

import { AuctionWindow } from "@/app/auction/auction-window";

const open = (title: string) =>
    render(
        <AuctionWindow title={title} onClose={() => {}} footer={null}>
            {title}
        </AuctionWindow>
    );

it("keeps the page locked until the last window closes", () => {
    document.documentElement.style.overflow = "scroll";
    const first = open("첫째");
    const second = open("둘째");

    first.unmount();
    expect(document.documentElement.style.overflow).toBe("hidden");

    second.unmount();
    expect(document.documentElement.style.overflow).toBe("scroll");
});
