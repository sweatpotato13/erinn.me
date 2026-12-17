import { render, screen, within } from "@testing-library/react";

import type { ItemOption } from "@/types/item-option";

import OptionRenderer from "..";

const option = (
    option_type: string,
    option_value: string | null,
    rest: Partial<ItemOption> = {}
): ItemOption => ({ option_type, option_value, ...rest });

const frames = () =>
    screen.getAllByRole("group").map(frame => frame.getAttribute("aria-label"));
const lines = (title: string) =>
    within(screen.getByRole("group", { name: title }))
        .getAllByRole("listitem")
        .map(line => line.textContent);

describe("in-game tooltip layout", () => {
    it("lists armor stats in client order regardless of API order", () => {
        render(
            <OptionRenderer
                options={[
                    option("아이템 보호", "인챈트 실패"),
                    option("숙련", "100"),
                    option("내구력", "19", { option_value2: "20" }),
                    option("마법 보호", "4"),
                    option("마법 방어력", "7"),
                    option("보호", "6"),
                    option("방어력", "9"),
                    option("남은 전용 해제 가능 횟수", "7"),
                ]}
            />
        );
        expect(frames()).toEqual(["아이템 속성"]);
        expect(lines("아이템 속성")).toEqual([
            "방어력 9",
            "보호 6",
            "마법 방어력 7",
            "마법 보호 4",
            "내구력 19/20",
            "숙련 100",
            "인챈트 실패 시 아이템 보호",
            "남은 전용 해제 가능 횟수 : 7",
        ]);
    });

    it("lists weapon stats and added piercing", () => {
        render(
            <OptionRenderer
                options={[
                    option("공격", "114", { option_value2: "215" }),
                    option("부상률", "35%", { option_value2: "60%" }),
                    option("크리티컬", "62%"),
                    option("밸런스", "79%"),
                    option("피어싱 레벨", "4", { option_value2: "+3" }),
                    option("전용 해제 거래 보증서 사용 불가", "true"),
                ]}
            />
        );
        expect(lines("아이템 속성")).toEqual([
            "공격 114~215",
            "부상률 35%~60%",
            "크리티컬 62%",
            "밸런스 79%",
            "피어싱 레벨 4+3",
            "전용 해제 거래 보증서 사용 불가",
        ]);
    });

    it("keeps options it does not know instead of dropping them", () => {
        render(
            <OptionRenderer
                options={[
                    option("새 옵션", "12", { option_sub_type: "하위" }),
                    option("새 표시", "true"),
                    option("이름만 있는 옵션", null),
                ]}
            />
        );
        expect(frames()).toEqual(["기타 정보"]);
        expect(lines("기타 정보")).toEqual([
            "새 옵션 하위 12",
            "새 표시",
            "이름만 있는 옵션",
        ]);
    });

    it("titles equipment enchants and puts the attainable range after each roll", () => {
        render(
            <OptionRenderer
                options={[
                    option("인챈트", "미티어로이드 (랭크 4)", {
                        option_sub_type: "접미",
                        option_desc:
                            "수리비 200% 증가,피어싱 레벨 3 증가,디펜스 랭크 1 이상일 때 체력 25 증가,배쉬 랭크 1 이상일 때 최대대미지 42 증가",
                    }),
                ]}
            />
        );
        expect(lines("인챈트")).toEqual([
            "[접미] 미티어로이드 (랭크 4)",
            "수리비 200% 증가",
            "피어싱 레벨 3 증가 (1~3)",
            "디펜스 랭크 1 이상일 때 체력 25 증가",
            "배쉬 랭크 1 이상일 때 최대대미지 42 증가 (22~48)",
        ]);
        const red = "text-[#f16263]";
        expect(screen.getByText("수리비 200% 증가")).toHaveClass(red);
        expect(screen.getByText("피어싱 레벨 3 증가")).not.toHaveClass(red);
    });

    it("ignores a second value on stats that have only one", () => {
        render(
            <OptionRenderer
                options={[option("크리티컬", "62%", { option_value2: "70%" })]}
            />
        );
        expect(lines("아이템 속성")).toEqual(["크리티컬 62%"]);
    });

    it.each([[[null]], [["1"]], [[null, "1"]]])(
        "shows one gem upgrade for values %j",
        values => {
            render(
                <OptionRenderer
                    options={values.map(value => option("보석 개조", value))}
                />
            );
            expect(frames()).toEqual(["개조"]);
            expect(lines("개조")).toEqual(["보석 강화"]);
        }
    );

    it("says when an item cannot be enchanted", () => {
        render(<OptionRenderer options={[option("인챈트 불가능", "true")]} />);
        expect(lines("인챈트")).toEqual(["인챈트 부여 불가"]);
    });

    it("lists a scroll's enchant inside the item attributes", () => {
        render(
            <OptionRenderer
                options={[
                    option("내구도", "100%"),
                    option("인챈트 종류", "벌레스크 (랭크 4)", {
                        option_sub_type: "접두",
                    }),
                    option("남은 거래 횟수", "1"),
                ]}
            />
        );
        expect(frames()).toEqual(["아이템 속성"]);
        expect(lines("아이템 속성")).toEqual([
            "내구도 100%",
            "벌레스크 (접두:랭크 4)",
            "손, 발에 착용하는 아이템에 인챈트 가능",
            "6막: 유혹의 올가미 랭크 1 이상 일 때 마리오네트 최대 대미지 7~15 증가",
            "9막: 깨어나는 생명 랭크 1 이상 일 때 최대 대미지 10~15 증가",
            "의지 20 감소",
            "수리비 100% 증가",
            "인챈트 장비를 전용으로 만듦",
            "남은 거래 가능 횟수 : 1",
        ]);
    });

    it("lays out upgrades, reforges, erg and set effects in client order", () => {
        render(
            <OptionRenderer
                options={[
                    option("세트 효과", "윈드밀 강화", { option_value2: "10" }),
                    option("에르그", "45", {
                        option_sub_type: "S",
                        option_value2: "50",
                    }),
                    option("세공 옵션", "체력(20레벨:30.00 증가)", {
                        option_sub_type: "2",
                    }),
                    option("세공 옵션", "볼트 대미지 25 레벨", {
                        option_sub_type: "1",
                    }),
                    option("세공 랭크", "1"),
                    option("특별 개조", "7", { option_sub_type: "R" }),
                    option("장인 개조", "체력 32 증가,솜씨 15 증가"),
                    option("보석 개조", "1"),
                    option("일반 개조", "5", { option_value2: "5" }),
                ]}
            />
        );
        expect(frames()).toEqual(["개조", "세공", "에르그", "세트아이템"]);
        expect(lines("개조")).toEqual([
            "일반 개조(5/5), 보석 강화",
            "장인 개조",
            "체력 32 증가",
            "솜씨 15 증가",
            "특별 개조 R (7단계)",
        ]);
        expect(lines("세공")).toEqual([
            "1 랭크",
            "볼트 대미지(25 레벨)",
            "체력(20 레벨)",
            "30.00 증가",
        ]);
        expect(lines("에르그")).toEqual(["등급 S (45/50 레벨)"]);
        expect(lines("세트아이템")).toEqual(["윈드밀 강화 +10"]);
    });

    it.each<[string, ItemOption[], string[]]>([
        [
            "totem",
            [
                option("토템 효과", "29", { option_sub_type: "체력" }),
                option("토템 효과", "6", { option_sub_type: "솜씨" }),
            ],
            ["체력 29", "솜씨 6"],
        ],
        [
            "echostone",
            [
                option(
                    "에코스톤 각성 능력",
                    "파티 힐링 생명력 회복 20 레벨 \n(50.00 )"
                ),
                option("에코스톤 고유 능력", "101", {
                    option_sub_type: "지력",
                }),
                option("에코스톤 등급", "30"),
            ],
            ["30 등급", "지력 101", "파티 힐링 생명력 회복(20 레벨)", "50.00"],
        ],
        [
            "echostone without an awakening amount",
            [option("에코스톤 각성 능력", "최대생명력 13 레벨")],
            ["최대생명력(13 레벨)"],
        ],
        [
            "relic",
            [
                option(
                    "무리아스 유물",
                    "스노우 스톰 지속 시간 2초 증가 (최대 5초)"
                ),
            ],
            ["스노우 스톰 지속 시간 2초 증가 (최대 5초)"],
        ],
        [
            "relic with several maxima",
            [
                option(
                    "무리아스 유물",
                    "지속 시간 2초 (최대 5초) 대미지 3% (최대 9%)"
                ),
            ],
            ["지속 시간 2초 (최대 5초) 대미지 3% (최대 9%)"],
        ],
        [
            "food",
            [
                option("사용 효과", "체력 70 증가", { option_sub_type: "1" }),
                option("조미료 효과", "최대대미지 8 증가"),
                option("품질", "5"),
            ],
            ["품질 ★★★★★", "체력 70 증가", "최대대미지 8 증가"],
        ],
        ["food of unexpected quality", [option("품질", "12")], ["품질 12"]],
        [
            "pet medal",
            [option("펫 정보", "200", { option_sub_type: "레벨" })],
            ["레벨 : 200"],
        ],
        ["gem", [option("크기", "1.00cm")], ["크기 1.00cm"]],
        ["pattern", [option("남은 사용 횟수", "30")], ["남은 사용 횟수 : 30"]],
        ["outfit", [option("의장 등급", "클래식")], ["의장 등급 클래식"]],
    ])(
        "keeps every %s option in the item attributes",
        (_, options, expected) => {
            render(<OptionRenderer options={options} />);
            expect(frames()).toEqual(["아이템 속성"]);
            expect(lines("아이템 속성")).toEqual(expected);
        }
    );

    it("shows dye channels, and glitter dyes that carry no color value", () => {
        render(
            <OptionRenderer
                options={[
                    option("아이템 색상", null, {
                        option_sub_type: "파트 A",
                        option_desc: "(반짝)",
                    }),
                    option("아이템 색상", "8,126,158", {
                        option_sub_type: "파트 B",
                    }),
                    option("색상", "39,46,64"),
                ]}
            />
        );
        expect(frames()).toEqual(["아이템 색상"]);
        expect(lines("아이템 색상")).toEqual([
            "파트 A(반짝)",
            "파트 BR:8G:126B:158",
            "색상R:39G:46B:64",
        ]);
    });

    it("paints dye swatches with a plain color, never an image", () => {
        const swatchOf = (value: string) => {
            const { container, unmount } = render(
                <OptionRenderer options={[option("색상", value)]} />
            );
            const style = container
                .querySelector("li [aria-hidden]")!
                .getAttribute("style");
            unmount();
            return style ?? "";
        };
        expect(swatchOf("39,46,64")).toBe(
            "background-color: rgb(39, 46, 64); background-image: none;"
        );
        expect(
            swatchOf('0) url("https://example.com/a.png"),0,0')
        ).not.toContain("url");
    });

    it("keeps known options that only carry a description", () => {
        render(
            <OptionRenderer
                options={[
                    option("인챈트", null, { option_desc: "체력 5 증가" }),
                    option("품질", null, { option_desc: "(특급)" }),
                    option("아이템 색상", "1,2,3"),
                ]}
            />
        );
        expect(frames()).toEqual(["기타 정보", "아이템 색상"]);
        expect(lines("기타 정보")).toEqual([
            "인챈트 체력 5 증가",
            "품질 (특급)",
        ]);
    });

    it.each([
        ["명상적인 (랭크 F)", "접두", "체력 30 감소"],
        [
            "가시연꽃 (랭크 5)",
            "접미",
            "포션 조제 랭크 5 이상일 때 행운 8~14 증가",
        ],
    ])(
        "drops unbalanced source brackets from %s",
        (value, position, effect) => {
            const { container } = render(
                <OptionRenderer
                    options={[
                        option("인챈트 종류", value, {
                            option_sub_type: position,
                        }),
                    ]}
                />
            );
            expect(lines("아이템 속성")).toContain(effect);
            expect(container).not.toHaveTextContent(/[[\]]/);
        }
    );
});
