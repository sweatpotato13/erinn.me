import { Loader, Share2 } from "lucide-react";
import { type KeyboardEvent, useId, useRef } from "react";

import { BUTTON, FIELD, FRAME } from "@/app/auction/auction-styles";
import type { useAuctionSuggestions } from "@/app/auction/use-auction-suggestions";
import type { AuctionUrlFeedback } from "@/app/auction/use-auction-url-state";

type Suggestions = ReturnType<typeof useAuctionSuggestions>;
type SearchInputProps = {
    searchTerm: string;
    setSearchTerm: (value: string) => void;
    suggestions: Suggestions;
    /** Receives the name itself: `searchTerm` still holds the typed text here. */
    onSearch: (itemName: string) => void;
};

function moveActiveSuggestion(event: KeyboardEvent, model: Suggestions) {
    if (model.suggestions.length === 0) return;
    event.preventDefault();
    model.setIsVisible(true);
    const step = event.key === "ArrowDown" ? 1 : -1;
    model.setActiveIndex(index =>
        Math.max(-1, Math.min(index + step, model.suggestions.length - 1))
    );
}

/** Handles the suggestion list keys; a plain Enter falls through to the form. */
function handleSearchKey(event: KeyboardEvent, props: SearchInputProps) {
    const { suggestions: model } = props;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        moveActiveSuggestion(event, model);
    } else if (event.key === "Enter") {
        const chosen = model.isVisible && model.suggestions[model.activeIndex];
        if (!chosen) return;
        event.preventDefault();
        props.onSearch(chosen);
    } else if (event.key === "Escape") {
        if (model.isVisible) model.setIsVisible(false);
        else props.setSearchTerm("");
    }
}

function SuggestionList({
    id,
    model,
    onSearch,
}: {
    id: string;
    model: Suggestions;
    onSearch: (itemName: string) => void;
}) {
    return (
        <ul
            id={id}
            role="listbox"
            aria-label="아이템 이름 제안"
            className={`absolute inset-x-0 top-full z-40 max-h-72 overflow-y-auto bg-base-100 shadow-xl ${FRAME}`}
        >
            {model.suggestions.map((suggestion, index) => (
                <li
                    key={suggestion}
                    id={`${id}-${index}`}
                    ref={
                        index === model.activeIndex
                            ? model.activeSuggestionRef
                            : undefined
                    }
                    role="option"
                    aria-selected={index === model.activeIndex}
                    className={`cursor-pointer px-3 py-1.5 ${index === model.activeIndex ? "bg-teal-100 text-teal-800" : "hover:bg-base-200"}`}
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => {
                        // Leaves the input so a phone closes its keyboard.
                        model.inputRef.current?.blur();
                        onSearch(suggestion);
                    }}
                >
                    {suggestion}
                </li>
            ))}
        </ul>
    );
}

function SearchInput(props: SearchInputProps) {
    const { searchTerm, setSearchTerm, suggestions: model } = props;
    const id = useId();
    const composing = useRef(false);
    const open = model.isVisible && model.suggestions.length > 0;
    return (
        <div className="relative min-w-0">
            <label htmlFor={id} className="sr-only">
                아이템 이름
            </label>
            <input
                ref={model.inputRef}
                id={id}
                className={`${FIELD} w-full`}
                placeholder="아이템 이름을 입력하세요."
                autoComplete="off"
                enterKeyHint="search"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={open}
                aria-controls={`${id}-list`}
                aria-activedescendant={
                    open && model.activeIndex >= 0
                        ? `${id}-list-${model.activeIndex}`
                        : undefined
                }
                value={searchTerm}
                onChange={event => {
                    model.startTyping();
                    setSearchTerm(event.target.value);
                }}
                onCompositionStart={() => {
                    composing.current = true;
                }}
                onCompositionEnd={() => {
                    composing.current = false;
                }}
                onKeyDown={event => {
                    if (
                        composing.current ||
                        event.nativeEvent.isComposing ||
                        event.keyCode === 229
                    ) {
                        if (event.key === "Enter") event.preventDefault();
                        return;
                    }
                    handleSearchKey(event, props);
                }}
                onBlur={() => model.setIsVisible(false)}
            />
            {open && (
                <SuggestionList
                    id={`${id}-list`}
                    model={model}
                    onSearch={props.onSearch}
                />
            )}
        </div>
    );
}

type AuctionControlsProps = SearchInputProps & {
    loading: boolean;
    /** Price context shown under the input. */
    children?: React.ReactNode;
    onReset: () => void;
};

/** The search row: an item name, the search button, and what the search is worth. */
export function AuctionControls(props: AuctionControlsProps) {
    return (
        <form
            role="search"
            aria-label="경매장 검색"
            className="min-w-0"
            onSubmit={event => {
                event.preventDefault();
                props.onSearch(props.searchTerm);
            }}
        >
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-1">
                <SearchInput {...props} />
                <button
                    type="submit"
                    className={`${BUTTON} min-w-24 gap-1 border-teal-700 bg-teal-700 font-bold text-white hover:bg-teal-800 hover:text-white`}
                    aria-busy={props.loading}
                >
                    {props.loading && (
                        <Loader
                            className="h-4 w-4 animate-spin"
                            aria-hidden="true"
                        />
                    )}
                    찾기
                </button>
                <div className="flex min-h-10 min-w-0 flex-wrap items-center gap-x-4 px-1 text-sm">
                    {props.children}
                </div>
                <button
                    type="button"
                    className={BUTTON}
                    onClick={props.onReset}
                >
                    검색 초기화
                </button>
            </div>
        </form>
    );
}

/** The in-game "검색 옵션" box beside the search row. */
export function AuctionSearchOptions({
    exactNameOnly,
    onExactNameOnly,
    conditionCount,
    onOpenOptions,
    triggerRef,
}: {
    exactNameOnly: boolean;
    onExactNameOnly: (exactNameOnly: boolean) => void;
    conditionCount: number;
    onOpenOptions: () => void;
    triggerRef: React.RefObject<HTMLButtonElement | null>;
}) {
    return (
        <fieldset
            className={`flex min-w-0 items-center gap-3 bg-slate-50 px-3 pb-2 max-md:border-0 max-md:bg-white max-md:p-0 md:col-start-2 xl:col-start-3 ${FRAME}`}
        >
            <legend className="px-1 text-sm max-md:sr-only">검색 옵션</legend>
            <label className="flex min-h-10 cursor-pointer items-center gap-2 whitespace-nowrap">
                <input
                    type="checkbox"
                    className="h-5 w-5"
                    checked={exactNameOnly}
                    onChange={event => onExactNameOnly(event.target.checked)}
                />
                이름 일치
            </label>
            <button
                ref={triggerRef}
                type="button"
                className={`${BUTTON} flex-1 px-2`}
                onClick={onOpenOptions}
            >
                세부 옵션 검색{conditionCount > 0 && ` (${conditionCount})`}
            </button>
        </fieldset>
    );
}

export function AuctionShareButton({
    canShare,
    sharing,
    onShare,
}: {
    canShare: boolean;
    sharing: boolean;
    onShare: () => void;
}) {
    return (
        <button
            type="button"
            className={`${BUTTON} min-h-9 gap-1 text-sm`}
            disabled={!canShare || sharing}
            onClick={onShare}
        >
            {sharing ? (
                <Loader className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
                <Share2 className="h-4 w-4" aria-hidden="true" />
            )}
            {sharing ? "공유 중" : "검색 공유"}
        </button>
    );
}

export function AuctionFeedback({
    feedback,
}: {
    feedback: AuctionUrlFeedback | null;
}) {
    if (!feedback) return null;
    const kindClass =
        feedback.kind === "error"
            ? "alert-error"
            : feedback.kind === "success"
              ? "alert-success"
              : "alert-info";
    return (
        <div
            className={`alert ${kindClass} ${feedback.toast ? "fixed top-4 right-4 z-50 w-auto max-w-[calc(100vw-2rem)] shadow-lg" : "m-2 mt-0 md:m-3 md:mt-0"}`}
            role={feedback.kind === "error" ? "alert" : "status"}
            aria-live={feedback.kind === "error" ? undefined : "polite"}
        >
            <span>{feedback.message}</span>
        </div>
    );
}
