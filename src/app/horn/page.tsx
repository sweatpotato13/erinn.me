"use client";

import { Bell, Megaphone, RefreshCw, Search, UserRound } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";

import { HORN_SERVERS } from "@/app/horn/horn-preferences";
import type { BrowserNotificationPermission } from "@/app/horn/use-horn-alerts";
import { type HornPageController, useHornPage } from "@/app/horn/use-horn-page";

interface HornControllerProps {
    horn: HornPageController;
}

function notificationStatus(
    permission: BrowserNotificationPermission,
    enabled: boolean
): string {
    if (permission === "unsupported")
        return "이 브라우저에서는 브라우저 알림을 사용할 수 없습니다.";
    if (permission === "denied")
        return "브라우저 또는 기기 설정에서 Erinn.me 알림 권한을 허용해 주세요.";
    if (permission === "default")
        return "브라우저 알림 권한을 아직 요청하지 않았습니다.";
    if (enabled) return "브라우저 알림이 켜져 있습니다.";
    return "브라우저 권한은 허용되어 있지만 Erinn.me 알림은 꺼져 있습니다.";
}

function NotificationAction({ horn }: HornControllerProps) {
    const [requesting, setRequesting] = useState(false);
    const canEnable =
        horn.notificationPermission === "default" ||
        (horn.notificationPermission === "granted" &&
            !horn.browserNotificationsEnabled);
    async function enable() {
        setRequesting(true);
        try {
            await horn.enableBrowserNotifications();
        } finally {
            setRequesting(false);
        }
    }
    if (canEnable)
        return (
            <button
                className="btn btn-outline btn-sm"
                disabled={requesting}
                onClick={() => void enable()}
            >
                {requesting ? "권한 요청 중..." : "브라우저 알림 켜기"}
            </button>
        );
    if (
        horn.notificationPermission !== "granted" ||
        !horn.browserNotificationsEnabled
    )
        return null;
    return (
        <button
            className="btn btn-outline btn-sm"
            onClick={horn.disableBrowserNotifications}
        >
            브라우저 알림 끄기
        </button>
    );
}

function BrowserNotificationControls({ horn }: HornControllerProps) {
    return (
        <div className="mb-3 border-t pt-3">
            <p className="text-sm">
                저장한 키워드와 일치하는 새 뿔피리를 시스템 알림으로 표시합니다.
            </p>
            <p className="mt-1 text-sm text-base-content/70">
                Erinn.me가 열려 있을 때만 최선을 다해 전달되며, 브라우저가
                백그라운드 탭을 제한하면 늦거나 누락될 수 있습니다.
            </p>
            <p className="my-2 text-sm" role="status" aria-live="polite">
                {notificationStatus(
                    horn.notificationPermission,
                    horn.browserNotificationsEnabled
                )}
            </p>
            {horn.notificationError && (
                <p className="mb-2 text-sm text-error" role="alert">
                    {horn.notificationError}
                </p>
            )}
            <NotificationAction horn={horn} />
        </div>
    );
}

function KeywordEditor({ horn }: HornControllerProps) {
    return (
        <form
            className="mb-3 flex items-center"
            onSubmit={event => {
                event.preventDefault();
                horn.addKeyword();
            }}
        >
            <input
                className="input min-w-0 w-full rounded-xl"
                aria-label="알림 키워드"
                placeholder="알림 키워드"
                value={horn.alertKeyword}
                onChange={event => horn.setAlertKeyword(event.target.value)}
            />
            <button type="submit" className="btn btn-neutral ml-2 rounded-xl">
                추가
            </button>
        </form>
    );
}

function KeywordList({ horn }: HornControllerProps) {
    if (horn.alertKeywords.length === 0)
        return (
            <div className="mb-4 text-sm text-slate-600">
                저장된 알림 키워드가 없습니다.
            </div>
        );
    return (
        <ul className="mb-4 flex flex-wrap gap-2">
            {horn.alertKeywords.map((keyword, index) => (
                <li
                    key={index}
                    className="flex max-w-full items-center rounded-xl bg-slate-100 pl-3 text-sm"
                >
                    <span className="break-all">{keyword}</span>
                    <button
                        className="btn btn-ghost btn-sm ml-1 text-red-700"
                        aria-label={`${keyword} 삭제`}
                        onClick={() => horn.removeKeyword(index)}
                    >
                        삭제
                    </button>
                </li>
            ))}
        </ul>
    );
}

function AlertSettingsPanel({ horn }: HornControllerProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (horn.showAlertSettings && !dialog.open) dialog.showModal();
        if (!horn.showAlertSettings && dialog.open) dialog.close();
    }, [horn.showAlertSettings]);
    return (
        <dialog
            ref={dialogRef}
            className="m-auto max-h-[80vh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 text-slate-800 shadow-lg backdrop:bg-black/20"
            aria-labelledby="horn-alert-settings-title"
            onCancel={() => horn.setShowAlertSettings(false)}
            onClose={() => horn.setShowAlertSettings(false)}
        >
            <h2
                id="horn-alert-settings-title"
                className="mb-3 text-lg font-bold"
            >
                알림 키워드 목록
            </h2>
            <KeywordEditor horn={horn} />
            <KeywordList horn={horn} />
            <label className="mb-3 flex cursor-pointer items-center gap-2">
                <input
                    type="checkbox"
                    className="checkbox checkbox-sm"
                    checked={horn.soundEnabled}
                    onChange={event =>
                        horn.setSoundEnabled(event.target.checked)
                    }
                />
                소리 알림 사용
            </label>
            <BrowserNotificationControls horn={horn} />
            <p className="mb-3 text-sm text-base-content/70">
                설정은 현재 브라우저와 기기에만 저장됩니다.
            </p>
            <button
                type="button"
                className="btn btn-outline mt-4 w-full"
                onClick={() => dialogRef.current?.close()}
            >
                닫기
            </button>
        </dialog>
    );
}

const clock = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
});
const fullTime = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    dateStyle: "medium",
    timeStyle: "medium",
});

function MessageTime({ sent }: { sent: string }) {
    const date = new Date(sent);
    if (Number.isNaN(date.getTime()))
        return <span className="text-xs">시간 미상</span>;
    const label = fullTime.format(date);
    return (
        <time
            className="text-xs text-slate-500 tabular-nums"
            dateTime={sent}
            title={label}
            aria-label={label}
        >
            {clock.format(date)}
        </time>
    );
}

function MessageBody({ text, word }: { text: string; word?: string }) {
    return (
        <p className="min-w-0 break-all leading-relaxed">
            {word
                ? text.split(word).map((part, i) => (
                      <Fragment key={i}>
                          {i > 0 && (
                              <mark className="rounded bg-amber-200">
                                  {word}
                              </mark>
                          )}
                          {part}
                      </Fragment>
                  ))
                : text}
        </p>
    );
}

const MESSAGE_COLUMNS = "sm:grid-cols-[64px_140px_1fr]";

function HornView({ horn }: HornControllerProps) {
    function clear() {
        horn.setSearchTerm("");
        horn.setSearchNickname("");
    }
    return (
        <div className="mx-auto max-w-6xl px-4 py-6 text-slate-800 sm:px-8">
            <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h1 className="flex items-center gap-2 text-xl font-bold sm:text-2xl">
                    <Megaphone className="text-teal-700" />
                    뿔피리
                </h1>
                <button
                    className="btn rounded-xl bg-white"
                    onClick={() => horn.setShowAlertSettings(true)}
                >
                    <Bell size={16} />
                    알림 설정 · {horn.alertKeywords.length}
                </button>
            </header>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
                    {HORN_SERVERS.map(server => (
                        <button
                            key={server}
                            aria-pressed={server === horn.selectedServer}
                            className="btn btn-sm rounded-lg border-0 bg-transparent shadow-none aria-pressed:bg-white aria-pressed:shadow-sm"
                            onClick={() => {
                                if (server !== horn.selectedServer)
                                    horn.selectServer(server);
                            }}
                        >
                            {server}
                        </button>
                    ))}
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="size-2 rounded-full bg-teal-500" />
                    1분마다 갱신
                    <button
                        className="btn btn-ghost btn-sm"
                        disabled={horn.loading}
                        onClick={() => void horn.fetchMessages()}
                    >
                        <RefreshCw
                            size={14}
                            className={horn.loading ? "animate-spin" : ""}
                        />
                        새로고침
                    </button>
                </div>
            </div>
            <h2 className="sr-only">메시지 목록</h2>
            <div className="flex flex-wrap gap-2">
                <label className="input min-w-0 flex-[2_1_150px] rounded-xl bg-white">
                    <Search size={17} />
                    <input
                        type="search"
                        placeholder="메시지 검색"
                        aria-label="메시지 검색"
                        value={horn.searchTerm}
                        onChange={e => horn.setSearchTerm(e.target.value)}
                    />
                </label>
                <label className="input min-w-0 flex-[1_1_110px] rounded-xl bg-white">
                    <UserRound size={16} />
                    <input
                        type="search"
                        placeholder="캐릭터명"
                        aria-label="캐릭터명"
                        value={horn.searchNickname}
                        onChange={e => horn.setSearchNickname(e.target.value)}
                    />
                </label>
                {(horn.searchTerm || horn.searchNickname) && (
                    <button className="btn rounded-xl" onClick={clear}>
                        초기화
                    </button>
                )}
            </div>
            {horn.error && (
                <p role="alert" className="p-6 text-red-700">
                    {horn.error}
                </p>
            )}
            <div className="py-3 text-sm text-slate-500" role="status">
                <b className="text-slate-900">{horn.messages.length}건</b> /
                전체 {horn.messagesData.length}건 · 한국 시간
            </div>
            {!horn.error && !horn.messages.length && (
                <div className="py-12 text-center">
                    {!horn.ready || horn.loading ? (
                        "불러오는 중…"
                    ) : !horn.messagesData.length ? (
                        "메시지가 없습니다."
                    ) : (
                        <>
                            조건에 맞는 글이 없습니다.{" "}
                            <button className="btn btn-sm" onClick={clear}>
                                전체 보기
                            </button>
                        </>
                    )}
                </div>
            )}
            <div
                className="overflow-hidden rounded-xl border border-slate-200 bg-white text-sm"
                aria-busy={horn.loading}
            >
                <div
                    aria-hidden="true"
                    className={`hidden gap-3 bg-slate-100 px-4 py-2 text-xs text-slate-600 sm:grid ${MESSAGE_COLUMNS}`}
                >
                    <span>시각</span>
                    <span>캐릭터</span>
                    <span>메시지</span>
                </div>
                {horn.messages.map(
                    ({ character_name, date_send, message }, i) => (
                        <article
                            key={i}
                            className={`grid grid-cols-[auto_1fr] items-baseline gap-x-3 border-t border-slate-100 px-4 py-2 hover:bg-teal-50 max-sm:[&>p]:col-span-2 ${MESSAGE_COLUMNS}`}
                        >
                            <MessageTime sent={date_send} />
                            <button
                                className="break-all text-left font-bold hover:underline"
                                title="캐릭터명으로 검색"
                                onClick={() =>
                                    horn.setSearchNickname(character_name)
                                }
                            >
                                {character_name}
                            </button>
                            <MessageBody
                                text={message}
                                word={
                                    horn.searchTerm ||
                                    horn.alertKeywords.find(keyword =>
                                        message.includes(keyword)
                                    )
                                }
                            />
                        </article>
                    )
                )}
            </div>
            <AlertSettingsPanel horn={horn} />
        </div>
    );
}

/** Displays and searches horn messages with configurable keyword alerts. */
export default function HornPage() {
    return <HornView horn={useHornPage()} />;
}
