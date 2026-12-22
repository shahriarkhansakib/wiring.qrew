import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  DM_Sans,
  Geist,
  Geist_Mono,
  IBM_Plex_Mono,
  IBM_Plex_Sans,
  Inter,
  JetBrains_Mono,
  Plus_Jakarta_Sans,
} from "next/font/google";
import { API_MODE } from "@/api/config";
import { QrewChatbot } from "@/components/chatbot/QrewChatbot";
import { AccessProvider } from "@/components/providers/AccessProvider";
import { ApiProvider } from "@/components/providers/ApiProvider";
import { QrewThemeProvider } from "@/components/providers/QrewThemeProvider";
import { ShellLayoutProvider } from "@/components/providers/ShellLayoutProvider";
import { StoreProvider } from "@/components/providers/StoreProvider";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import { CLIENT_BRAND_HEADER, parseClientBrand } from "@/lib/client-host";
import { QREW_THEME_CONFIG } from "@/lib/theme-config";
import { getBlockingThemeInitScript } from "@/theme";
import "./globals.css";
import { assetPath } from "@/lib/asset-path";

const optGeist = Geist({
  subsets: ["latin"],
  variable: "--font-opt-geist",
  display: "swap",
});
const optInter = Inter({
  subsets: ["latin"],
  variable: "--font-opt-inter",
  display: "swap",
});
const optJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-opt-jakarta",
  display: "swap",
});
const optPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-opt-plex-sans",
  display: "swap",
});
const optDmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-opt-dm-sans",
  display: "swap",
});

const optGeistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-opt-geist-mono",
  display: "swap",
});
const optJetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-opt-jetbrains-mono",
  display: "swap",
});
const optPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-opt-plex-mono",
  display: "swap",
});

const FONT_VARIABLES_CLASS = [
  optGeist.variable,
  optInter.variable,
  optJakarta.variable,
  optPlexSans.variable,
  optDmSans.variable,
  optGeistMono.variable,
  optJetBrainsMono.variable,
  optPlexMono.variable,
].join(" ");

const QREW_METADATA: Metadata = {
  title: "Qrew — Multi-Tenant Access Control Platform",
  description:
    "Enterprise multi-tenant management and hierarchical access-control platform.",
  icons: {
    icon: assetPath("/assets/logo.png"),
  },
};

/** On a client address (`http` mode) the tab carries the tenant's name and icon. */
export async function generateMetadata(): Promise<Metadata> {
  if (API_MODE !== "http") return QREW_METADATA;
  const brand = parseClientBrand((await headers()).get(CLIENT_BRAND_HEADER));
  if (!brand) return QREW_METADATA;
  return { title: brand.name, icons: { icon: brand.iconUrl ?? "data:," } };
}

/** Tells Next the metadata is meant to wait for the request (`node_modules/next/dist/docs`). */
async function RequestTimeMetadata() {
  await connection();
  return null;
}

const SIDEBAR_PREPAINT_SCRIPT = `
  (function() {
    try {
      var root = document.documentElement;
      var sw = parseInt(localStorage.getItem('qrew_sidebar_width') || '', 10);
      if (sw >= 180 && sw <= 500) {
        root.style.setProperty('--sidebar-width', sw + 'px');
      }
      if (localStorage.getItem('qrew_sidebar_collapsed') === 'true') {
        root.setAttribute('data-sidebar-collapsed', 'true');
      } else {
        root.removeAttribute('data-sidebar-collapsed');
      }
    } catch (e) {}
  })();
`;

const BLOCKING_THEME_SCRIPT = getBlockingThemeInitScript(QREW_THEME_CONFIG);

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={FONT_VARIABLES_CLASS} suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" content="#F8FAFC" />
        <script dangerouslySetInnerHTML={{ __html: BLOCKING_THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: SIDEBAR_PREPAINT_SCRIPT }} />
      </head>
      <body suppressHydrationWarning>
        {API_MODE === "http" ? (
          <Suspense>
            <RequestTimeMetadata />
          </Suspense>
        ) : null}
        <StoreProvider>
          <ApiProvider>
            <AccessProvider>
              <QrewThemeProvider>
                <ShellLayoutProvider>
                  <UiFeedbackProvider>
                    {children}
                    <QrewChatbot />
                  </UiFeedbackProvider>
                </ShellLayoutProvider>
              </QrewThemeProvider>
            </AccessProvider>
          </ApiProvider>
        </StoreProvider>
      </body>
    </html>
  );
}
