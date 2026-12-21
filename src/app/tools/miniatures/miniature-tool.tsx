"use client";

import { type ReactElement, useEffect, useRef } from "react";

import theme from "@/components/tools/tool-theme.module.css";
import { miniatureDelta, type MiniatureReference } from "@/lib/miniatures";

import { BasketSummary, CandidateComparison } from "./candidate-comparison";
import { InstallationPanel } from "./installation-panel";
import { MiniatureCatalog } from "./miniature-catalog";
import {
    type MiniatureNotices,
    useMiniatureCandidates,
    useMiniatureInstallations,
    useMiniatureNotices,
    useMiniaturePrices,
} from "./miniature-hooks";
import { styles } from "./miniature-ui";

function NoticeToast({
    notices,
}: {
    notices: MiniatureNotices;
}): ReactElement | null {
    if (!notices.notice && !notices.storageNotice) return null;
    return (
        <div className={`toast toast-end ${styles.toast}`}>
            <div className="alert" role="status" aria-atomic="true">
                <p>
                    {[notices.storageNotice, notices.notice]
                        .filter(Boolean)
                        .join(" ")}
                </p>
                <button aria-label="안내 닫기" onClick={notices.clear}>
                    닫기
                </button>
            </div>
        </div>
    );
}

export default function MiniatureTool({
    data,
}: {
    data: MiniatureReference;
}): ReactElement {
    const lastItem = useRef<HTMLElement | null>(null);
    const listPosition = useRef<number | null>(null);
    const searchRef = useRef<HTMLInputElement>(null);
    const focusSearch = () => searchRef.current?.focus();
    const notices = useMiniatureNotices();
    const installations = useMiniatureInstallations(data, notices);
    const candidates = useMiniatureCandidates(
        data,
        notices.setNotice,
        focusSearch
    );
    useEffect(() => {
        if (candidates.selected.length === 0) listPosition.current = null;
    }, [candidates.selected.length]);
    const prices = useMiniaturePrices(
        data.version,
        candidates.selected,
        candidates.config.manualPrices
    );
    const change = miniatureDelta(
        data.miniatures,
        installations.installed,
        candidates.config.candidateIds
    );
    const props = { data, installations, candidates, prices };
    return (
        <div
            className={styles.window}
            onClickCapture={event => {
                if (
                    event.target instanceof HTMLElement &&
                    event.target.closest("article[data-selected]")
                )
                    lastItem.current = event.target;
            }}
            onFocusCapture={event => {
                if (event.target.closest("article[data-selected]"))
                    lastItem.current = event.target;
            }}
        >
            <NoticeToast notices={notices} />
            <InstallationPanel
                data={data}
                installations={installations}
                totals={change.before}
                focusSearch={focusSearch}
            />
            <MiniatureCatalog {...props} searchRef={searchRef}>
                {candidates.selected.length > 0 && (
                    <div id="miniature-comparison" tabIndex={-1}>
                        <CandidateComparison {...props} />
                        <BasketSummary
                            change={change}
                            candidates={candidates}
                            prices={prices}
                        />
                    </div>
                )}
            </MiniatureCatalog>
            {candidates.selected.length > 0 && (
                <div className={theme.jump}>
                    <button
                        onClick={() => {
                            listPosition.current ??= window.scrollY;
                            document
                                .getElementById("miniature-comparison")
                                ?.focus();
                        }}
                    >
                        후보 비교 보기 ({candidates.selected.length}/4)
                    </button>
                    <button
                        onClick={() => {
                            const origin = lastItem.current;
                            const top = listPosition.current;
                            const target = origin?.isConnected
                                ? origin
                                      .closest("article")
                                      ?.querySelector<HTMLInputElement>(
                                          'input[type="checkbox"]:enabled'
                                      )
                                : null;
                            (target ?? searchRef.current)?.focus({
                                preventScroll: top !== null && !!target,
                            });
                            if (top !== null && target)
                                window.scrollTo({ top });
                            listPosition.current = null;
                        }}
                    >
                        목록으로 돌아가기
                    </button>
                </div>
            )}
        </div>
    );
}
