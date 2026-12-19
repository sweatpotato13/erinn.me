import type { Metadata } from "next";
import Link from "next/link";

import {
    FEATURE_GROUPS,
    FEATURE_LINKS,
    featureGroupTone,
    SITE_DESCRIPTION,
} from "@/lib/feature-links";

export const metadata: Metadata = {
    alternates: { canonical: "/" },
};

export default function Page() {
    return (
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
            <h1 className="text-3xl font-bold text-slate-900">
                에린 생활 정보, 한곳에서
            </h1>
            <p className="mt-2 mb-10 text-slate-600">{SITE_DESCRIPTION}</p>
            {FEATURE_GROUPS.filter(group => group !== "도움").map(group => (
                <section key={group} className="mb-10" aria-label={group}>
                    <h2 className="mb-4 text-lg font-bold text-slate-900">
                        {group}
                    </h2>
                    <ul className="grid grid-cols-4 gap-x-2 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
                        {FEATURE_LINKS.filter(link => link.group === group).map(
                            link => {
                                const Icon = link.icon;
                                return (
                                    <li key={link.url}>
                                        <Link
                                            href={link.url}
                                            className="group flex flex-col items-center gap-2 rounded-2xl p-1 text-center sm:p-3 sm:hover:bg-slate-50"
                                        >
                                            <span
                                                aria-hidden
                                                className={`flex h-16 w-16 items-center justify-center rounded-2xl shadow-sm transition-transform group-hover:scale-105 motion-reduce:transition-none ${featureGroupTone(group)}`}
                                            >
                                                <Icon
                                                    className="h-7 w-7"
                                                    strokeWidth={1.75}
                                                />
                                            </span>
                                            <h3 className="text-xs leading-tight font-medium text-slate-800 sm:text-sm sm:font-semibold">
                                                {link.label}
                                            </h3>
                                            {/* Too long for four tiles a row; screen readers still get it. */}
                                            <p className="sr-only text-xs text-slate-500 sm:not-sr-only">
                                                {link.description}
                                            </p>
                                        </Link>
                                    </li>
                                );
                            }
                        )}
                    </ul>
                </section>
            ))}
        </div>
    );
}
