import { type ReactNode, useEffect, useState } from "react";

import type { ItemOption } from "@/types/item-option";

import {
    buildSections,
    type DyePart,
    isCondensable,
    type Line,
    type Section,
    type Tone,
} from "./sections";

// Sampled from the official tooltip screenshot (RE:view step2, 2024-12-19):
// https://mabinogi.nexon.com/page/news/notice_view.asp?id=4892454
const TONES: Record<Tone, string> = {
    white: "text-white",
    blue: "text-[#4f9efc]",
    red: "text-[#f16263]",
    pink: "text-[#e74792]",
    range: "text-[#beccfe]",
    yellow: "text-[#fffc9d]",
    gray: "text-[#9a9a9a]",
};
const MARKS = {
    dot: "pl-2.5 before:absolute before:left-0 before:content-['·']",
    sub: "pl-[26px] before:absolute before:left-2 before:content-['└']",
};

function TooltipLine({ line, compact }: { line: Line; compact: boolean }) {
    // As in the client, the compact view drops conditions, ranges and sub-lines.
    if (compact && line.mark === "sub") return null;
    const parts: Line["parts"] =
        compact && line.compactText
            ? [[line.compactText, line.parts[0][1]]]
            : line.parts;
    return (
        <li
            className={`relative break-keep [overflow-wrap:anywhere] ${line.gap ? "not-first:mt-2.5" : ""} ${TONES[line.parts[0][1]]} ${line.mark ? MARKS[line.mark] : ""}`}
        >
            {parts.map(([text, tone], index) => (
                <span key={index} className={TONES[tone]}>
                    {text}
                </span>
            ))}
        </li>
    );
}

function DyeLine({ dye: { name, rgb, label } }: { dye: DyePart }) {
    return (
        <li className="grid grid-cols-[18px_1fr_52px_52px_52px] items-center">
            <span
                aria-hidden
                className="h-2.5 w-2.5 border border-white/25 bg-linear-135 from-[#f9d] via-[#9df] to-[#fd9]"
                style={
                    rgb && {
                        backgroundColor: `rgb(${rgb.join(",")})`,
                        backgroundImage: "none",
                    }
                }
            />
            <span>{name}</span>
            {rgb ? (
                rgb.map((value, index) => (
                    <span key={index}>
                        {"RGB"[index]}:{value}
                    </span>
                ))
            ) : (
                <span className="col-span-3">{label}</span>
            )}
        </li>
    );
}

function Frame({ section, compact }: { section: Section; compact: boolean }) {
    return (
        <div
            role="group"
            aria-label={section.title}
            className="relative mt-[15px] rounded-[3px] border border-[#717273] px-2 pt-3 pb-2"
        >
            <div
                aria-hidden
                className="absolute -top-[10px] left-1.5 bg-black px-1 text-[#ff6a00]"
            >
                {section.title}
            </div>
            <ul>
                {section.lines.map((line, index) => (
                    <TooltipLine key={index} line={line} compact={compact} />
                ))}
                {section.dyes?.map((dye, index) => (
                    <DyeLine key={index} dye={dye} />
                ))}
            </ul>
        </div>
    );
}

interface OptionRendererProps {
    options: ItemOption[];
    /** Offers the client's compact/detailed switch, also bound to Alt. */
    switchable?: boolean;
    /** Shown below the frames. */
    children?: ReactNode;
}

/** Shows auction options the way the in-game item tooltip does. */
function OptionRenderer({
    options,
    switchable = false,
    children,
}: OptionRendererProps) {
    const [compact, setCompact] = useState(false);
    const sections = buildSections(options);
    // Plain items read the same either way, so the client offers no switch.
    const hasSwitch =
        switchable &&
        sections.some(section => section.lines.some(isCondensable));
    useEffect(() => {
        if (!hasSwitch) return;
        const switchOnAlt = (event: KeyboardEvent) => {
            if (event.key !== "Alt" || event.repeat) return;
            event.preventDefault();
            setCompact(value => !value);
        };
        document.addEventListener("keydown", switchOnAlt);
        return () => document.removeEventListener("keydown", switchOnAlt);
    }, [hasSwitch]);
    return (
        <div className="flow-root bg-[#0a0f13] text-[13px] leading-[18px] text-white">
            <div className="px-[7px] pb-2.5">
                {sections.map(section => (
                    <Frame
                        key={section.title}
                        section={section}
                        compact={compact}
                    />
                ))}
                {children}
            </div>
            {hasSwitch && (
                <button
                    type="button"
                    className="sticky bottom-0 w-full cursor-pointer bg-black py-2 hover:text-[#ff6a00]"
                    onClick={() => setCompact(value => !value)}
                >
                    {compact ? "상세히 보기(Alt)" : "간략히 보기(Alt)"}
                </button>
            )}
        </div>
    );
}

export default OptionRenderer;
