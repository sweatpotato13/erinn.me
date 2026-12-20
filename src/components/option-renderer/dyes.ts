import type { ItemOption } from "@/types/item-option";

export interface DyePart {
    name: string;
    /** Absent for glitter dyes, which only have a label. */
    rgb?: string[];
    label?: string;
}

export function parseDye(o: ItemOption): DyePart[] {
    const name = o.option_sub_type ?? "색상";
    const rgb = o.option_value?.split(",").map(v => v.trim());
    if (rgb?.length === 3) return [{ name, rgb }];
    const label = o.option_value || o.option_desc;
    return label ? [{ name, label }] : [];
}
