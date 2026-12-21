import { act, render, renderHook, screen } from "@testing-library/react";

import { useCraftingPlan } from "@/app/tools/crafting/crafting-hooks";
import {
    PriceEditor,
    Quantity,
    ShoppingRow,
} from "@/app/tools/crafting/crafting-ui";
import {
    calculateCrafting,
    type CraftingReferenceData,
    prepareCraftingReference,
} from "@/lib/crafting";
import {
    buildCraftingHandoff,
    buildCraftingShare,
    CRAFTING_STORAGE_KEY,
    emptyCraftingPlan,
    serializeCraftingStorage,
} from "@/lib/crafting-state";

const data = prepareCraftingReference({
    version: "test",
    sourceVersion: 1,
    ruleVersion: "test",
    collectedAt: "2026-09-10T00:00:00Z",
    items: [{ id: 1, name: "재료", searchable: true, ambiguous: false }],
    recipes: [],
} satisfies CraftingReferenceData);
beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, "", "/tools/crafting");
});

test("temporary shares and barter imports never reapply saved inventory or overwrite it", () => {
    const saved = { ...emptyCraftingPlan(data), owned: { 1: "4" } };
    const raw = serializeCraftingStorage(saved);
    localStorage.setItem(CRAFTING_STORAGE_KEY, raw);
    window.history.replaceState(
        null,
        "",
        buildCraftingHandoff([{ itemId: 1, count: 6 }], 1)
    );
    const { result } = renderHook(() => useCraftingPlan(data));
    expect(result.current.plan).not.toHaveProperty("owned");
    expect(result.current.plan.targets[0].count).toBe("6");
    act(() => result.current.update(p => ({ ...p, prices: { 1: "10" } })));
    expect(localStorage.getItem(CRAFTING_STORAGE_KEY)).toBe(raw);
    act(() => result.current.adopt(data));
    expect(result.current.temporary).toBe(false);
    expect(
        JSON.parse(localStorage.getItem(CRAFTING_STORAGE_KEY)!).owned
    ).toBeUndefined();
});

test("corruption and unavailable storage preserve user input and the original saved bytes", () => {
    localStorage.setItem(CRAFTING_STORAGE_KEY, "broken");
    const { result } = renderHook(() => useCraftingPlan(data));
    expect(result.current.backup).toBe("broken");
    act(() => result.current.update(p => ({ ...p, prices: { 1: "20" } })));
    expect(result.current.plan.prices[1]).toBe("20");
    expect(localStorage.getItem(CRAFTING_STORAGE_KEY)).toBe("broken");
    const set = jest
        .spyOn(Storage.prototype, "setItem")
        .mockImplementation(() => {
            throw new Error("quota");
        });
    act(() => result.current.adopt(data));
    expect(result.current.notice).toContain("저장하지 못했습니다");
    expect(result.current.plan.prices[1]).toBe("20");
    set.mockRestore();
});

test("history restores the original local plan after an isolated shared draft", () => {
    const saved = { ...emptyCraftingPlan(data), prices: { 1: "50" } };
    localStorage.setItem(CRAFTING_STORAGE_KEY, serializeCraftingStorage(saved));
    window.history.replaceState(
        null,
        "",
        buildCraftingShare({ ...saved, prices: { 1: "10" } })
    );
    const { result } = renderHook(() => useCraftingPlan(data));
    expect(result.current.plan.prices[1]).toBe("10");
    act(() => result.current.openSaved());
    expect(result.current.plan.prices[1]).toBe("50");
    expect(result.current.temporary).toBe(false);
});

test("invalid price drafts remain editable without a NaN or unsafe summary amount", () => {
    const plan = {
        ...emptyCraftingPlan(data),
        targets: [{ itemId: 1, count: "1" }],
        prices: { 1: "abc" },
    };
    const node = calculateCrafting(plan, data).nodes[0];
    const { container, rerender } = render(
        <PriceEditor
            reference={data}
            node={node}
            plan={plan}
            update={jest.fn()}
        />
    );
    expect(container).not.toHaveTextContent("NaN");
    expect(screen.getByLabelText("재료 단가 (Gold)")).toHaveAttribute(
        "aria-invalid",
        "true"
    );
    rerender(
        <PriceEditor
            reference={data}
            node={node}
            plan={{ ...plan, prices: { 1: "0" } }}
            update={jest.fn()}
        />
    );
    expect(container).toHaveTextContent("재료 비용: 0 Gold");
});

test("restoring a plan immediately rejects callbacks from the previous plan", () => {
    const { result } = renderHook(() => useCraftingPlan(data));
    const staleUpdate = result.current.update;
    const saved = { ...emptyCraftingPlan(data), prices: { 1: "20" } };
    localStorage.setItem(CRAFTING_STORAGE_KEY, serializeCraftingStorage(saved));
    act(() => {
        result.current.openSaved();
        staleUpdate(p => ({ ...p, prices: { 1: "999" } }));
    });
    expect(result.current.plan.prices[1]).toBe("20");
    expect(
        JSON.parse(localStorage.getItem(CRAFTING_STORAGE_KEY)!).prices[1]
    ).toBe("20");
    act(() => result.current.update(p => ({ ...p, prices: { 1: "30" } })));
    expect(result.current.plan.prices[1]).toBe("30");
});

test.each([
    ["1", true, false],
    [String(Number.MAX_SAFE_INTEGER), false, true],
    ["abc", true, true],
])(
    "quantity %s disables decrement=%s and increment=%s",
    (value, decrementDisabled, incrementDisabled) => {
        render(
            <Quantity label="만들 수량" value={value} onChange={jest.fn()} />
        );
        expect(
            screen.getByRole("button", { name: "만들 수량 줄이기" })
        ).toHaveProperty("disabled", decrementDisabled);
        expect(
            screen.getByRole("button", { name: "만들 수량 늘리기" })
        ).toHaveProperty("disabled", incrementDisabled);
    }
);

test("a failed first lookup reaches the material price source", () => {
    const plan = {
        ...emptyCraftingPlan(data),
        targets: [{ itemId: 1, count: "1" }],
    };
    const node = calculateCrafting(plan, data).nodes[0];
    render(
        <ShoppingRow
            node={node}
            plan={plan}
            update={jest.fn()}
            reference={data}
            error="조회 실패. 다시 시도해 주세요."
            lookupDisabled={false}
            onLookup={jest.fn()}
        />
    );
    expect(screen.getByText("조회 실패. 다시 시도해 주세요.")).toBeVisible();
    expect(screen.getByText(/가격 기준/)).toHaveTextContent(
        "가격 기준: 조회 실패"
    );
});

test.each([
    [0, "매물 없음"],
    [2, "가격 확인 불가"],
] as const)(
    "reports the price source for %i observed items",
    (availableQuantity, status) => {
        const plan = {
            ...emptyCraftingPlan(data),
            targets: [{ itemId: 1, count: "1" }],
            quotes: {
                재료: {
                    minPrice: 1.5,
                    averagePrice: 2,
                    availableQuantity,
                    isComplete: true,
                    observedAt: "2026-09-10T00:00:00Z",
                },
            },
        };
        render(
            <PriceEditor
                reference={data}
                node={calculateCrafting(plan, data).nodes[0]}
                plan={plan}
                update={jest.fn()}
            />
        );
        expect(screen.getByText(/가격 기준/)).toHaveTextContent(status);
    }
);
