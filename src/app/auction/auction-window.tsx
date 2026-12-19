import { type ReactNode, type RefObject, useEffect } from "react";
import { createPortal } from "react-dom";

import { FRAME } from "@/app/auction/auction-styles";
import { useDialogFocus } from "@/app/auction/use-dialog-focus";

type Props = {
    title: string;
    onClose: () => void;
    size?: string;
    footer: ReactNode;
    children: ReactNode;
    triggerRef?: RefObject<HTMLElement | null>;
    fallbackFocusId?: string;
};

// Shared by every open window, so closing one under another keeps the lock.
let openWindows = 0;
let unlockedOverflow = "";

/** The auction's dialog window: a fixed title and buttons around a scrolling body. */
export function AuctionWindow({
    title,
    onClose,
    size = "max-w-md",
    footer,
    children,
    triggerRef,
    fallbackFocusId,
}: Props) {
    const dialogRef = useDialogFocus(onClose, triggerRef, fallbackFocusId);
    // The page behind stays put while the window is open.
    useEffect(() => {
        const { style } = document.documentElement;
        if (openWindows++ === 0) {
            unlockedOverflow = style.overflow;
            style.overflow = "hidden";
        }
        return () => {
            if (--openWindows === 0) style.overflow = unlockedOverflow;
        };
    }, []);
    // Outside the page, so no sticky bar it opens from can put it under the site header.
    return createPortal(
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
            onMouseDown={event => {
                if (event.button !== 0 || event.target !== event.currentTarget)
                    return;
                // Keeps the press from taking focus back off the restored trigger.
                event.preventDefault();
                onClose();
            }}
        >
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-label={title}
                tabIndex={-1}
                className={`flex max-h-full w-full flex-col bg-base-100 shadow-2xl outline-none ${FRAME} ${size}`}
            >
                <header className="flex items-center justify-between border-b border-base-content/20 bg-base-200 pl-4">
                    <h2 className="font-bold">{title}</h2>
                    <button
                        type="button"
                        aria-label="닫기"
                        className="h-11 w-11 cursor-pointer hover:bg-neutral hover:text-neutral-content"
                        onClick={onClose}
                    >
                        ✕
                    </button>
                </header>
                <div
                    data-testid="auction-window-body"
                    className="min-h-0 flex-1 overflow-auto overscroll-contain p-4"
                >
                    {children}
                </div>
                <footer className="flex flex-wrap justify-center gap-2 border-t border-base-content/20 p-3">
                    {footer}
                </footer>
            </div>
        </div>,
        document.body
    );
}
