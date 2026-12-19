"use client";

import {
    type ReactNode,
    type RefObject,
    useEffect,
    useRef,
    useState,
} from "react";

import { describeAuctionOptionFilters } from "@/app/auction/auction-conditions";
import {
    BUTTON,
    FIELD,
    FRAME,
    SEARCH_BUTTON,
} from "@/app/auction/auction-styles";
import { AuctionWindow } from "@/app/auction/auction-window";
import {
    type AuctionFavorite,
    type FavoriteOperationResult,
    MAX_FAVORITE_NAME_LENGTH,
    prepareFavoriteSearch,
    type useAuctionFavorites,
} from "@/app/auction/use-auction-favorites";
import type { AuctionUrlSearch } from "@/app/auction/use-auction-url-state";

type Favorites = ReturnType<typeof useAuctionFavorites>;

function describeOptions(search: AuctionUrlSearch) {
    return describeAuctionOptionFilters(search.optionFilters).map(
        filter => filter.label
    );
}

function SearchFacts({ search }: { search: AuctionUrlSearch }) {
    const options = describeOptions(search);
    const facts: Array<[string, string[]]> = [
        ["검색어", [search.itemName || "없음"]],
        ["카테고리", [search.category]],
        ["세부 옵션", options.length ? options : ["없음"]],
    ];
    return (
        <dl className="space-y-3 break-words">
            {facts.map(([label, lines]) => (
                <div key={label}>
                    <dt className="text-sm text-base-content/70">{label}</dt>
                    {lines.map(line => (
                        <dd key={line}>{line}</dd>
                    ))}
                </div>
            ))}
        </dl>
    );
}

function NameField({
    value,
    onChange,
}: {
    value: string;
    onChange: (value: string) => void;
}) {
    return (
        <label className="block">
            <span className="mb-1 block text-sm">즐겨찾기 이름</span>
            <input
                autoFocus
                className={`${FIELD} w-full`}
                maxLength={MAX_FAVORITE_NAME_LENGTH}
                value={value}
                onChange={event => onChange(event.target.value)}
            />
        </label>
    );
}

function Feedback({ result }: { result: FavoriteOperationResult | null }) {
    if (!result) return null;
    const error = result.kind === "error";
    return (
        <p
            role={error ? "alert" : "status"}
            className={`my-2 text-sm ${error ? "text-error" : ""}`}
        >
            {result.message}
        </p>
    );
}

/** The user's own favourites, each searched with one press. */
export function FavoriteShortcuts({
    favorites,
    onSearch,
    onReview,
}: {
    favorites: AuctionFavorite[];
    onSearch: (search: AuctionUrlSearch) => void;
    /** Opens a favourite that holds conditions this version cannot search. */
    onReview: (name: string) => void;
}) {
    if (favorites.length === 0)
        return (
            <p className="p-4 text-center text-base-content/70">
                자주 찾는 검색을 즐겨찾기에 등록하면 여기에서 바로 찾을 수
                있습니다.
            </p>
        );
    return (
        <ul aria-label="즐겨찾기" className="space-y-1">
            {favorites.map(favorite => {
                const { search, unsupportedConditions } =
                    prepareFavoriteSearch(favorite);
                return (
                    <li key={favorite.name}>
                        <button
                            type="button"
                            className={`${BUTTON} w-full flex-col items-start py-2 text-left break-words`}
                            onClick={() =>
                                unsupportedConditions.length
                                    ? onReview(favorite.name)
                                    : onSearch(search)
                            }
                        >
                            {favorite.name}
                            <span className="text-sm opacity-70">
                                {[
                                    search.category,
                                    ...describeOptions(search),
                                ].join(" · ")}
                            </span>
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}

type WindowProps = {
    favorites: Favorites;
    onClose: () => void;
    triggerRef?: RefObject<HTMLElement | null>;
};

export function FavoriteRegisterWindow({
    favorites,
    search,
    onRegistered,
    onClose,
    triggerRef,
}: WindowProps & {
    search: AuctionUrlSearch | null;
    onRegistered: (result: FavoriteOperationResult) => void;
}) {
    const [name, setName] = useState(
        (search?.itemName || search?.category || "").slice(
            0,
            MAX_FAVORITE_NAME_LENGTH
        )
    );
    const [result, setResult] = useState<FavoriteOperationResult | null>(null);
    return (
        <AuctionWindow
            title="즐겨찾기 등록"
            onClose={onClose}
            triggerRef={triggerRef}
            footer={
                <>
                    <button
                        type="submit"
                        form="favorite-register"
                        className={`${BUTTON} min-w-28`}
                    >
                        확인
                    </button>
                    <button
                        type="button"
                        className={`${BUTTON} min-w-28`}
                        onClick={onClose}
                    >
                        취소
                    </button>
                </>
            }
        >
            <form
                id="favorite-register"
                onSubmit={event => {
                    event.preventDefault();
                    const added = favorites.add(name, search);
                    if (!added.success) return setResult(added);
                    onRegistered(added);
                    onClose();
                }}
            >
                <NameField value={name} onChange={setName} />
                <Feedback result={result} />
            </form>
            {search && (
                <div className={`mt-4 p-3 ${FRAME}`}>
                    <SearchFacts search={search} />
                </div>
            )}
            <p className="mt-3 text-sm text-base-content/70">
                이 브라우저에만 저장되며 다른 기기와 동기화되지 않습니다.
            </p>
        </AuctionWindow>
    );
}

function FavoriteDetail({
    favorite,
    favorites,
    onResult,
    onSearch,
    feedback,
}: {
    favorite: AuctionFavorite;
    favorites: Favorites;
    onResult: (result: FavoriteOperationResult) => void;
    onSearch: (search: AuctionUrlSearch) => void;
    feedback: ReactNode;
}) {
    const [newName, setNewName] = useState<string | null>(null);
    const { search, unsupportedConditions } = prepareFavoriteSearch(favorite);
    const rename = () => {
        const renamed = favorites.rename(favorite.name, newName!);
        onResult(renamed);
        if (renamed.success) setNewName(null);
    };
    return (
        <div className="flex min-w-0 flex-col gap-1">
            <div className={`mb-1 flex-1 p-3 ${FRAME}`}>
                {newName === null ? (
                    <h3 className="mb-3 font-bold break-words">
                        {favorite.name}
                    </h3>
                ) : (
                    <form
                        id="favorite-rename"
                        className="mb-3"
                        onSubmit={event => {
                            event.preventDefault();
                            rename();
                        }}
                    >
                        <NameField value={newName} onChange={setNewName} />
                    </form>
                )}
                {feedback}
                {unsupportedConditions.length > 0 && (
                    <div role="alert" className="mb-3 text-sm text-error">
                        <p>이제 검색할 수 없는 조건이 있습니다.</p>
                        <ul className="list-disc pl-5">
                            {unsupportedConditions.map(condition => (
                                <li key={condition}>{condition}</li>
                            ))}
                        </ul>
                    </div>
                )}
                <SearchFacts search={search} />
            </div>
            <button
                type="button"
                className={SEARCH_BUTTON}
                onClick={() => onSearch(search)}
            >
                {unsupportedConditions.length
                    ? "지원되는 조건으로 검색"
                    : "즐겨찾기 검색"}
            </button>
            {newName === null ? (
                <button
                    key="edit"
                    type="button"
                    className={BUTTON}
                    onClick={() => setNewName(favorite.name)}
                >
                    즐겨찾기 이름 변경
                </button>
            ) : (
                <button
                    key="save"
                    type="submit"
                    form="favorite-rename"
                    className={BUTTON}
                >
                    이 이름으로 변경
                </button>
            )}
            <button
                type="button"
                className={BUTTON}
                onClick={() => onResult(favorites.remove(favorite.name))}
            >
                즐겨찾기 삭제
            </button>
        </div>
    );
}

export function FavoriteManageWindow({
    favorites,
    initialName,
    onSearch,
    onClose,
    triggerRef,
}: WindowProps & {
    initialName?: string;
    onSearch: (search: AuctionUrlSearch) => void;
}) {
    const list = favorites.favorites;
    const [index, setIndex] = useState(() =>
        Math.max(
            0,
            list.findIndex(favorite => favorite.name === initialName)
        )
    );
    const [result, setResult] = useState<FavoriteOperationResult | null>(null);
    const selected = list[Math.min(index, list.length - 1)];
    const feedback = <Feedback result={result} />;
    const listRef = useRef<HTMLUListElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    // Renaming and deleting remount the detail, which drops the focus.
    const refocus = useRef(false);
    useEffect(() => {
        if (!refocus.current) return;
        refocus.current = false;
        (
            listRef.current?.querySelector<HTMLElement>("[aria-current]") ??
            closeRef.current
        )?.focus();
    });
    const onResult = (next: FavoriteOperationResult) => {
        refocus.current = next.success;
        setResult(next);
    };
    return (
        <AuctionWindow
            title="즐겨찾기 관리"
            size="max-w-3xl"
            onClose={onClose}
            triggerRef={triggerRef}
            footer={
                <button
                    ref={closeRef}
                    type="button"
                    className={`${BUTTON} min-w-28`}
                    onClick={onClose}
                >
                    닫기
                </button>
            }
        >
            {favorites.storageWarning && (
                <p role="alert" className="mb-3 text-sm text-error">
                    {favorites.storageWarning}
                </p>
            )}
            {selected ? (
                <div className="grid gap-3 sm:min-h-80 sm:grid-cols-2">
                    <ul
                        ref={listRef}
                        aria-label="즐겨찾기 목록"
                        className={`max-h-60 overflow-y-auto p-1 sm:max-h-[60dvh] ${FRAME}`}
                    >
                        {list.map((favorite, at) => (
                            <li key={favorite.name}>
                                <button
                                    type="button"
                                    aria-current={
                                        favorite === selected || undefined
                                    }
                                    className={`min-h-11 w-full cursor-pointer px-3 text-left break-words ${favorite === selected ? "bg-neutral text-neutral-content" : "hover:bg-base-200"}`}
                                    onClick={() => {
                                        setIndex(at);
                                        setResult(null);
                                    }}
                                >
                                    {favorite.name}
                                </button>
                            </li>
                        ))}
                    </ul>
                    <FavoriteDetail
                        key={selected.name}
                        favorite={selected}
                        favorites={favorites}
                        onResult={onResult}
                        onSearch={search => {
                            onSearch(search);
                            onClose();
                        }}
                        feedback={feedback}
                    />
                </div>
            ) : (
                <>
                    <p className="p-8 text-center">
                        등록한 즐겨찾기가 없습니다.
                    </p>
                    {feedback}
                </>
            )}
        </AuctionWindow>
    );
}
