import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { BottomNav, TopNav } from "@/components/BottomNav";
import OfflineSupport from "@/components/OfflineSupport";
import ActivePing from "@/components/ActivePing";
import { LanguageProvider } from "@/lib/i18n";
import {
  FooterText,
  LanguageButton,
} from "@/components/LanguagePicker";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Har mobile par khud adjust: screen ki chaurai ke hisaab se layout
// fit hota hai, user ko zoom bara/chhota nahi karna parta.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // App asal app jaisi lage — pinch/double-tap zoom band (Musayyab ka
  // hukum 2026-12-26: "app zoom nahi honi chahiye").
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "MABA App Store — Apni Apps Download Karo",
  description:
    "MABA App Store — apni pasand ki apps download karo. Nayi apps, sab se zyada download honay wali apps, aur apni app release karo.",
  icons: { icon: "/maba-icon.svg" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ur"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <LanguageProvider>
        <OfflineSupport />
        <ActivePing />
        {/* Rang Biranga header — picture jaisa: left logo, right bell + avatar */}
        <header className="relative">
          <div className="relative mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 pb-2 pt-4">
            <Link href="/" className="flex min-w-0 items-center gap-2.5">
              <img
                src="/maba-icon.svg"
                alt="MABA App Store"
                width={44}
                height={44}
                decoding="async"
                className="block h-11 w-11 shrink-0 rounded-2xl object-cover shadow-[0_4px_12px_rgba(37,99,235,.3)]"
              />
              <span className="min-w-0 leading-none">
                <span className="block truncate text-xl font-black tracking-tight text-white">
                  MABA
                </span>
                <span className="mt-0.5 block text-[10px] font-extrabold tracking-[0.28em] text-green-400">
                  APP STORE
                </span>
              </span>
            </Link>
            <div className="flex shrink-0 items-center gap-2">
              <LanguageButton />
              <TopNav />
              <Link
                href="/feedback"
                aria-label="Notifications"
                className="relative flex h-10 w-10 items-center justify-center rounded-full bg-sky-400/20 text-sky-100 shadow-[0_0_10px_rgba(34,211,238,.3)] ring-1 ring-sky-300/40"
              >
                <svg aria-hidden className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                <span aria-hidden className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-green-400 ring-2 ring-sky-950" />
              </Link>
              <Link
                href="/account"
                aria-label="Account"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-400/20 text-sky-100 shadow-[0_0_10px_rgba(34,211,238,.3)] ring-1 ring-sky-300/40"
              >
                <svg aria-hidden className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21a8 8 0 0 1 16 0" />
                </svg>
              </Link>
            </div>
          </div>
        </header>

        <main className="relative z-10 mx-auto w-full max-w-5xl px-4 pb-32 pt-2 md:pb-12">
          {children}
        </main>

        <footer className="mx-auto w-full max-w-5xl px-4 pb-28 text-center text-xs text-ink/40 md:pb-8">
          <FooterText />{" "}
          <Link href="/release" className="font-bold text-primary/70 underline-offset-2 hover:underline">Release</Link>{" "}·{" "}
          <Link href="/admin" className="font-bold text-primary/70 underline-offset-2 hover:underline">Admin</Link>{" "}·{" "}
          <Link
            href="/feedback"
            className="font-bold text-primary/70 underline-offset-2 hover:underline"
          >
            Review / Masla Batao
          </Link>{" "}
          ·{" "}
          <a
            href="https://maba.rf.gd/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-primary/70 underline-offset-2 hover:underline"
          >
            Rules &amp; Privacy
          </a>{" "}
          ·{" "}
          <a
            href="mailto:maba.appstore.support@gmail.com"
            className="font-bold text-primary/70 underline-offset-2 hover:underline"
          >
            maba.appstore.support@gmail.com
          </a>
        </footer>

        <BottomNav />
        </LanguageProvider>
      <script defer src="/_vercel/insights/script.js" /></body>
    </html>
  );
}
