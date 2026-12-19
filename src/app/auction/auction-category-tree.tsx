import { useRef, useState } from "react";

import { categories } from "@/constant/categories";
import { categoryGroups } from "@/constant/category-groups";

const ALL = categories[0];
const ITEM =
    "block min-h-8 rounded-lg w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-700";
const CURRENT = "bg-teal-100 font-bold text-teal-800";
const IDLE = "hover:bg-teal-50 hover:text-teal-800";

type Props = {
    selected: string;
    onSelect: (category: string) => void;
};

function CategoryGroup({
    name,
    list,
    open,
    selected,
    onToggle,
    onSelect,
}: Props & {
    name: string;
    list: string[];
    open: boolean;
    onToggle: () => void;
}) {
    return (
        <li>
            <button
                type="button"
                aria-expanded={open}
                className={`${ITEM} ${IDLE} px-2 pl-4 ${open ? "font-bold" : ""}`}
                onClick={onToggle}
            >
                <span aria-hidden="true">{open ? "－" : "＋"}</span> {name}
            </button>
            {open && (
                <ul aria-label={name}>
                    {list.map(category => (
                        <li key={category}>
                            <button
                                type="button"
                                aria-current={category === selected}
                                className={`${ITEM} pl-9 ${category === selected ? CURRENT : IDLE}`}
                                onClick={() => onSelect(category)}
                            >
                                {category}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </li>
    );
}

/** The in-game category tree; collapsed behind one button below 768px. */
export function AuctionCategoryTree({ selected, onSelect }: Props) {
    const [expanded, setExpanded] = useState(false);
    const disclosureRef = useRef<HTMLButtonElement>(null);
    // A manual toggle holds until another category is selected.
    const [toggled, setToggled] = useState({ selected, group: "" });
    if (toggled.selected !== selected) setToggled({ selected, group: "" });
    const parent = categoryGroups.find(([, list]) =>
        list.includes(selected)
    )?.[0];
    const openGroup = toggled.group || `+${parent}`;
    const select = (category: string) => {
        onSelect(category);
        setExpanded(false);
        // Below 768px the list closes under the focus; above, the disclosure is hidden and keeps none.
        if (expanded) disclosureRef.current?.focus();
    };
    return (
        <nav
            aria-label="카테고리"
            className="relative rounded-2xl border border-slate-200"
        >
            <button
                ref={disclosureRef}
                type="button"
                className="flex min-h-11 w-full cursor-pointer items-center justify-between border-b border-base-content/20 bg-slate-100 text-sm text-slate-600 px-4 md:hidden"
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
            >
                카테고리: {selected}
                <span aria-hidden="true">{expanded ? "▲" : "▼"}</span>
            </button>
            <h2 className="hidden rounded-t-xl min-h-9 items-center justify-center border-b border-base-content/20 bg-slate-100 text-sm text-slate-600 md:flex">
                카테고리
            </h2>
            <ul
                className={`max-h-[34rem] overflow-y-auto p-2 md:absolute md:inset-x-0 md:top-9 md:bottom-0 md:block md:max-h-none ${expanded ? "" : "hidden"}`}
            >
                <li>
                    <button
                        type="button"
                        aria-current={selected === ALL}
                        className={`${ITEM} px-2 ${selected === ALL ? CURRENT : IDLE}`}
                        onClick={() => select(ALL)}
                    >
                        전체
                    </button>
                </li>
                {categoryGroups.map(([name, list]) => (
                    <CategoryGroup
                        key={name}
                        {...{ name, list, selected }}
                        open={openGroup === `+${name}`}
                        onToggle={() =>
                            setToggled({
                                selected,
                                group:
                                    openGroup === `+${name}` ? "-" : `+${name}`,
                            })
                        }
                        onSelect={select}
                    />
                ))}
            </ul>
        </nav>
    );
}
