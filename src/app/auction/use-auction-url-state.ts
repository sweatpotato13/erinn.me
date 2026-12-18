"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import {
    type AuctionOptionFilters,
    AuctionOptionFiltersSchema,
} from "@/lib/auction-options";
import {
    type AuctionUrlSearch,
    DEFAULT_AUCTION_CATEGORY,
    getAuctionShareTarget,
    parseAuctionSearchParams,
    setAuctionSearchUrl,
} from "@/lib/auction-url";

export {
    type AuctionUrlSearch,
    parseAuctionSearchParams,
    setAuctionSearchUrl,
} from "@/lib/auction-url";

export type AuctionUrlFeedback = {
    message: string;
    kind: "success" | "info" | "error";
    toast?: boolean;
};

async function copyUrl(url: string) {
    if (!navigator.clipboard) throw new Error("Clipboard is unavailable");
    await navigator.clipboard.writeText(url);
}

function useTransientFeedback() {
    const [feedback, setFeedback] = useState<AuctionUrlFeedback | null>(null);
    useEffect(() => {
        if (!feedback) return;
        const timer = setTimeout(() => setFeedback(null), 3000);
        return () => clearTimeout(timer);
    }, [feedback]);
    return { feedback, setFeedback };
}

function useUrlRestoration(
    paramsKey: string,
    onRestore: (search: AuctionUrlSearch | null) => void,
    setFeedback: (feedback: AuctionUrlFeedback) => void
) {
    const restoreRef = useRef(onRestore);
    const restoredKeyRef = useRef<string | null>(null);
    const timerRef = useRef<number | undefined>(undefined);
    useEffect(() => {
        restoreRef.current = onRestore;
    }, [onRestore]);
    useEffect(() => {
        const parsed = parseAuctionSearchParams(new URLSearchParams(paramsKey));
        if (parsed.invalid) {
            setFeedback({
                message:
                    parsed.filterError ??
                    "유효하지 않은 검색 링크의 일부 조건을 기본값으로 복원했습니다.",
                kind: "error",
            });
        }
        const normalizedKey = parsed.normalized.toString();
        if (normalizedKey !== paramsKey) {
            const url = new URL(window.location.href);
            url.search = normalizedKey;
            window.history.replaceState(null, "", url);
            return;
        }
        if (restoredKeyRef.current === paramsKey) return;
        const timer = (timerRef.current = window.setTimeout(() => {
            if (
                new URLSearchParams(window.location.search).toString() !==
                paramsKey
            ) {
                return;
            }
            restoredKeyRef.current = paramsKey;
            restoreRef.current(parsed.search);
        }));
        return () => window.clearTimeout(timer);
    }, [paramsKey, setFeedback]);
    /** Restores the current URL now, in place of a restore still waiting for it. */
    return (search: AuctionUrlSearch | null) => {
        window.clearTimeout(timerRef.current);
        restoredKeyRef.current = new URLSearchParams(
            window.location.search
        ).toString();
        restoreRef.current(search);
    };
}

export async function shareUrl(url: string): Promise<AuctionUrlFeedback> {
    if (typeof navigator.share !== "function") {
        await copyUrl(url);
        return { message: "검색 링크를 복사했습니다.", kind: "success" };
    }
    try {
        await navigator.share({ title: "Erinn.me 경매장 검색", url });
        return { message: "검색 링크를 공유했습니다.", kind: "success" };
    } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
            return { message: "공유를 취소했습니다.", kind: "info" };
        }
        await copyUrl(url);
        return { message: "검색 링크를 복사했습니다.", kind: "success" };
    }
}

export function useAuctionUrlState(
    onRestore: (search: AuctionUrlSearch | null) => void
) {
    const paramsKey = useSearchParams().toString();
    const { feedback, setFeedback } = useTransientFeedback();
    const [sharing, setSharing] = useState(false);
    const restoreNow = useUrlRestoration(paramsKey, onRestore, setFeedback);
    const navigate = (next: ReturnType<typeof setAuctionSearchUrl>) => {
        // Compared as parameters: a link may encode the same search differently.
        if (
            next.url.searchParams.toString() ===
            new URLSearchParams(window.location.search).toString()
        ) {
            restoreNow(next.search);
            return;
        }
        window.history.pushState(null, "", next.url);
    };
    const commit = (
        itemName: string,
        category: string,
        optionFilters: AuctionOptionFilters
    ) => {
        const filters = AuctionOptionFiltersSchema.safeParse(optionFilters);
        if (!filters.success) {
            setFeedback({
                message: filters.error.issues[0].message,
                kind: "error",
                toast: true,
            });
            return;
        }
        const next = setAuctionSearchUrl(new URL(window.location.href), {
            itemName,
            category,
            optionFilters,
        });
        if (!next.search) {
            setFeedback({
                message: "아이템명 또는 카테고리를 선택해주세요.",
                kind: "error",
            });
        } else if (next.invalid) {
            setFeedback({
                message:
                    next.filterError ??
                    "유효하지 않은 검색 조건을 기본값으로 복원했습니다.",
                kind: "error",
            });
        }
        navigate(next);
    };
    const reset = () =>
        navigate(
            setAuctionSearchUrl(new URL(window.location.href), {
                itemName: "",
                category: DEFAULT_AUCTION_CATEGORY,
                optionFilters: {},
            })
        );

    const parsed = parseAuctionSearchParams(new URLSearchParams(paramsKey));
    const canShare =
        !!parsed.search && parsed.normalized.toString() === paramsKey;
    const share = async () => {
        if (!canShare || sharing) return;
        setSharing(true);
        try {
            setFeedback(
                await shareUrl(
                    getAuctionShareTarget(
                        new URL(window.location.href),
                        parsed.search!
                    ).href
                )
            );
        } catch {
            setFeedback({
                message: "검색 링크를 공유하거나 복사하지 못했습니다.",
                kind: "error",
            });
        } finally {
            setSharing(false);
        }
    };

    return {
        canShare,
        commit,
        feedback,
        notify: setFeedback,
        reset,
        search: parsed.search,
        share,
        sharing,
    };
}
