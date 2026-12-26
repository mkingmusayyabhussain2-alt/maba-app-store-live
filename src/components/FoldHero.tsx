"use client";

/**
 * FoldHero — Musayyab ki approved reference design (2026-12-26).
 * Folded-paper look: left patla sidebar, beech mein fold/crease,
 * rang-birange horizontal bands (olive, pista, safed, peach, pink).
 * Olive band mein live analog clock + digital time + date + account
 * pill; pista band installed apps (website par APK fallback message,
 * kyunke browser phone ki installed apps nahi parh sakta); safed band
 * search; peach band asal popular apps; pink band "Find with MABA",
 * "App release karo" button aur navigation.
 * Performance: sirf CSS gradients, koi blur/heavy shadow nahi.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { LanguageButton } from "@/components/LanguagePicker";

export type FoldHeroPopular = { name: string; package: string };

type Account = { name?: string; username?: string } | null;

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path fill="#25d366" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.9-1.2-4.7-4.1-4.9-4.3-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.4 1.8 2.2 1.2 1.1 2.3 1.5 2.6 1.6.3.1.5.1.7-.1l1-1.2c.2-.3.4-.2.7-.1l2.1 1c.3.2.5.3.6.4 0 .1 0 .7-.2 1.3z" />
    </svg>
  );
}
function ChromeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="10" fill="#fff" />
      <path fill="#ea4335" d="M12 2a10 10 0 0 1 8.7 5H12z" />
      <path fill="#fbbc05" d="M20.7 7A10 10 0 0 1 12 22l4.3-7.5z" />
      <path fill="#34a853" d="M12 22A10 10 0 0 1 3.3 7l4.4 7.5z" />
      <circle cx="12" cy="12" r="4.2" fill="#4285f4" stroke="#fff" strokeWidth="1.4" />
    </svg>
  );
}
function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <rect x="2.5" y="6" width="19" height="13.5" rx="3" fill="#e8e8e8" />
      <rect x="8" y="3.5" width="8" height="4" rx="1.6" fill="#e8e8e8" />
      <circle cx="12" cy="12.8" r="4.4" fill="#222" />
      <circle cx="12" cy="12.8" r="2.4" fill="#5b7a99" />
    </svg>
  );
}
function PhotosIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path fill="#ea4335" d="M12 12 12 3a4.5 4.5 0 0 1 4.5 4.5z" />
      <path fill="#fbbc05" d="M12 12 21 12a4.5 4.5 0 0 1-4.5 4.5z" />
      <path fill="#34a853" d="M12 12 12 21a4.5 4.5 0 0 1-4.5-4.5z" />
      <path fill="#4285f4" d="M12 12 3 12a4.5 4.5 0 0 1 4.5-4.5z" />
    </svg>
  );
}
function MessagesIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path fill="#2aa7e0" d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-5 4V5a2 2 0 0 1 2-2z" />
      <circle cx="8" cy="10.5" r="1.6" fill="#fff" />
      <circle cx="12.5" cy="10.5" r="1.6" fill="#fff" />
      <circle cx="17" cy="10.5" r="1.6" fill="#fff" />
    </svg>
  );
}
function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path fill="#25d366" d="M6.6 3h3l1.7 4.6-2.2 1.7a13 13 0 0 0 5.6 5.6l1.7-2.2L21 14.4v3A2.6 2.6 0 0 1 18.2 20 16.5 16.5 0 0 1 4 5.8 2.6 2.6 0 0 1 6.6 3z" />
    </svg>
  );
}

export default function FoldHero({
  total,
  popular,
  onSearch,
  onGames,
}: {
  total: number;
  popular: FoldHeroPopular[];
  onSearch: () => void;
  onGames: () => void;
}) {
  const [now, setNow] = useState<Date | null>(null);
  const [account, setAccount] = useState<Account>(null);
  const [accountChecked, setAccountChecked] = useState(false);

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive) return;
        setAccount((d?.account as Account) ?? null);
        setAccountChecked(true);
      })
      .catch(() => {
        if (alive) setAccountChecked(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const h = now?.getHours() ?? 0;
  const m = now?.getMinutes() ?? 0;
  const s = now?.getSeconds() ?? 0;
  const h12 = h % 12 || 12;
  const mm = m < 10 ? `0${m}` : `${m}`;
  const ap = h < 12 ? "AM" : "PM";
  const dateText = now
    ? now.toLocaleDateString("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";
  const displayName =
    account?.name?.trim() || account?.username?.trim() || "";
  const totalText = total > 0 ? total.toLocaleString("en-US") : "5,653";
  const popularNames =
    popular.length > 0
      ? popular.slice(0, 4)
      : [
          { name: "WhatsApp", package: "" },
          { name: "VLC", package: "" },
          { name: "Telegram", package: "" },
          { name: "CapCut", package: "" },
        ];

  return (
    <div className="fold-hero" aria-label="MABA App Store">
      <div className="fold-band fold-b1"><div className="fold-left" /></div>
      <div className="fold-band fold-b2"><div className="fold-left" /></div>
      <div className="fold-band fold-b3"><div className="fold-left" /></div>
      <div className="fold-band fold-b4"><div className="fold-left" /></div>
      <div className="fold-band fold-b5"><div className="fold-left" /></div>
      <div className="fold-side-shade" aria-hidden />
      <div className="fold-crease-shade" aria-hidden />
      <div className="fold-crease-line" aria-hidden />
      <div className="fold-soft" aria-hidden />

      <div className="fold-content">
        <div className="fold-vtext">by MABA TECH</div>
        <div className="fold-lang">
          <LanguageButton />
        </div>

        <div className="fold-clock" aria-hidden>
          <div
            className="fold-hand fold-hand-min"
            style={{ transform: `translateX(-50%) rotate(${(m + s / 60) * 6}deg)` }}
          />
          <div
            className="fold-hand fold-hand-hour"
            style={{ transform: `translateX(-50%) rotate(${((h % 12) + m / 60) * 30}deg)` }}
          />
          <div className="fold-clock-dot" />
        </div>
        <div className="fold-dtime">
          {now ? (
            <>
              {h12}:{mm} <small>{ap}</small>
            </>
          ) : (
            "--:--"
          )}
        </div>
        <div className="fold-ddate">{dateText}</div>
        <Link href="/account" className="fold-account" aria-label="Mera Account">
          <span className="fold-avatar" aria-hidden>
            {displayName ? displayName.charAt(0).toUpperCase() : "M"}
          </span>
          <span className="fold-who">
            <b>{displayName || (accountChecked ? "Login karo" : "Mera Account")}</b>
            <span>{displayName ? "Mera Account" : "Account banao / login"}</span>
          </span>
          <span className="fold-chev" aria-hidden>&#8250;</span>
        </Link>

        {/* Pista band — installed apps (website fallback) */}
        <div className="fold-icon" style={{ top: "37.7%" }} aria-hidden>
          <WhatsAppIcon />
        </div>
        <div className="fold-bandtext fold-installed">
          <h2>Tumhari Installed Apps</h2>
          <p>APK download karo, apni installed apps yahan dekho</p>
          <a href="/maba-app-store.apk" className="fold-apk-btn">
            APK download karo
          </a>
        </div>

        {/* Safed band — search */}
        <div className="fold-icon" style={{ top: "46.7%" }} aria-hidden>
          <ChromeIcon />
        </div>
        <button type="button" onClick={onSearch} className="fold-bandtext fold-search">
          <b>Konsi app chahiye?</b>
          <span>{totalText} free apps mein dhoondho</span>
        </button>

        {/* Peach band — popular */}
        <div className="fold-icon" style={{ top: "56.2%" }} aria-hidden>
          <CameraIcon />
        </div>
        <div className="fold-bandtext fold-popular">
          <div className="fold-pop-lbl">Popular</div>
          <div className="fold-pop-div" aria-hidden />
          <div className="fold-pop-apps">
            {popularNames.map((a, i) => (
              <span key={`${a.name}-${i}`}>
                {a.package ? (
                  <Link href={`/fdroid/${encodeURIComponent(a.package)}`}>
                    {a.name}
                  </Link>
                ) : (
                  a.name
                )}
                {i < popularNames.length - 1 ? " · " : ""}
                {i === 1 ? <br /> : null}
              </span>
            ))}
            <span className="fold-pop-cats">Games · Tools · Social</span>
          </div>
        </div>

        {/* Pink band */}
        <div className="fold-icon" style={{ top: "71.8%" }} aria-hidden>
          <PhotosIcon />
        </div>
        <div className="fold-icon" style={{ top: "79.6%" }} aria-hidden>
          <MessagesIcon />
        </div>
        <div className="fold-icon" style={{ top: "87.4%" }} aria-hidden>
          <PhoneIcon />
        </div>

        <div className="fold-logo-m" aria-hidden>M</div>
        <div className="fold-vline" aria-hidden />
        <div className="fold-find">
          Find
          <div className="fold-find-row2">
            <small>with</small>
            <span>MABA</span>
          </div>
        </div>
        <Link href="/release" className="fold-release">
          App release karo
        </Link>
        <nav className="fold-nav" aria-label="Main">
          <Link href="/" className="fold-nav-on" aria-current="page">
            Home
          </Link>
          <button type="button" onClick={onGames}>
            Games
          </button>
          <Link href="/search">Search</Link>
          <Link href="/account">My Apps</Link>
        </nav>
      </div>
    </div>
  );
}
