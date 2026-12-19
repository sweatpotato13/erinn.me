import "@/styles/globals.css";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata, Viewport } from "next/types";

import Footer from "@/components/footer";
import { Providers } from "@/components/providers";
import PWARegistration from "@/components/pwa-registration";
import SiteNavigation from "@/components/site-navigation";
import { SITE_DESCRIPTION, SITE_TITLE } from "@/lib/feature-links";

export const viewport: Viewport = {
    themeColor: "#000000",
    viewportFit: "cover",
    width: "device-width",
    initialScale: 1,
    maximumScale: 5,
};

export const metadata: Metadata = {
    metadataBase: new URL("https://erinn.me"),
    title: {
        default: SITE_TITLE,
        template: "%s | Erinn.me",
    },
    description: SITE_DESCRIPTION,
    openGraph: {
        title: SITE_TITLE,
        description: SITE_DESCRIPTION,
        type: "website",
        locale: "ko_KR",
        siteName: "Erinn.me",
    },
    robots: {
        index: true,
        follow: true,
    },
    verification: {
        other: {
            "naver-site-verification":
                "a2395db235b9192521ed7cab21fb5af80030b680",
        },
    },
    icons: [
        {
            rel: "apple-touch-icon",
            sizes: "192x192",
            url: "/icons/icon-192x192.png",
        },
        { rel: "icon", sizes: "192x192", url: "/icons/icon-192x192.png" },
        { rel: "icon", sizes: "384x384", url: "/icons/icon-384x384.png" },
        { rel: "icon", sizes: "512x512", url: "/icons/icon-512x512.png" },
    ],
    appleWebApp: {
        capable: true,
        statusBarStyle: "black-translucent",
        title: "Erinn.me",
    },
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html data-theme="light" lang="ko">
            <head>
                <meta name="application-name" content="Erinn.me" />
                <meta name="apple-mobile-web-app-capable" content="yes" />
                <meta
                    name="apple-mobile-web-app-status-bar-style"
                    content="black-translucent"
                />
                <meta name="apple-mobile-web-app-title" content="Erinn.me" />
                <meta name="format-detection" content="telephone=no" />
                <meta name="mobile-web-app-capable" content="yes" />
                <meta name="msapplication-TileColor" content="#000000" />
                <meta name="msapplication-tap-highlight" content="no" />
                <meta name="theme-color" content="#000000" />
                <meta
                    name="viewport"
                    content="width=device-width, initial-scale=1, viewport-fit=cover"
                />
            </head>
            <body className="pt-[calc(4rem+env(safe-area-inset-top))] pb-(--app-bottom-nav) pl-(--app-sidebar) font-custom">
                <a
                    href="#main-content"
                    className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-60 focus:rounded-lg focus:bg-base-100 focus:px-4 focus:py-2 focus:shadow-lg"
                >
                    본문으로 건너뛰기
                </a>
                <SiteNavigation />
                <main
                    id="main-content"
                    className="min-h-screen scroll-mt-[calc(4rem+env(safe-area-inset-top))]"
                >
                    <Providers>{children}</Providers>
                </main>
                <Footer />
                <PWARegistration />
                <Analytics />
                <SpeedInsights />
            </body>
        </html>
    );
}
