import { render, screen } from "@testing-library/react";

import * as reference from "@/lib/enchant-reference";

import OptionRenderer from "..";

jest.mock("@/lib/enchant-reference", () => {
    const actual = jest.requireActual("@/lib/enchant-reference");
    return {
        ...actual,
        findEnchantReference: jest.fn(actual.findEnchantReference),
    };
});

beforeEach(() =>
    jest
        .mocked(reference.findEnchantReference)
        .mockImplementation(
            jest.requireActual("@/lib/enchant-reference").findEnchantReference
        )
);

/** Lines that end with the attainable range of a variable roll. */
const rolledRanges = (container: HTMLElement) =>
    Array.from(
        container.querySelectorAll("li"),
        line => line.textContent ?? ""
    ).filter(text => /\([\d.]+~[\d.]+\)$/.test(text));

it("shows 아련한 scroll effects without the extraction restriction", () => {
    const { container } = render(
        <OptionRenderer
            options={[
                {
                    option_type: "인챈트 종류",
                    option_sub_type: "접두",
                    option_value: "아련한 (랭크 7)",
                },
            ]}
        />
    );
    expect(container).not.toHaveTextContent("기준 정보를 확인할 수 없습니다");
    expect(container).not.toHaveTextContent("인챈트 추출 불가");
    expect(container).toHaveTextContent("아련한 (접두:랭크 7)");
    expect(container).toHaveTextContent("스태프, 원드에 인챈트 가능");
    expect(container).toHaveTextContent(
        "메테오 스트라이크 랭크 1 이상일 때 마법 공격력 25~30 증가"
    );
    expect(container).toHaveTextContent("최대 마나 100 증가");
    expect(container).toHaveTextContent("지력 10 증가");
    expect(container).toHaveTextContent("인챈트 장비를 전용으로 만듦");
});

it("renders identical 증류된 references and compares the reported conditional rolls", () => {
    const { container } = render(
        <OptionRenderer
            options={[
                {
                    option_type: "인챈트",
                    option_sub_type: "접두",
                    option_value: "증류된 (랭크 5)",
                    option_desc:
                        "라이프 드레인 랭크 7 이상일 때 방어 5 증가,스파크 랭크 6 이상일 때 크리티컬 4 증가,샌드 버스트 랭크 1 이상일 때 흙 속성 연금술 대미지 28 증가,프로즌 블래스트 랭크 1 이상일 때 물 속성 연금술 대미지 27 증가",
                },
                {
                    option_type: "인챈트 종류",
                    option_sub_type: "접두",
                    option_value: "증류된 (랭크 5)",
                },
            ]}
        />
    );
    expect(container).not.toHaveTextContent("기준 정보를 확인할 수 없습니다");
    expect(rolledRanges(container)).toEqual([
        "샌드 버스트 랭크 1 이상일 때 흙 속성 연금술 대미지 28 증가 (25~35)",
        "프로즌 블래스트 랭크 1 이상일 때 물 속성 연금술 대미지 27 증가 (20~30)",
    ]);
    expect(container).toHaveTextContent("[접두] 증류된 (랭크 5)");
    expect(container).toHaveTextContent("증류된 (접두:랭크 5)");
});

it("annotates only variable effects in 굴레, leaving intelligence and repair cost plain", () => {
    const { container } = render(
        <OptionRenderer
            options={[
                {
                    option_type: "인챈트",
                    option_value: "굴레",
                    option_sub_type: "접미",
                    option_desc:
                        "피어싱 레벨 2 증가,마법 공격력 50 증가,지력 30 증가,수리비 200% 증가",
                },
            ]}
        />
    );
    expect(rolledRanges(container)).toEqual([
        "피어싱 레벨 2 증가 (2~3)",
        "마법 공격력 50 증가 (40~55)",
    ]);
});

it("keeps equipment rolls intact, including values outside the reference range", () => {
    const options = [
        {
            option_type: "인챈트",
            option_sub_type: "접두",
            option_value: "어스름한",
            option_desc:
                "마법 공격력 60 증가,최대 마나 100 증가,수리비 200% 증가,알 수 없는 효과 2.5 증가",
        },
    ];
    const before = JSON.stringify(options);
    const { rerender, container } = render(
        <OptionRenderer options={options} />
    );
    expect(rolledRanges(container)).toEqual(["마법 공격력 60 증가 (50~65)"]);
    expect(container).toHaveTextContent("[접두] 어스름한 (랭크 6)");
    expect(container).toHaveTextContent("수리비 200% 증가");
    expect(container).toHaveTextContent("알 수 없는 효과 2.5 증가");
    expect(JSON.stringify(options)).toBe(before);
    rerender(
        <OptionRenderer
            options={[{ ...options[0], option_desc: "마법 공격력 70 증가" }]}
        />
    );
    expect(rolledRanges(container)).toEqual(["마법 공격력 70 증가 (50~65)"]);
});

it("shows complete scroll descriptions, metadata and decreases", () => {
    const { container, rerender } = render(
        <OptionRenderer
            options={[
                {
                    option_type: "인챈트 종류",
                    option_value: "잔허의",
                    option_sub_type: "접두",
                },
            ]}
        />
    );
    expect(container).toHaveTextContent("잔허의 (접두:랭크 7)");
    expect(container).toHaveTextContent("음악버프 효과 2 증가");
    expect(container).toHaveTextContent("인챈트 장비를 전용으로 만듦");
    rerender(
        <OptionRenderer
            options={[
                {
                    option_type: "인챈트",
                    option_value: "햄스터헌터",
                    option_desc: "최대대미지 12 감소",
                },
            ]}
        />
    );
    expect(rolledRanges(container)).toEqual(["최대대미지 12 감소 (10~12)"]);
});

it("does not fabricate comparisons for missing and ambiguous names", () => {
    const { container } = render(
        <OptionRenderer
            options={[
                {
                    option_type: "인챈트",
                    option_value: "스네이크",
                    option_desc: "최대대미지 1 증가",
                },
                { option_type: "인챈트 종류", option_value: "모르는 이름" },
            ]}
        />
    );
    expect(container).toHaveTextContent("최대대미지 1 증가");
    expect(
        screen.getByText("인챈트 기준 정보를 확인할 수 없습니다.")
    ).toBeInTheDocument();
    expect(rolledRanges(container)).toEqual([]);
});

it("shows relic enchant scrolls as relics with their activation condition and fixed effects", () => {
    const { container } = render(
        <OptionRenderer
            options={[
                {
                    option_type: "인챈트 종류",
                    option_value: "편린",
                    option_sub_type: "접미",
                },
            ]}
        />
    );
    expect(container).toHaveTextContent("편린 (유물 접미");
    expect(container).toHaveTextContent(
        "활성화된 아르카나의 전용 옵션일 때 효과 발동"
    );
    expect(container).toHaveTextContent("마법 공격력 15 증가");
    expect(container).toHaveTextContent("최대 마나 20 증가");
    expect(container).not.toHaveTextContent("기준 정보를 확인할 수 없습니다");
});

it("renders source formatting as text, retains fixed zero, and handles missing descriptions", () => {
    const record = {
        id: 1,
        names: ["테스트"],
        usage: 0,
        rank: "F",
        description:
            '체력 0 증가\\n<img src=x onerror="alert(1)">\\n알 수 없는 효과',
    };
    const lookup = jest
        .mocked(reference.findEnchantReference)
        .mockReturnValue(record);
    const { container, rerender } = render(
        <OptionRenderer
            options={[{ option_type: "인챈트 종류", option_value: "테스트" }]}
        />
    );
    expect(container).toHaveTextContent("체력 0 증가");
    expect(container).toHaveTextContent('<img src=x onerror="alert(1)">');
    expect(container.querySelector("img")).toBeNull();
    expect(container).not.toHaveTextContent(/undefined|null/);
    lookup.mockReturnValue({ ...record, description: "" });
    rerender(
        <OptionRenderer
            options={[{ option_type: "인챈트 종류", option_value: "테스트" }]}
        />
    );
    expect(container).toHaveTextContent("효과 설명을 확인할 수 없습니다.");
});
