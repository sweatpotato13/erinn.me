import type { RefObject } from "react";
import { useEffect, useRef } from "react";

const FOCUSABLE_SELECTOR =
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getFocusableElements(dialog: HTMLElement) {
    return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
}

function handleDialogKeyDown(
    event: KeyboardEvent,
    dialog: HTMLElement,
    onClose: () => void
) {
    // A field inside may claim the key first, such as an open suggestion list.
    if (event.defaultPrevented || event.isComposing) return;
    if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
    }
    if (event.key !== "Tab") return;
    const elements = getFocusableElements(dialog);
    const first = elements[0];
    const last = elements.at(-1);
    if (!first || !last) {
        event.preventDefault();
        dialog.focus();
    } else if (!dialog.contains(document.activeElement)) {
        // The focused control was removed, such as a deleted row.
        event.preventDefault();
        first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
    }
}

function getFocusRestoreTarget(
    previousFocus: Element | null,
    fallbackFocusId?: string
) {
    if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        return previousFocus;
    }
    return fallbackFocusId ? document.getElementById(fallbackFocusId) : null;
}

export function useDialogFocus(
    onClose: () => void,
    triggerRef?: RefObject<HTMLElement | null>,
    fallbackFocusId?: string
): RefObject<HTMLDivElement | null> {
    const dialogRef = useRef<HTMLDivElement>(null);
    const onCloseRef = useRef(onClose);

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const previousFocus = triggerRef?.current ?? document.activeElement;
        // Leaves an `autoFocus` field inside the dialog focused.
        if (!dialog.contains(document.activeElement))
            (getFocusableElements(dialog)[0] ?? dialog).focus();

        const handleKeyDown = (event: KeyboardEvent) =>
            handleDialogKeyDown(event, dialog, onCloseRef.current);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("keydown", handleKeyDown);
            getFocusRestoreTarget(previousFocus, fallbackFocusId)?.focus();
        };
    }, [fallbackFocusId, triggerRef]);

    return dialogRef;
}
