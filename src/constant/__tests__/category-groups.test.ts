import { categories } from "../categories";
import { categoryGroups } from "../category-groups";

it("places every auction category except the catch-all in exactly one group", () => {
    const grouped = categoryGroups.flatMap(([, names]) => names);
    expect([...grouped].sort()).toEqual(
        categories.filter(name => name !== "모든 카테고리").sort()
    );
    expect(grouped).toHaveLength(79);
});
