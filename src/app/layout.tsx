import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { BottomNav, TopNav } from "@/components/BottomNav";
import { Icicles, SnowDrift, Snowfall, SnowflakeIcon } from "@/components/Snowfall";
import OfflineSupport from "@/components/OfflineSupport";
import ActivePing from "@/components/ActivePing";
import { LanguageProvider } from "@/lib/i18n";
import {
  FooterText,
  HeaderTagline,
  LanguageButton,
  WinterLabel,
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
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "MABA App Store — Apni Apps Download Karo",
  description:
    "MABA App Store — apni pasand ki apps download karo. Nayi apps, sab se zyada download honay wali apps, aur apni app release karo.",
  icons: { icon: "/maba-icon.png" },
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
        <Snowfall />
        <SnowDrift />
        {/* Dark indigo-navy top section — neeche smooth wave se halki
            lavender surface mein milta hai. Homepage par search + hero
            card isi dark hisse mein aate hain (FdroidSection). */}
        <header className="dark-top relative">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-violet/25 blur-3xl"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -left-20 top-0 h-44 w-44 rounded-full bg-primary/40 blur-3xl"
          />
          <SnowflakeIcon className="pointer-events-none absolute right-[18%] top-4 h-5 w-5 text-sky-200/40" />
          <SnowflakeIcon className="pointer-events-none absolute left-[42%] top-10 h-3.5 w-3.5 text-sky-200/30" />
          <SnowflakeIcon className="pointer-events-none absolute right-[6%] top-14 h-4 w-4 text-sky-200/25" />
          <SnowflakeIcon className="pointer-events-none absolute left-[8%] top-16 h-6 w-6 text-sky-200/30" />
          <SnowflakeIcon className="pointer-events-none absolute left-[62%] top-3 h-4 w-4 text-sky-200/35" />
          <SnowflakeIcon className="pointer-events-none absolute right-[34%] top-16 h-3 w-3 text-sky-200/30" />
          <div className="relative mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 pb-20 pt-5">
            <Link href="/" className="flex min-w-0 items-center gap-3">
              <span className="snow-cap-sm shrink-0">
                <img
                  src="/maba-icon.png"
                  alt="MABA App Store"
                  className="block h-11 w-11 rounded-[1.1rem] object-cover shadow-[0_8px_20px_rgba(8,8,32,0.45)] ring-1 ring-white/25"
                />
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-lg font-extrabold tracking-tight text-white">
                  MABA <span className="text-violet-soft">App Store</span>
                </span>
                <span className="flex items-center gap-1.5 text-[11px] text-white/60">
                  <HeaderTagline />
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-300/15 px-2 py-0.5 text-[10px] font-bold text-sky-200 ring-1 ring-sky-200/30">
                    <SnowflakeIcon className="h-3 w-3" />
                    <WinterLabel />
                  </span>
                </span>
              </span>
            </Link>
            <div className="flex shrink-0 items-center gap-2">
              <LanguageButton />
              <TopNav />
            </div>
          </div>
          {/* Wave divider — lavender surface navy ke oopar behti hai */}
          <svg
            aria-hidden
            className="wave-divider absolute bottom-0 left-0 h-14"
            viewBox="0 0 1440 80"
            preserveAspectRatio="none"
          >
            <path
              d="M0,80 L0,46 C240,78 480,8 720,26 C960,44 1200,76 1440,38 L1440,80 Z"
              fill="#e9ebf7"
            />
            {/* Wave ke oopar moti jami hui barf */}
            <path
              d="M0,52 C240,84 480,14 720,32 C960,50 1200,82 1440,44 L1440,30 C1200,68 960,36 720,18 C480,0 240,70 0,38 Z"
              fill="rgba(255,255,255,0.96)"
            />
          </svg>
          <Icicles className="absolute -bottom-5 left-0 z-10 h-6 w-full opacity-90" />
        </header>

        <main className="relative z-10 mx-auto -mt-5 w-full max-w-5xl px-4 pb-32 pt-0 md:pb-12">
          {children}
        </main>

        <footer className="mx-auto w-full max-w-5xl px-4 pb-28 text-center text-xs text-ink/40 md:pb-8">
          <FooterText />{" "}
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
      </body>
    </html>
  );
}
