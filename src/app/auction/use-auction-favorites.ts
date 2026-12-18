"use client";

import { useEffect, useRef, useState } from "react";

import {
    type AuctionUrlSearch,
    parseAuctionSearchParams,
} from "@/app/auction/use-auction-url-state";
import { categories } from "@/constant/categories";
import {
    type AuctionOptionFilters,
    AuctionOptionFiltersSchema,
    normalizeOptionText,
} from "@/lib/auction-options";

export const FAVORITES_KEY = "auctionFavorites";
/** Read once to fill `FAVORITES_KEY`, and never changed. */
const OLD_PRESETS_KEY = "auctionOptionPresets";
const OLD_FAVORITES_KEY = "favorites";
export const MAX_FAVORITES = 40;
export const MAX_FAVORITE_NAME_LENGTH = 50;

export type AuctionFavorite = {
    name: string;
    itemName: string;
    category: string;
    optionFilters: Record<string, unknown>;
};

export type FavoriteOperationResult = {
    success: boolean;
    kind: "success" | "warning" | "error";
    message: string;
};

const FILTER_LABELS = {
    enchantName: "인챈트",
    reforge: "세공",
    reforges: "세공",
    enchantPrefix: "접두 인챈트",
    enchantSuffix: "접미 인챈트",
    echostone: "에코스톤",
    murias: "무리아스 유물",
    totem: "토템",
    erg: "에르그",
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === "object" && !Array.isArray(value);
}

function normalizeFavoriteName(name: string) {
    return normalizeOptionText(name);
}

function parseBaseSearch(itemName: string, category: string) {
    const params = new URLSearchParams();
    if (itemName.trim()) params.set("q", itemName);
    if (category !== categories[0]) params.set("category", category);
    const parsed = parseAuctionSearchParams(params);
    return parsed.invalid ? null : parsed.search;
}

export function parseStoredFavorites(value: string | null) {
    if (!value)
        return { favorites: [] as AuctionFavorite[], discardedCount: 0 };
    try {
        const parsed: unknown = JSON.parse(value);
        if (!Array.isArray(parsed)) {
            return { favorites: [] as AuctionFavorite[], discardedCount: 1 };
        }
        const favorites: AuctionFavorite[] = [];
        const names = new Set<string>();
        let discardedCount = 0;
        for (const item of parsed) {
            if (
                !isRecord(item) ||
                typeof item.name !== "string" ||
                typeof item.itemName !== "string" ||
                typeof item.category !== "string" ||
                !isRecord(item.optionFilters)
            ) {
                discardedCount++;
                continue;
            }
            const name = normalizeFavoriteName(item.name);
            const search = parseBaseSearch(item.itemName, item.category);
            if (
                !name ||
                name.length > MAX_FAVORITE_NAME_LENGTH ||
                !search ||
                names.has(name) ||
                favorites.length >= MAX_FAVORITES
            ) {
                discardedCount++;
                continue;
            }
            names.add(name);
            favorites.push({
                name,
                itemName: search.itemName,
                category: search.category,
                optionFilters: { ...item.optionFilters },
            });
        }
        return { favorites, discardedCount };
    } catch {
        return { favorites: [] as AuctionFavorite[], discardedCount: 1 };
    }
}

function parseOldFavorites(value: string | null) {
    try {
        const parsed: unknown = JSON.parse(value ?? "[]");
        if (!Array.isArray(parsed)) return [];
        return parsed.flatMap(item => {
            if (!isRecord(item) || typeof item.itemName !== "string") return [];
            const search =
                parseBaseSearch(item.itemName, String(item.category)) ??
                parseBaseSearch(item.itemName, categories[0]);
            return search ? [search] : [];
        });
    } catch {
        return [];
    }
}

function getFreeName(itemName: string, favorites: AuctionFavorite[]) {
    const base = normalizeFavoriteName(itemName);
    for (let number = 1; ; number++) {
        const suffix = number === 1 ? "" : ` ${number}`;
        const name = `${base.slice(0, MAX_FAVORITE_NAME_LENGTH - suffix.length).trim()}${suffix}`;
        if (favorites.every(favorite => favorite.name !== name)) return name;
    }
}

/** The earlier search presets, then the name-only favourites that add something. */
function mergeOldFavorites(
    storedPresets: string | null,
    storedFavorites: string | null
) {
    const { favorites, discardedCount } = parseStoredFavorites(storedPresets);
    for (const { itemName, category } of parseOldFavorites(storedFavorites)) {
        const known = favorites.some(
            favorite =>
                favorite.itemName === itemName &&
                favorite.category === category &&
                Object.keys(favorite.optionFilters).length === 0
        );
        if (!known)
            favorites.push({
                name: getFreeName(itemName || category, favorites),
                itemName,
                category,
                optionFilters: {},
            });
    }
    return { favorites, discardedCount };
}

export function prepareFavoriteSearch(favorite: AuctionFavorite) {
    const optionFilters: AuctionOptionFilters = {};
    const unsupportedConditions: string[] = [];
    const reforgeConflict =
        Object.hasOwn(favorite.optionFilters, "reforge") &&
        Object.hasOwn(favorite.optionFilters, "reforges");
    if (reforgeConflict)
        unsupportedConditions.push(
            "구형 세공 조건과 새 세공 조건이 함께 저장되어 있습니다."
        );
    for (const [key, value] of Object.entries(favorite.optionFilters)) {
        if (reforgeConflict && (key === "reforge" || key === "reforges"))
            continue;
        if (!Object.hasOwn(FILTER_LABELS, key)) {
            unsupportedConditions.push(`지원하지 않는 조건 (${key})`);
            continue;
        }
        const parsed = AuctionOptionFiltersSchema.safeParse({ [key]: value });
        if (parsed.success) Object.assign(optionFilters, parsed.data);
        else {
            unsupportedConditions.push(
                `${FILTER_LABELS[key as keyof typeof FILTER_LABELS]} (${key})`
            );
        }
    }
    const targetGroups = (["echostone", "murias", "totem"] as const).filter(
        key => optionFilters[key] !== undefined
    );
    if (targetGroups.length > 1) {
        for (const key of targetGroups) {
            delete optionFilters[key];
            unsupportedConditions.push(
                `${FILTER_LABELS[key]} (${key}): 다른 검색 대상 조건과 충돌하여 제외했습니다.`
            );
        }
    }
    const complete = AuctionOptionFiltersSchema.safeParse(optionFilters);
    if (!complete.success)
        unsupportedConditions.push(
            complete.error.issues[0]?.message ??
                "세부 옵션이 올바르지 않습니다."
        );
    return {
        search: {
            itemName: favorite.itemName,
            category: favorite.category,
            optionFilters: complete.success ? complete.data : {},
        } satisfies AuctionUrlSearch,
        unsupportedConditions,
    };
}

function validateName(name: string) {
    const normalized = normalizeFavoriteName(name);
    if (!normalized)
        return { name: normalized, error: "즐겨찾기 이름을 입력해주세요." };
    if (normalized.length > MAX_FAVORITE_NAME_LENGTH) {
        return {
            name: normalized,
            error: `즐겨찾기 이름은 ${MAX_FAVORITE_NAME_LENGTH}자 이하여야 합니다.`,
        };
    }
    return { name: normalized, error: null };
}

function result(action: string, persisted: boolean): FavoriteOperationResult {
    return persisted
        ? { success: true, kind: "success", message: `${action}했습니다.` }
        : {
              success: true,
              kind: "warning",
              message: `${action}했지만 브라우저 저장소를 사용할 수 없어 현재 페이지에서만 유지됩니다.`,
          };
}

export function useAuctionFavorites() {
    const [favorites, setFavorites] = useState<AuctionFavorite[]>([]);
    const [storageWarning, setStorageWarning] = useState<string | null>(null);
    // Set when the last save stayed in memory, so storage is older than this list.
    const unsaved = useRef(false);

    useEffect(() => {
        try {
            const stored = localStorage.getItem(FAVORITES_KEY);
            const { favorites, discardedCount } =
                stored === null
                    ? mergeOldFavorites(
                          localStorage.getItem(OLD_PRESETS_KEY),
                          localStorage.getItem(OLD_FAVORITES_KEY)
                      )
                    : parseStoredFavorites(stored);
            setFavorites(favorites);
            if (discardedCount > 0)
                setStorageWarning(
                    `읽을 수 없는 즐겨찾기 ${discardedCount}개를 제외했습니다.`
                );
            if (stored === null && favorites.length > 0)
                localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
        } catch {
            setStorageWarning(
                "브라우저 저장소를 사용할 수 없어 즐겨찾기를 현재 페이지에서만 관리합니다."
            );
        }
    }, []);

    // Another tab's save replaces this list, so the next save here builds on it.
    useEffect(() => {
        const sync = (event: StorageEvent) => {
            const ours = event.key === FAVORITES_KEY || event.key === null;
            if (ours && event.storageArea === localStorage)
                setFavorites(parseStoredFavorites(event.newValue).favorites);
        };
        window.addEventListener("storage", sync);
        return () => window.removeEventListener("storage", sync);
    }, []);

    // Builds each change on the stored list, which another tab may have saved since.
    const latest = () => {
        if (unsaved.current) return favorites;
        try {
            const stored = localStorage.getItem(FAVORITES_KEY);
            return stored === null
                ? favorites
                : parseStoredFavorites(stored).favorites;
        } catch {
            return favorites;
        }
    };

    const save = (next: AuctionFavorite[]) => {
        setFavorites(next);
        try {
            localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
            unsaved.current = false;
            setStorageWarning(null);
            return true;
        } catch {
            unsaved.current = true;
            setStorageWarning(
                "브라우저 저장소를 사용할 수 없어 변경 사항은 현재 페이지에서만 유지됩니다."
            );
            return false;
        }
    };

    const add = (
        rawName: string,
        activeSearch: AuctionUrlSearch | null
    ): FavoriteOperationResult => {
        const favorites = latest();
        if (!activeSearch) {
            return {
                success: false,
                kind: "error",
                message: "아이템 이름이나 카테고리를 먼저 정해주세요.",
            };
        }
        const { name, error } = validateName(rawName);
        if (error) return { success: false, kind: "error", message: error };
        if (favorites.some(favorite => favorite.name === name)) {
            return {
                success: false,
                kind: "error",
                message: "같은 이름의 즐겨찾기가 이미 있습니다.",
            };
        }
        if (favorites.length >= MAX_FAVORITES) {
            return {
                success: false,
                kind: "error",
                message: `즐겨찾기는 최대 ${MAX_FAVORITES}개까지 저장할 수 있습니다.`,
            };
        }
        const baseSearch = parseBaseSearch(
            activeSearch.itemName,
            activeSearch.category
        );
        const optionFilters = AuctionOptionFiltersSchema.safeParse(
            activeSearch.optionFilters
        );
        if (!baseSearch || !optionFilters.success) {
            return {
                success: false,
                kind: "error",
                message: "현재 검색 조건이 올바르지 않아 저장할 수 없습니다.",
            };
        }
        return result(
            "즐겨찾기를 저장",
            save([
                ...favorites,
                {
                    name,
                    itemName: baseSearch.itemName,
                    category: baseSearch.category,
                    optionFilters: { ...optionFilters.data },
                },
            ])
        );
    };

    const rename = (
        currentName: string,
        rawName: string
    ): FavoriteOperationResult => {
        const favorites = latest();
        const { name, error } = validateName(rawName);
        if (error) return { success: false, kind: "error", message: error };
        if (!favorites.some(favorite => favorite.name === currentName)) {
            return {
                success: false,
                kind: "error",
                message: "이름을 바꿀 즐겨찾기를 찾지 못했습니다.",
            };
        }
        if (
            name !== currentName &&
            favorites.some(favorite => favorite.name === name)
        ) {
            return {
                success: false,
                kind: "error",
                message: "같은 이름의 즐겨찾기가 이미 있습니다.",
            };
        }
        if (name === currentName) {
            return {
                success: true,
                kind: "success",
                message: "즐겨찾기 이름이 같습니다.",
            };
        }
        return result(
            "즐겨찾기 이름을 변경",
            save(
                favorites.map(favorite =>
                    favorite.name === currentName
                        ? { ...favorite, name }
                        : favorite
                )
            )
        );
    };

    const remove = (name: string): FavoriteOperationResult => {
        const favorites = latest();
        if (!favorites.some(favorite => favorite.name === name)) {
            return {
                success: false,
                kind: "error",
                message: "삭제할 즐겨찾기를 찾지 못했습니다.",
            };
        }
        return result(
            "즐겨찾기를 삭제",
            save(favorites.filter(favorite => favorite.name !== name))
        );
    };

    return { favorites, storageWarning, add, rename, remove };
}
