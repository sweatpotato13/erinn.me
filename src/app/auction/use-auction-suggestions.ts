import type { RefObject } from "react";
import { useEffect, useRef, useState } from "react";

/**
 * Fetches auction suggestions for a search term.
 *
 * @param searchTerm - The term used to search for suggestions
 * @param signal - The signal used to cancel the request
 * @returns The matching suggestion strings, or an empty array when none are available
 */
async function fetchSuggestions(searchTerm: string, signal: AbortSignal) {
    const response = await fetch(
        `/api/suggest?q=${encodeURIComponent(searchTerm)}`,
        { signal }
    );
    if (!response.ok) throw new Error("Suggestion request failed");
    const data = await response.json();
    return (data.suggestions ?? []) as string[];
}

/**
 * Scrolls the active suggestion into the nearest visible position when its index changes.
 *
 * @param activeIndex - The index of the suggestion to bring into view
 */
function useActiveSuggestionScroll(
    activeIndex: number,
    activeSuggestionRef: RefObject<HTMLLIElement | null>
) {
    useEffect(() => {
        activeSuggestionRef.current?.scrollIntoView?.({
            block: "nearest",
            behavior: "smooth",
        });
    }, [activeIndex, activeSuggestionRef]);
}

/**
 * Manages auction suggestions and the active selection for a search term.
 *
 * @param searchTerm - The current auction search input
 * @returns The suggestions, active suggestion index, visibility state, and their setters
 */
export function useAuctionSuggestions(searchTerm: string) {
    // Names belong to the term they were fetched for, so older ones never show for newer text.
    const [fetched, setFetched] = useState({ term: "", names: [] as string[] });
    const suggestions = fetched.term === searchTerm ? fetched.names : [];
    const [activeIndex, setActiveIndex] = useState(-1);
    const [isVisible, setIsVisible] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const activeSuggestionRef = useRef<HTMLLIElement>(null);
    // Only typing opens the list: a chosen or restored name must not reopen it.
    const typingRef = useRef(false);

    useEffect(() => {
        if (searchTerm.length < 2) {
            setIsVisible(false);
            setActiveIndex(-1);
            return;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => {
            fetchSuggestions(searchTerm, controller.signal)
                .then(names => {
                    if (controller.signal.aborted) return;
                    setFetched({ term: searchTerm, names });
                    setActiveIndex(-1);
                    setIsVisible(
                        typingRef.current &&
                            inputRef.current === document.activeElement &&
                            names.length > 0
                    );
                })
                .catch(() => {
                    if (controller.signal.aborted) return;
                    setFetched({ term: searchTerm, names: [] });
                    setIsVisible(false);
                });
        }, 300);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [searchTerm]);

    const startTyping = () => {
        typingRef.current = true;
        // Enter searches the typed text until a suggestion is picked again.
        setActiveIndex(-1);
    };
    const dismiss = () => {
        typingRef.current = false;
        setIsVisible(false);
        setActiveIndex(-1);
    };

    useActiveSuggestionScroll(activeIndex, activeSuggestionRef);
    return {
        suggestions,
        activeIndex,
        setActiveIndex,
        isVisible,
        setIsVisible,
        startTyping,
        dismiss,
        inputRef,
        activeSuggestionRef,
    };
}
