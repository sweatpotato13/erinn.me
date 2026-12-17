import records from "@/data/enchant-index.json";

import {
    enchantDescriptionLines,
    isHarmfulEffect,
    parseEnchantEffect,
} from "../enchant-effects";

describe("isHarmfulEffect", () => {
    it.each([
        ["체력 30 감소", true],
        ["수리비 200% 증가", true],
        ["배쉬 랭크 1 이상일 때 최대대미지 36 증가", false],
        ["마나 소비 감소 5 증가", false],
        // Unsupported wording is never claimed to be a drawback.
        ["인챈트가 적용된 아이템의 내구도 감소량 30% 감소", false],
    ])("%s → %s", (text, harmful) => {
        expect(isHarmfulEffect(text)).toBe(harmful);
    });

    it("agrees with every single-line drawback the game data brackets", () => {
        const single = records
            .flatMap(record => enchantDescriptionLines(record.description))
            .filter(line => line.startsWith("[") && line.endsWith("]"))
            .map(line => line.slice(1, -1))
            .filter(parseEnchantEffect);
        expect(single.length).toBeGreaterThan(800);
        expect(single.filter(text => !isHarmfulEffect(text))).toEqual([]);
    });
});
