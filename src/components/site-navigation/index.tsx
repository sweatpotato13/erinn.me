"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import {
    FEATURE_GROUP_ICONS,
    FEATURE_GROUPS,
    FEATURE_LINKS,
    featureGroupTone,
} from "@/lib/feature-links";

type FeatureLink = (typeof FEATURE_LINKS)[number];

function SiteNavigation() {
    const pathname = usePathname();
    const activeUrl = FEATURE_LINKS.filter(
        link => pathname === link.url || pathname.startsWith(`${link.url}/`)
    ).sort((a, b) => b.url.length - a.url.length)[0]?.url;
    const activeGroup = FEATURE_LINKS.find(
        link => link.url === activeUrl
    )?.group;
    const sheet = useRef<HTMLDialogElement>(null);
    const opener = useRef<HTMLButtonElement | null>(null);
    const [openGroup, setOpenGroup] = useState<string>();
    useEffect(() => {
        if (!openGroup) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = previous;
        };
    }, [openGroup]);
    const close = () => sheet.current?.close();
    const item = (link: FeatureLink) => {
        const Icon = link.icon;
        const current = activeUrl === link.url;
        return (
            <li key={link.url}>
                <Link
                    href={link.url}
                    aria-current={current ? "page" : undefined}
                    onClick={close}
                    className={`flex min-h-11 items-center gap-3 rounded-lg px-2 py-2 text-sm ${current ? "bg-base-200 font-bold" : "hover:bg-base-200"}`}
                >
                    <span
                        aria-hidden
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${featureGroupTone(link.group)}`}
                    >
                        <Icon className="h-4 w-4" />
                    </span>
                    {link.label}
                </Link>
            </li>
        );
    };
    return (
        <>
            <header className="fixed top-0 left-0 z-50 flex h-[calc(4rem+env(safe-area-inset-top))] w-full items-center border-b border-base-200 bg-base-100 px-3 pt-[env(safe-area-inset-top)]">
                <Link href="/" className="btn btn-ghost text-xl normal-case">
                    Erinn.me
                </Link>
            </header>
            <nav
                aria-label="카테고리 탐색"
                className="fixed top-[calc(4rem+env(safe-area-inset-top))] bottom-0 left-0 z-40 hidden w-(--app-sidebar) overflow-y-auto overscroll-contain border-r border-base-200 bg-base-100 p-3 xl:block"
            >
                {FEATURE_GROUPS.map(group => (
                    <section key={group} className="mb-4">
                        <h2 className="px-2 pb-1 text-xs font-bold text-base-content/60">
                            {group}
                        </h2>
                        <ul>
                            {FEATURE_LINKS.filter(
                                link => link.group === group
                            ).map(item)}
                        </ul>
                    </section>
                ))}
            </nav>
            <nav
                aria-label="분류 메뉴"
                className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-base-300 bg-base-100 pb-[env(safe-area-inset-bottom)] xl:hidden"
            >
                {/* 문의하기 stays in the footer on small screens. */}
                {FEATURE_GROUPS.filter(group => group !== "도움").map(group => {
                    const Icon = FEATURE_GROUP_ICONS[group];
                    const here = group === activeGroup;
                    return (
                        <button
                            key={group}
                            type="button"
                            aria-haspopup="dialog"
                            aria-controls="group-menu"
                            aria-expanded={openGroup === group}
                            aria-current={here ? "true" : undefined}
                            onClick={e => {
                                opener.current = e.currentTarget;
                                setOpenGroup(group);
                                sheet.current?.showModal();
                            }}
                            className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] ${here ? "font-bold text-base-content" : "text-base-content/70"}`}
                        >
                            <span
                                aria-hidden
                                className={`flex h-7 w-12 items-center justify-center rounded-full ${here ? "bg-primary text-primary-content" : ""}`}
                            >
                                <Icon className="h-5 w-5" />
                            </span>
                            {group}
                        </button>
                    );
                })}
            </nav>
            <dialog
                id="group-menu"
                ref={sheet}
                aria-labelledby="group-menu-title"
                className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[80dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-2xl bg-base-100 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-base-content shadow-2xl backdrop:bg-black/40"
                onClose={() => {
                    setOpenGroup(undefined);
                    opener.current?.focus();
                }}
                onClick={e => {
                    if (e.target !== sheet.current) return;
                    const r = sheet.current.getBoundingClientRect();
                    if (
                        e.clientX < r.left ||
                        e.clientX > r.right ||
                        e.clientY < r.top ||
                        e.clientY > r.bottom
                    )
                        close();
                }}
            >
                <div className="mb-2 flex items-center justify-between">
                    <h2 id="group-menu-title" className="px-2 font-bold">
                        {openGroup}
                    </h2>
                    <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={close}
                    >
                        메뉴 닫기
                    </button>
                </div>
                <ul>
                    {FEATURE_LINKS.filter(link => link.group === openGroup).map(
                        item
                    )}
                </ul>
            </dialog>
        </>
    );
}

export default SiteNavigation;
