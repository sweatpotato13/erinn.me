import {
    Amphora,
    ArrowLeftRight,
    Calculator,
    Castle,
    Dices,
    Gavel,
    Gem,
    Gift,
    Hammer,
    type LucideIcon,
    Mail,
    Megaphone,
    Scale,
    ScrollText,
    Search,
    Shield,
    Sparkles,
    Store,
    Users,
    WandSparkles,
} from "lucide-react";

export const FEATURE_LINKS = [
    {
        label: "오검 효과 재설정 시뮬레이터",
        url: "/simulators/ogham",
        icon: ScrollText,
        description:
            "원하는 효과를 잠그고 재설정하며 골드와 재료 소모량을 확인하세요",
        group: "강화 시뮬레이터",
        searchVisible: true,
    },
    {
        label: "경매장",
        url: "/auction",
        icon: Gavel,
        description: "실시간 경매장 아이템 가격을 확인하세요",
        group: "거래 및 조회",
        searchVisible: true,
    },
    {
        label: "파티 분배 계산기",
        url: "/calculator",
        icon: Users,
        description: "경매 수수료와 파티 분배액을 계산하세요",
        group: "생활 및 파티 계산",
        searchVisible: true,
    },
    {
        label: "캐시 패키지 비교",
        url: "/tools/cash-packages",
        icon: Gift,
        description: "캐시 환산 비용과 경매장 예상 손익을 비교하세요",
        group: "생활 및 파티 계산",
        searchVisible: true,
    },
    {
        label: "뿔피리 조회",
        url: "/horn",
        icon: Megaphone,
        description: "뿔피리 내역을 조회하세요",
        group: "거래 및 조회",
        searchVisible: true,
    },
    {
        label: "NPC 상점",
        url: "/npc-shop",
        icon: Store,
        description: "NPC 상점 아이템 정보를 확인하세요",
        group: "거래 및 조회",
        searchVisible: true,
    },
    {
        label: "세공 시뮬레이터",
        url: "/simulators/reforge",
        icon: Dices,
        description: "목표 옵션의 확률과 비용을 계산하고 세공을 돌려보세요",
        group: "강화 시뮬레이터",
        searchVisible: true,
    },
    {
        label: "에코스톤 계산기",
        url: "/simulators/echostone",
        icon: Gem,
        description: "각성 목표 확률과 비용, 1회 연마 조건을 확인하세요",
        group: "강화 시뮬레이터",
        searchVisible: true,
    },
    {
        label: "무리아스 유물 복원 시뮬레이터",
        url: "/tools/murias-relics/simulator",
        icon: WandSparkles,
        description:
            "유물을 복원하고 이데아 비용과 누적 예상 손익을 확인하세요",
        group: "강화 시뮬레이터",
        searchVisible: true,
    },
    {
        label: "미니어처 비교",
        url: "/tools/miniatures",
        icon: Castle,
        description: "설치 효과와 구매 후보의 증가량과 가격을 비교하세요",
        group: "아이템 비교",
        searchVisible: true,
    },
    {
        label: "무리아스의 유물 가격",
        url: "/tools/murias-relics",
        icon: Amphora,
        description: "아르카나별 유물 효과와 레벨별 매물 가격을 비교하세요",
        group: "아이템 비교",
        searchVisible: true,
    },
    {
        label: "토템 비교",
        url: "/tools/totems",
        icon: Shield,
        description: "토템의 옵션 범위와 매물별 실제 수치와 가격을 비교하세요",
        group: "아이템 비교",
        searchVisible: true,
    },
    {
        label: "물물교환 준비 계산기",
        url: "/tools/barter",
        icon: ArrowLeftRight,
        description:
            "보유 재료를 차감한 교역 준비 목록과 구매 예상액을 계산하세요",
        group: "생활 및 파티 계산",
        searchVisible: true,
    },
    {
        label: "제작 원가 계산기",
        url: "/tools/crafting",
        icon: Hammer,
        description:
            "필요 재료와 보유분을 합산하고 구매 및 제작 비용을 비교하세요",
        group: "생활 및 파티 계산",
        searchVisible: true,
    },
    {
        label: "문의하기",
        url: "/contact",
        icon: Mail,
        description: "문의사항이나 피드백을 보내주세요",
        group: "도움",
        searchVisible: false,
    },
];
export const FEATURE_GROUPS = [
    "거래 및 조회",
    "강화 시뮬레이터",
    "아이템 비교",
    "생활 및 파티 계산",
    "도움",
].filter(group => FEATURE_LINKS.some(link => link.group === group));
export const FEATURE_GROUP_ICONS: Record<string, LucideIcon> = {
    "거래 및 조회": Search,
    "강화 시뮬레이터": Sparkles,
    "아이템 비교": Scale,
    "생활 및 파티 계산": Calculator,
};
const FEATURE_GROUP_TONES = [
    "bg-sky-100 text-sky-800",
    "bg-amber-100 text-amber-800",
    "bg-emerald-100 text-emerald-800",
    "bg-violet-100 text-violet-800",
    "bg-base-200 text-base-content",
];
/** Icon tile colours per group, shared by the sidebar and the home launcher. */
export const featureGroupTone = (group: string) =>
    FEATURE_GROUP_TONES[FEATURE_GROUPS.indexOf(group)] ??
    FEATURE_GROUP_TONES[0];
export const SITE_DESCRIPTION =
    "시세 확인부터 세공 시뮬레이션, 파티 정산까지. 에린 생활에 필요한 도구를 모았습니다.";
export const SITE_TITLE = "Erinn.me - 마비노기 도우미";
