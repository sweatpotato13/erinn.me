"use client";

import { Clock3, Gavel, Store, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { parseDye } from "@/components/option-renderer/dyes";
import { getAuctionSearchPath } from "@/lib/auction-url";
import {
    NpcShopChannelQuerySchema,
    NpcShopChannelSchema,
    NpcShopNameSchema,
    type NpcShopResponse,
    NpcShopResponseSchema,
    serverNameSchema,
} from "@/lib/schemas/nexon";
import * as z from "@/lib/zod";

const NPC_SHOP_PREFERENCES_KEY = "npcShopPreferences";
const LOOKUP_ERROR = "데이터를 가져오는 데 실패했습니다.";
const NpcShopPreferencesSchema = z
    .object({
        serverName: serverNameSchema,
        channel: NpcShopChannelSchema,
    })
    .strict();
const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "Asia/Seoul",
});
const NUMBER_FORMATTER = new Intl.NumberFormat("ko-KR");

function normalizeItemName(value: string) {
    return value.trim().normalize("NFKC").toLocaleLowerCase("ko-KR");
}

function formatNumber(value: string | number) {
    return typeof value === "number" ? NUMBER_FORMATTER.format(value) : value;
}

/**
 * Displays NPC shop information for a selected NPC, server, and channel.
 */
export default function NPCShopPage() {
    const [npcName, setNpcName] = useState("");
    const [serverName, setServerName] = useState("");
    const [channel, setChannel] = useState("");
    const [shopData, setShopData] = useState<NpcShopResponse | null>(null);
    const [itemFilter, setItemFilter] = useState("");
    const [activeTab, setActiveTab] = useState<number | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [preferencesReady, setPreferencesReady] = useState(false);
    const requestRef = useRef({
        sequence: 0,
        controller: null as AbortController | null,
    });
    const npcNameRef = useRef<HTMLSelectElement>(null);
    const serverNameRef = useRef<HTMLSelectElement>(null);
    const channelRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        try {
            const value = localStorage.getItem(NPC_SHOP_PREFERENCES_KEY);
            if (value) {
                const preferences = NpcShopPreferencesSchema.safeParse(
                    JSON.parse(value)
                );
                if (preferences.success) {
                    setServerName(preferences.data.serverName);
                    setChannel(preferences.data.channel.toString());
                }
            }
        } catch {
            // Keep the page usable in memory when storage is unavailable.
        } finally {
            setPreferencesReady(true);
        }
    }, []);

    useEffect(() => {
        if (!preferencesReady) return;
        const parsedChannel = NpcShopChannelQuerySchema.safeParse(channel);
        if (!parsedChannel.success) return;
        const parsed = NpcShopPreferencesSchema.safeParse({
            serverName,
            channel: parsedChannel.data,
        });
        if (!parsed.success) return;
        try {
            localStorage.setItem(
                NPC_SHOP_PREFERENCES_KEY,
                JSON.stringify(parsed.data)
            );
        } catch {
            // Keep the current selection in memory when storage is unavailable.
        }
    }, [channel, preferencesReady, serverName]);

    useEffect(
        () => () => {
            requestRef.current.sequence += 1;
            requestRef.current.controller?.abort();
        },
        []
    );

    const invalidateLookup = () => {
        requestRef.current.sequence += 1;
        requestRef.current.controller?.abort();
        requestRef.current.controller = null;
        setLoading(false);
        setError("");
        setShopData(null);
        setItemFilter("");
        setActiveTab(null);
    };

    const failValidation = (message: string, field: HTMLElement | null) => {
        setError(message);
        field?.focus();
    };

    const fetchShopData = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const npc = NpcShopNameSchema.safeParse(npcName);
        if (!npc.success) {
            failValidation("NPC를 선택해주세요.", npcNameRef.current);
            return;
        }
        const server = serverNameSchema.safeParse(serverName);
        if (!server.success) {
            failValidation("서버를 선택해주세요.", serverNameRef.current);
            return;
        }
        if (!channel.trim()) {
            failValidation("채널 번호를 입력해주세요.", channelRef.current);
            return;
        }
        const parsedChannel = NpcShopChannelQuerySchema.safeParse(channel);
        if (!parsedChannel.success) {
            failValidation(
                "채널은 1부터 42 사이의 정수여야 합니다.",
                channelRef.current
            );
            return;
        }

        const sequence = ++requestRef.current.sequence;
        requestRef.current.controller?.abort();
        const controller = new AbortController();
        requestRef.current.controller = controller;
        setLoading(true);
        setError("");
        setShopData(null);
        setItemFilter("");
        setActiveTab(null);

        try {
            const params = new URLSearchParams({
                npc_name: npc.data,
                server_name: server.data,
                channel: parsedChannel.data.toString(),
            });
            const response = await fetch("/api/npc-shop?" + params.toString(), {
                headers: { "Content-Type": "application/json" },
                signal: controller.signal,
            });
            if (!response.ok) throw new Error(LOOKUP_ERROR);
            const data = NpcShopResponseSchema.parse(await response.json());
            if (
                controller.signal.aborted ||
                sequence !== requestRef.current.sequence
            )
                return;
            setShopData(data);
            setItemFilter("");
            setActiveTab(null);
        } catch {
            if (
                !controller.signal.aborted &&
                sequence === requestRef.current.sequence
            )
                setError(LOOKUP_ERROR);
        } finally {
            if (sequence === requestRef.current.sequence) {
                requestRef.current.controller = null;
                setLoading(false);
            }
        }
    };

    const normalizedFilter = normalizeItemName(itemFilter);
    const totalItemCount =
        shopData?.shop.reduce((count, tab) => count + tab.item.length, 0) ?? 0;
    const filteredTabs = normalizedFilter
        ? (shopData?.shop
              .map(tab => ({
                  ...tab,
                  item: tab.item.filter(item =>
                      normalizeItemName(item.item_display_name).includes(
                          normalizedFilter
                      )
                  ),
              }))
              .filter(tab => tab.item.length > 0) ?? [])
        : (shopData?.shop ?? []);
    const matchingItemCount = filteredTabs.reduce(
        (count, tab) => count + tab.item.length,
        0
    );

    function changeFilter(value: string) {
        setItemFilter(value);
        setActiveTab(null);
    }
    return (
        <div className="mx-auto max-w-6xl px-4 pt-6 pb-28 text-sm sm:px-8">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                <h1 className="flex items-center gap-2 text-xl font-bold">
                    <Store className="text-teal-700" />
                    NPC 상점
                </h1>
                {shopData && (
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span>
                            조회{" "}
                            <time dateTime={shopData.date_inquire}>
                                {DATE_TIME_FORMATTER.format(
                                    new Date(shopData.date_inquire)
                                )}
                            </time>
                        </span>
                        <span className="flex items-center gap-1 rounded-lg bg-teal-50 px-2 py-1.5 font-semibold text-teal-800">
                            <Clock3 size={15} />
                            다음 갱신{" "}
                            <time dateTime={shopData.date_shop_next_update}>
                                {DATE_TIME_FORMATTER.format(
                                    new Date(shopData.date_shop_next_update)
                                )}
                            </time>
                        </span>
                    </div>
                )}
            </div>
            <form
                noValidate
                className="rounded-xl bg-slate-50 p-4 grid grid-cols-2 items-end gap-3 md:grid-cols-[2fr_1.5fr_1fr_auto]"
                onSubmit={event => void fetchShopData(event)}
            >
                <div className="min-w-0">
                    <label
                        className="block text-sm font-medium mb-2"
                        htmlFor="npc_name"
                    >
                        NPC 이름
                    </label>
                    <select
                        ref={npcNameRef}
                        required
                        id="npc_name"
                        value={npcName}
                        onChange={event => {
                            invalidateLookup();
                            setNpcName(event.target.value);
                        }}
                        className="select select-bordered w-full"
                    >
                        <option value="" disabled>
                            NPC를 선택하세요
                        </option>
                        {NpcShopNameSchema.options.map(npc => (
                            <option key={npc} value={npc}>
                                {npc}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="min-w-0">
                    <label
                        className="block text-sm font-medium mb-2"
                        htmlFor="server_name"
                    >
                        서버 이름
                    </label>
                    <select
                        ref={serverNameRef}
                        required
                        id="server_name"
                        value={serverName}
                        onChange={event => {
                            invalidateLookup();
                            setServerName(event.target.value);
                        }}
                        className="select select-bordered w-full"
                    >
                        <option value="" disabled>
                            서버를 선택하세요
                        </option>
                        {serverNameSchema.options.map(server => (
                            <option key={server} value={server}>
                                {server}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="min-w-0">
                    <label
                        className="block text-sm font-medium mb-2"
                        htmlFor="channel"
                    >
                        채널 번호
                    </label>
                    <input
                        ref={channelRef}
                        required
                        id="channel"
                        type="number"
                        min={1}
                        max={42}
                        step={1}
                        value={channel}
                        onChange={event => {
                            invalidateLookup();
                            setChannel(event.target.value);
                        }}
                        className="input input-bordered w-full"
                    />
                </div>

                <div className="flex-none">
                    <button
                        type="submit"
                        className="btn w-full border-0 bg-teal-700 text-white"
                        aria-busy={loading}
                    >
                        {loading && (
                            <span className="loading loading-spinner" />
                        )}
                        {loading ? "조회 중…" : "상점 조회"}
                    </button>
                </div>
            </form>
            <p className="sr-only">
                서버·채널·NPC를 선택해 상점 탭별 판매 아이템과 가격 정보를
                확인하세요.
            </p>
            <p className="mt-3 text-xs text-base-content/70">
                서버와 유효한 채널은 현재 브라우저의 이 기기에만 저장되며 다른
                기기와 동기화되지 않습니다.
            </p>

            {loading && <p role="status">상점 정보를 불러오는 중입니다.</p>}
            {error && (
                <p role="alert" className="alert alert-error">
                    {error}
                </p>
            )}

            {shopData && (
                <section className="mt-5" aria-labelledby="shop-result-title">
                    <h2 id="shop-result-title" className="sr-only">
                        상점 정보
                    </h2>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <p className="text-slate-500">
                            <b className="text-slate-900">
                                {matchingItemCount}개
                            </b>{" "}
                            / 전체 {totalItemCount}개{" "}
                            <span className="ml-3 border-l border-slate-200 pl-3">
                                상점 탭 {shopData.shop_tab_count}개
                            </span>
                        </p>
                        {totalItemCount > 0 && (
                            <div className="relative w-full sm:w-72">
                                <label
                                    className="sr-only"
                                    htmlFor="item_filter"
                                >
                                    아이템 이름 필터
                                </label>
                                <input
                                    id="item_filter"
                                    placeholder="상점에서 아이템 찾기"
                                    value={itemFilter}
                                    onChange={event =>
                                        changeFilter(event.target.value)
                                    }
                                    className="input w-full pr-10"
                                />
                                {itemFilter && (
                                    <button
                                        type="button"
                                        aria-label="필터 지우기"
                                        className="absolute inset-y-0 right-0 z-10 px-3"
                                        onClick={() => changeFilter("")}
                                    >
                                        <X size={16} />
                                    </button>
                                )}
                                <p className="sr-only" aria-live="polite">
                                    일치하는 아이템 {matchingItemCount}개
                                </p>
                            </div>
                        )}
                    </div>
                    {totalItemCount === 0 ? (
                        <p role="status">판매 중인 아이템이 없습니다.</p>
                    ) : !matchingItemCount ? (
                        <p role="status" className="alert">
                            필터와 일치하는 아이템이 없습니다.
                        </p>
                    ) : (
                        <div className="grid items-start gap-4 md:grid-cols-[11.75rem_minmax(0,1fr)]">
                            <nav
                                aria-label="상점 탭"
                                className="flex flex-wrap gap-1 rounded-xl border border-slate-200 p-2 md:flex-col"
                            >
                                {[null, ...filteredTabs].map((tab, i) => {
                                    const id = tab ? i - 1 : null;
                                    return (
                                        <button
                                            type="button"
                                            key={i}
                                            aria-pressed={activeTab === id}
                                            onClick={() => setActiveTab(id)}
                                            className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 hover:bg-slate-50 aria-pressed:bg-teal-50 aria-pressed:font-bold aria-pressed:text-teal-800"
                                        >
                                            {tab?.tab_name ?? "전체"}{" "}
                                            <span className="text-xs">
                                                {tab?.item.length ??
                                                    matchingItemCount}
                                            </span>
                                        </button>
                                    );
                                })}
                            </nav>
                            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                                {filteredTabs.flatMap((tab, index) =>
                                    activeTab !== null && activeTab !== index
                                        ? []
                                        : tab.item.map((item, i) => (
                                              <ShopItem
                                                  key={index + "-" + i}
                                                  item={item}
                                                  tab={tab.tab_name}
                                              />
                                          ))
                                )}
                            </ul>
                        </div>
                    )}
                    <p className="mt-5 text-xs text-slate-500">
                        Nexon OpenAPI의 게임 데이터는 평균 약 10분 지연될 수
                        있으며, 상점 정보는 36분 주기로 갱신됩니다.
                    </p>
                </section>
            )}
        </div>
    );
}

function ShopItem({
    item,
    tab,
}: {
    item: NpcShopResponse["shop"][number]["item"][number];
    tab: string;
}) {
    const dyes = item.item_option
        ?.filter(
            o => o.option_type === "아이템 색상" || o.option_type === "색상"
        )
        .flatMap(parseDye);
    return (
        <li className="flex min-w-0 flex-col rounded-xl border border-slate-200 p-3 hover:border-teal-600">
            <div className="mb-2 grid h-20 place-items-center rounded-lg bg-slate-50">
                <Image
                    src={item.image_url}
                    alt={item.item_display_name}
                    width={64}
                    height={64}
                    sizes="64px"
                    className="size-16 object-contain"
                />
            </div>
            <p className="text-xs text-slate-500">{tab}</p>
            <p className="font-semibold break-words">
                {item.item_display_name}
            </p>
            {item.item_count != null && (
                <p className="text-xs">
                    수량: {NUMBER_FORMATTER.format(item.item_count)}개
                </p>
            )}
            {!!dyes?.length && (
                <div className="relative flex flex-wrap">
                    {dyes.map((dye, i) => {
                        if (!dye.rgb)
                            return (
                                <span key={i} className="text-xs">
                                    {dye.name} {dye.label}
                                </span>
                            );
                        const label =
                            dye.name + " RGB(" + dye.rgb.join(", ") + ")";
                        return (
                            <button
                                key={i}
                                type="button"
                                aria-label={label}
                                onClick={e => e.currentTarget.focus()}
                                className="group grid size-7 place-items-center rounded"
                            >
                                <span
                                    className="size-4 rounded-full border border-black/20"
                                    style={{
                                        backgroundColor:
                                            "rgb(" + dye.rgb.join(",") + ")",
                                    }}
                                />
                                <span
                                    role="tooltip"
                                    className="pointer-events-none absolute bottom-full left-0 z-20 hidden w-max max-w-full rounded bg-slate-900 p-2 text-xs text-white group-hover:block group-focus:block"
                                >
                                    {label}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
            {(item.limit_type != null || item.limit_value != null) && (
                <p className="text-xs">
                    구매 제한: {item.limit_type ?? "제한"}
                    {item.limit_value != null
                        ? " " + NUMBER_FORMATTER.format(item.limit_value) + "개"
                        : ""}
                </p>
            )}
            <div className="flex-1" />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-slate-100 pt-2">
                <ul
                    aria-label={item.item_display_name + " 가격"}
                    className="text-xs break-all"
                >
                    {item.price.map((price, i) => (
                        <li key={i}>
                            <span className="sr-only">가격: </span>
                            <b className="text-sm">
                                {formatNumber(price.price_value)}
                            </b>{" "}
                            ({price.price_type})
                        </li>
                    ))}
                </ul>
                <Link
                    href={getAuctionSearchPath(item.item_display_name)}
                    aria-label={item.item_display_name + " 경매장 시세 보기"}
                    className="flex items-center gap-1 text-xs font-semibold text-teal-700"
                >
                    <Gavel size={14} />
                    시세
                </Link>
            </div>
        </li>
    );
}
