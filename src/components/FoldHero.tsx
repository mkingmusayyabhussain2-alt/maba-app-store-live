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

export type FoldHeroPopular = { name: string; package: string; icon?: string };

type Account = { name?: string; username?: string } | null;

/**
 * Sidebar icon — asal popular app ka asal icon, tap par us app ka
 * detail page (wahan se download hota hai). Icon load honay tak ya
 * icon na ho to app ke naam ka pehla harf placeholder — namuna
 * WhatsApp/Chrome walay icons Musayyab ke kehne par hata diye
 * (2026-12-26: "ya look khrab kar rhan han").
 */
function SideAppIcon({
  app,
  top,
}: {
  app?: FoldHeroPopular;
  top: string;
}) {
  if (!app?.package) {
    return (
      <div className="fold-icon fold-icon-ph" style={{ top }} aria-hidden>
        M
      </div>
    );
  }
  return (
    <Link
      href={`/fdroid/${encodeURIComponent(app.package)}`}
      className="fold-icon"
      style={{ top }}
      aria-label={`${app.name} — detail aur download`}
      title={app.name}
    >
      {app.icon ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={app.icon}
          alt=""
          aria-hidden
          loading="lazy"
          decoding="async"
          width={44}
          height={44}
          className="fold-icon-img"
        />
      ) : (
        <span className="fold-icon-letter" aria-hidden>
          {app.name.charAt(0).toUpperCase()}
        </span>
      )}
    </Link>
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
  const popularNames = popular.slice(0, 4);
  // Sidebar ke 6 icon slots — asal popular apps (trending se).
  const sideApps = popular.slice(0, 6);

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
        <SideAppIcon app={sideApps[0]} top="37.7%" />
        <div className="fold-bandtext fold-installed">
          <h2>Tumhari Installed Apps</h2>
          <p>APK download karo, apni installed apps yahan dekho</p>
          <a href="/maba-app-store.apk" className="fold-apk-btn">
            APK download karo
          </a>
        </div>

        {/* Safed band — search */}
        <SideAppIcon app={sideApps[1]} top="46.7%" />
        <button type="button" onClick={onSearch} className="fold-bandtext fold-search">
          <b>Konsi app chahiye?</b>
          <span>{totalText} free apps mein dhoondho</span>
        </button>

        {/* Peach band — popular */}
        <SideAppIcon app={sideApps[2]} top="56.2%" />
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
        <SideAppIcon app={sideApps[3]} top="71.8%" />
        <SideAppIcon app={sideApps[4]} top="79.6%" />
        <SideAppIcon app={sideApps[5]} top="87.4%" />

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
