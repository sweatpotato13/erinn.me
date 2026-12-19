import {
    formatAuctionDateTime,
    formatAuctionPrice,
    formatAuctionTimeLeft,
    matchesAuctionRanges,
} from "../auction-market";

const listing = (
    price: number,
    options: Array<[type: string, value: string, value2?: string]> = []
) => ({
    auction_price_per_unit: price,
    item_option: options.map(
        ([option_type, option_value, option_value2 = null]) => ({
            option_type,
            option_value,
            option_value2,
        })
    ),
});

describe("formatAuctionPrice", () => {
    it.each([
        [616, "616"],
        [64_200, "6만4200"],
        [83_333_333, "8333만3333"],
        [100_000_000, "1억"],
        [1_234_000_005, "12억3400만5"],
        [150.5, "150.5"],
        [12_345.5, "1만2345.5"],
    ])("prints every digit of %d as the game does", (value, expected) => {
        expect(formatAuctionPrice(value)).toBe(expected);
    });
});

describe("formatAuctionTimeLeft", () => {
    const now = Date.parse("2026-12-17T06:00:00.000Z");
    it.each([
        ["2026-12-19T17:25:00.000Z", "2일 11시간"],
        ["2026-12-17T08:05:00.000Z", "2시간 5분"],
        ["2026-12-17T06:09:30.000Z", "9분"],
        ["2026-12-17T06:00:30.000Z", "1분 미만"],
        ["2026-12-17T06:00:00.000Z", "만료됨"],
        ["not a date", "알 수 없음"],
    ])("describes %s as %s", (expire, expected) => {
        expect(formatAuctionTimeLeft(expire, now)).toBe(expected);
    });
});

it("shows an expiry in Korean time whatever the local time zone is", () => {
    expect(formatAuctionDateTime("2026-12-19T17:25:00.000Z")).toBe(
        "2026. 12. 20. 오전 2:25:00"
    );
});

describe("matchesAuctionRanges", () => {
    it("compares the unit price inclusively", () => {
        const ranges = { price: { min: 100, max: 200 } };
        expect(
            [99, 100, 200, 201].map(price =>
                matchesAuctionRanges(listing(price), ranges)
            )
        ).toEqual([false, true, true, false]);
    });

    it.each([
        ["maxDamage", ["공격", "50", "171"], 171],
        ["critical", ["크리티컬", "19%"], 19],
        ["balance", ["밸런스", "45%"], 45],
        ["defense", ["방어력", "24"], 24],
        ["protection", ["보호", "18"], 18],
    ] as const)("reads %s from the listing options", (key, option, value) => {
        const item = listing(1, [[option[0], option[1], option[2]]]);
        expect(matchesAuctionRanges(item, { [key]: { min: value } })).toBe(
            true
        );
        expect(matchesAuctionRanges(item, { [key]: { min: value + 1 } })).toBe(
            false
        );
        expect(matchesAuctionRanges(item, { [key]: { max: value - 1 } })).toBe(
            false
        );
        expect(matchesAuctionRanges(listing(1), { [key]: { min: 1 } })).toBe(
            false
        );
    });
});
