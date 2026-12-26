"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { apiJson, formatSize, initialsOf } from "@/components/types";
import { ErrorBox, Spinner } from "@/components/ui";
import FdroidTile from "@/components/FdroidTile";
import WishlistButton, {
  useWishlistCount,
} from "@/components/WishlistButton";
import AppRequestForm from "@/components/AppRequestForm";
import FeedbackForm from "@/components/FeedbackForm";
import AdSlot from "@/components/AdSlot";
import FoldHero from "@/components/FoldHero";
import { useLanguage } from "@/lib/i18n";
import {
  clearSearchHistory,
  getDownloadHistory,
  getRecentlyViewed,
  getSearchHistory,
  getWishlist,
  pushSearchHistory,
} from "@/lib/local-store";

export type FdroidVersion = {
  version: string;
  versionCode: number;
  size: number;
  added: number;
};

export type FdroidApp = {
  package: string;
  name: string;
  summary: string;
  icon: string;
  version: string;
  versionCode: number;
  apk: string;
  size: number;
  screenshots: string[];
  categories?: string[];
  lastUpdated?: number;
  permissions?: string[];
  versions?: FdroidVersion[];
};

type FdroidResponse = {
  apps: FdroidApp[];
  total: number;
  source: "live" | "snapshot";
  updatedAt: string;
  categories?: { name: string; count: number }[];
};

type SortKey = "" | "name" | "newest" | "smallest" | "largest";

const SORT_OPTIONS: { value: SortKey; labelKey: string }[] = [
  { value: "", labelKey: "home.sortMaba" },
  { value: "name", labelKey: "home.sortName" },
  { value: "newest", labelKey: "home.sortNewest" },
  { value: "smallest", labelKey: "home.sortSmallest" },
  { value: "largest", labelKey: "home.sortLargest" },
];

/** Mashhoor apps — Trending row ke liye (jo catalog mein hon). */
const POPULAR_PACKAGES = [
  "org.videolan.vlc",
  "org.schabi.newpipe",
  "com.ichi2.anki",
  "org.wikipedia",
  "com.termux",
  "net.osmand.plus",
  "org.localsend.localsend_app",
  "org.mozilla.fennec_fdroid",
  "com.fsck.k9",
  "eu.faircode.email",
  "com.nextcloud.client",
  "org.kde.kdeconnect_tp",
  "net.gsantner.markor",
  "me.zhanghai.android.files",
  "org.fdroid.fdroid",
];

/** MABA ki Pasand — Editor's Choice row (jo catalog mein hon). */
const EDITORS_CHOICE_PACKAGES = [
  "org.videolan.vlc",
  "com.ichi2.anki",
  "org.localsend.localsend_app",
  "net.gsantner.markor",
  "org.kde.kdeconnect_tp",
  "org.wikipedia",
  "com.termux",
  "org.mozilla.fennec_fdroid",
];

/** Curated collections — har collection mein sirf wohi apps dikhengi
 * jo catalog mein maujood hon; missing packages khamoshi se skip. */
const COLLECTIONS: { titleKey: string; packages: string[] }[] = [
  {
    titleKey: "home.collectionStudents",
    packages: [
      "com.ichi2.anki",
      "org.wikipedia",
      "net.gsantner.markor",
      "org.kde.kdeconnect_tp",
      "com.nextcloud.client",
    ],
  },
  {
    titleKey: "home.collectionPhotoVideo",
    packages: [
      "org.videolan.vlc",
      "org.schabi.newpipe",
      "org.andresoviedo.dddmodel2",
      "org.billthefarmer.accordion",
      "com.shapeshed.aerial",
    ],
  },
  {
    titleKey: "home.collectionTools",
    packages: [
      "me.zhanghai.android.files",
      "org.localsend.localsend_app",
      "com.termux",
      "net.osmand.plus",
      "com.fsck.k9",
      "eu.faircode.email",
    ],
  },
];

/** Category label keys — catalog naam sirf label hai; pickCategory ko
 * asal naam (value) hi jata hai. Na-maloom category naam waisa hi dikhta hai. */
const CATEGORY_LABEL_KEYS: Record<string, string> = {
  "Ambient Sound": "home.category.ambientSound",
  "App Manager": "home.category.appManager",
  "App Store & Updater": "home.category.appStoreAndUpdater",
  "Battery": "home.category.battery",
  "Board Game": "home.category.boardGame",
  "Browser": "home.category.browser",
  "Calendar & Agenda": "home.category.calendarAndAgenda",
  "Card Game": "home.category.cardGame",
  "Cast": "home.category.cast",
  "Casual Game": "home.category.casualGame",
  "Clock": "home.category.clock",
  "Cloud Storage & File Sync": "home.category.cloudStorageAndFileSync",
  "Connectivity": "home.category.connectivity",
  "DNS & Hosts": "home.category.dnsAndHosts",
  "Development": "home.category.development",
  "Download": "home.category.download",
  "Draw": "home.category.draw",
  "Educational Game": "home.category.educationalGame",
  "Email": "home.category.email",
  "Emulator": "home.category.emulator",
  "File Encryption & Vault": "home.category.fileEncryptionAndVault",
  "File Manager": "home.category.fileManager",
  "File Transfer": "home.category.fileTransfer",
  "Firewall": "home.category.firewall",
  "Graphics": "home.category.graphics",
  "Habit Tracker": "home.category.habitTracker",
  "Internet": "home.category.internet",
  "Keyboard & IME": "home.category.keyboardAndIME",
  "Launcher": "home.category.launcher",
  "Local Media Player": "home.category.localMediaPlayer",
  "Location Tracker & Sharer": "home.category.locationTrackerAndSharer",
  "Messaging": "home.category.messaging",
  "Multimedia": "home.category.multimedia",
  "Music Practice Tool": "home.category.musicPracticeTool",
  "Navigation": "home.category.navigation",
  "Note": "home.category.note",
  "Notification": "home.category.notification",
  "Online Media Player": "home.category.onlineMediaPlayer",
  "Password & 2FA": "home.category.passwordAnd2FA",
  "Phone & SMS": "home.category.phoneAndSMS",
  "Podcast": "home.category.podcast",
  "Public Transport": "home.category.publicTransport",
  "Puzzle Game": "home.category.puzzleGame",
  "Radio": "home.category.radio",
  "Reading": "home.category.reading",
  "Religion": "home.category.religion",
  "Remote Access": "home.category.remoteAccess",
  "Remote Controller": "home.category.remoteController",
  "Schedule": "home.category.schedule",
  "Science & Education": "home.category.scienceAndEducation",
  "Security": "home.category.security",
  "Social Network": "home.category.socialNetwork",
  "Sport Game": "home.category.sportGame",
  "Sports & Health": "home.category.sportsAndHealth",
  "Strategy Game": "home.category.strategyGame",
  "System": "home.category.system",
  "Task": "home.category.task",
  "Text Editor": "home.category.textEditor",
  "Theming": "home.category.theming",
  "Time Tracker": "home.category.timeTracker",
  "Timer": "home.category.timer",
  "VPN & Proxy": "home.category.vpnAndProxy",
  "Volume": "home.category.volume",
  "Wallet": "home.category.wallet",
  "Wallpaper": "home.category.wallpaper",
  "Weather": "home.category.weather",
  "Word Game": "home.category.wordGame",
  "Writing": "home.category.writing",
};

/** List view ki pasand — localStorage mein save hoti hai. */
const VIEW_MODE_KEY = "maba-view-mode";
type ViewMode = "grid" | "list";

function readViewMode(): ViewMode {
  try {
    if (typeof window === "undefined") return "list";
    return window.localStorage.getItem(VIEW_MODE_KEY) === "grid"
      ? "grid"
      : "list";
  } catch {
    return "list";
  }
}

/** Aaj ki tareekh se seed — roz aik jaisa, kal naya. */
function daySeed(): number {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

/** Deterministic shuffle (mulberry32) — seed se hamesha aik hi tartib. */
function seededPick<T>(items: T[], seed: number, count: number): T[] {
  let s = seed;
  const rand = () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, count);
}

/** Category tile — gol neumorphic icon, neeche chhota label. */
const catBtnClass = (_active: boolean) =>
  "glass-chip flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-bold";
const catIconClass = (_active: boolean) =>
  "flex h-5 w-5 items-center justify-center [&>svg]:h-4 [&>svg]:w-4";
/** Picture wale tile rang — neela, jamni, narangi, gulabi, hara. */
const TILE_GRADIENTS = [
  "linear-gradient(135deg,#38bdf8,#2563eb)",
  "linear-gradient(135deg,#a855f7,#7c3aed)",
  "linear-gradient(135deg,#fb923c,#ea580c)",
  "linear-gradient(135deg,#f472b6,#db2777)",
  "linear-gradient(135deg,#4ade80,#16a34a)",
];
const ROW_GRADIENTS = [
  "linear-gradient(135deg,#f472b6,#db2777)",
  "linear-gradient(135deg,#4ade80,#16a34a)",
  "linear-gradient(135deg,#fb923c,#ea580c)",
  "linear-gradient(135deg,#38bdf8,#2563eb)",
  "linear-gradient(135deg,#a855f7,#7c3aed)",
];

/** Category ka chhota SVG icon — naam ke keyword se chuno. */
function CategoryIcon({ name }: { name: string }) {
  const n = name.toLowerCase();
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "h-6 w-6",
    "aria-hidden": true,
  };
  if (n.includes("game")) {
    return (
      <svg {...common}>
        <path d="M17.3 5H6.7a4.7 4.7 0 0 0-4.6 5.6l1 5A3.5 3.5 0 0 0 6.5 19h11a3.5 3.5 0 0 0 3.4-3.4l1-5A4.7 4.7 0 0 0 17.3 5Z" />
        <path d="M6 12h4M8 10v4M15 13h.01M18 11h.01" />
      </svg>
    );
  }
  if (n.includes("system")) {
    return (
      <svg {...common}>
        <rect x="5" y="5" width="14" height="14" rx="2" />
        <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
        <path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" />
      </svg>
    );
  }
  if (
    n.includes("internet") ||
    n.includes("connect") ||
    n.includes("vpn") ||
    n.includes("proxy")
  ) {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18" />
        <path d="M12 3c2.5 2.6 3.9 5.7 3.9 9s-1.4 6.4-3.9 9c-2.5-2.6-3.9-5.7-3.9-9S9.5 5.6 12 3Z" />
      </svg>
    );
  }
  if (
    n.includes("security") ||
    n.includes("password") ||
    n.includes("encrypt") ||
    n.includes("vault")
  ) {
    return (
      <svg {...common}>
        <path d="M12 3l7 3v5c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6l7-3z" />
        <path d="M9 12l2 2 4-4" />
      </svg>
    );
  }
  if (
    n.includes("education") ||
    n.includes("science") ||
    n.includes("reading") ||
    n.includes("writing") ||
    n.includes("note") ||
    n.includes("text")
  ) {
    return (
      <svg {...common}>
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
      </svg>
    );
  }
  if (n.includes("navigation")) {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="M15.5 8.5l-2 5-5 2 2-5 5-2Z" />
      </svg>
    );
  }
  if (n.includes("email")) {
    return (
      <svg {...common}>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 7l9 6 9-6" />
      </svg>
    );
  }
  if (
    n.includes("file") ||
    n.includes("cloud") ||
    n.includes("storage") ||
    n.includes("transfer")
  ) {
    return (
      <svg {...common}>
        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
      </svg>
    );
  }
  if (n.includes("time") || n.includes("task")) {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    );
  }
  if (n.includes("keyboard")) {
    return (
      <svg {...common}>
        <rect x="3" y="6" width="18" height="12" rx="2" />
        <path d="M7 10h.01M11 10h.01M15 10h.01M17 10h.01M7 14h10" />
      </svg>
    );
  }
  if (n.includes("sport") || n.includes("health")) {
    return (
      <svg {...common}>
        <path d="M3 12h4l3 8 4-16 3 8h4" />
      </svg>
    );
  }
  if (n.includes("development") || n.includes("code")) {
    return (
      <svg {...common}>
        <path d="M8 6l-5 6 5 6M16 6l5 6-5 6" />
      </svg>
    );
  }
  if (
    n.includes("multimedia") ||
    n.includes("video") ||
    n.includes("music") ||
    n.includes("radio")
  ) {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="M10 8.5l6 3.5-6 3.5v-7Z" />
      </svg>
    );
  }
  if (n.includes("graphic") || n.includes("photo")) {
    return (
      <svg {...common}>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="9" cy="10" r="1.5" />
        <path d="M3 16l5-5 4 4 3-3 6 6" />
      </svg>
    );
  }
  // Sab / fallback — grid icon.
  return (
    <svg {...common}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

/**
 * F-Droid Apps section — free open-source apps, download isi store se.
 * Tile par tap karne se detail page (/fdroid/<package>) khulta hai;
 * wahan Install dabane par APK /api/fdroid-download se (apna domain)
 * gol progress ring ke saath download hoti hai — user kahin bahar
 * nahi jata. Icons F-Droid repo se images hain.
 *
 * Homepage sections (App of the Day, Trending, Nayi Apps, Haal hi mein
 * dekhi) sirf tab dikhte hain jab koi search/filter na ho.
 */
export default function FdroidSection() {
  const { t } = useLanguage();
  const [apps, setApps] = useState<FdroidApp[]>([]);
  const [total, setTotal] = useState(0);
  const [source, setSource] = useState<"live" | "snapshot">("live");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  // 36 se shuru — pehle 60 cards + curated rows mil kar 120+ cards
  // aur icons render hotay thay, low-end phone par lag hota tha.
  const [limit, setLimit] = useState(36);
  const [categories, setCategories] = useState<{ name: string; count: number }[]>([]);
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<SortKey>("");
  const [smallOnly, setSmallOnly] = useState(false);
  const [wishlistMode, setWishlistMode] = useState(false);
  const wishlistCount = useWishlistCount();
  const [downloadsMode, setDownloadsMode] = useState(false);
  const [downloadsCount, setDownloadsCount] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [newApps, setNewApps] = useState<FdroidApp[]>([]);
  const [recentApps, setRecentApps] = useState<FdroidApp[]>([]);
  // Curated rows ki apps — main paginated list (pehle 100, naam ki
  // tartib) mein aksar nahi hoti, is liye in ke package ids se alag
  // se fetch karo (neeche loadCurated dekho).
  const [editorsApps, setEditorsApps] = useState<FdroidApp[]>([]);
  const [collectionApps, setCollectionApps] = useState<FdroidApp[]>([]);
  const [popularApps, setPopularApps] = useState<FdroidApp[]>([]);
  // 15 second mein jawab na aaye to spinner ki jagah error + retry dikhao —
  // browser ka fetch khud kabhi timeout nahi karta, is liye ye zaroori hai.
  const FETCH_TIMEOUT_MS = 15_000;
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  // Search history — search mukammal hote hi save karo (nayee pehle, 8).
  useEffect(() => {
    if (debouncedSearch) pushSearchHistory(debouncedSearch);
  }, [debouncedSearch]);

  // Search history + downloads count + view mode — localStorage se.
  useEffect(() => {
    setSearchHistory(getSearchHistory());
    setDownloadsCount(getDownloadHistory().length);
    setViewMode(readViewMode());
    const syncHistory = () => setSearchHistory(getSearchHistory());
    const syncDownloads = () =>
      setDownloadsCount(getDownloadHistory().length);
    window.addEventListener("maba:search-history-changed", syncHistory);
    window.addEventListener("maba:downloads-changed", syncDownloads);
    return () => {
      window.removeEventListener("maba:search-history-changed", syncHistory);
      window.removeEventListener("maba:downloads-changed", syncDownloads);
    };
  }, []);

  const load = useCallback(async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      const modeList = wishlistMode
        ? getWishlist()
        : downloadsMode
          ? getDownloadHistory().map((d) => d.package)
          : null;
      if (modeList) {
        if (modeList.length === 0) {
          if (aliveRef.current) {
            setApps([]);
            setTotal(0);
            setLoading(false);
          }
          return;
        }
        params.set("packages", modeList.join(","));
      } else {
        if (debouncedSearch) params.set("q", debouncedSearch);
        if (category) params.set("category", category);
        if (sort) params.set("sort", sort);
        if (smallOnly) params.set("small", "1");
        params.set("limit", String(limit));
      }
      let data = await apiJson<FdroidResponse & { offline?: boolean }>(
        await fetch(`/api/fdroid?${params.toString()}`, {
          signal: ctrl.signal,
        }),
        t("home.errorLoadAppsRetry"),
      );
      // Purana service worker slow catalog par khaali offline jawab de
      // sakta tha — aik dafa dobara try karo (server ab warm hoga),
      // warna Sab grid baghair search ke khaali dikhta tha.
      if (data.offline && !modeList) {
        await new Promise((r) => setTimeout(r, 3000));
        data = await apiJson<FdroidResponse & { offline?: boolean }>(
          await fetch(`/api/fdroid?${params.toString()}`, {
            signal: ctrl.signal,
          }),
          t("home.errorLoadAppsRetry"),
        );
      }
      if (!aliveRef.current) return;
      setApps(Array.isArray(data.apps) ? data.apps : []);
      setTotal(data.total ?? 0);
      setSource(data.source ?? "live");
      if (Array.isArray(data.categories)) setCategories(data.categories);
    } catch (e) {
      if (!aliveRef.current) return;
      setError(
        e instanceof DOMException && e.name === "AbortError"
          ? t("home.errorLoadTimeout")
          : e instanceof Error
            ? e.message
            : t("home.errorLoadApps"),
      );
    } finally {
      clearTimeout(timer);
      if (aliveRef.current) setLoading(false);
    }
  }, [debouncedSearch, limit, category, sort, smallOnly, wishlistMode, downloadsMode, t]);

  useEffect(() => {
    void load();
  }, [load]);

  // Nayi Apps — aik dafa load karo (sort=newest, 8 apps).
  useEffect(() => {
    let cancelled = false;
    async function loadNew() {
      try {
        const data = await apiJson<FdroidResponse>(
          await fetch("/api/fdroid?sort=newest&limit=8"),
          t("home.errorLoadNewApps"),
        );
        if (!cancelled && Array.isArray(data.apps)) setNewApps(data.apps);
      } catch {
        // Nayi Apps row na dikhe to koi harj nahi — main list phir bhi hai.
      }
    }
    // Below-fold row hai — pehle paint ke baad load karo.
    const timer = setTimeout(() => void loadNew(), 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [t]);

  // Curated rows (MABA ki Pasand, Collections, Trending) — in ki apps
  // main list mein nahi hoti, is liye package ids se alag se fetch
  // karo. Koi fetch fail ho jaye to us ki row khamoshi se chhupi rahegi.
  useEffect(() => {
    let cancelled = false;
    async function loadCurated() {
      const fetchPackages = async (
        packages: string[],
      ): Promise<FdroidApp[]> => {
        const data = await apiJson<FdroidResponse>(
          await fetch(
            `/api/fdroid?packages=${packages.map(encodeURIComponent).join(",")}`,
          ),
          t("home.errorLoadCurated"),
        );
        return Array.isArray(data.apps) ? data.apps : [];
      };
      // Teen alag fetch ki jagah aik hi fetch — saaray curated
      // packages aik dafa mangwa kar rows mein baant do (lag fix).
      const allPackages = [
        ...new Set([
          ...EDITORS_CHOICE_PACKAGES,
          ...COLLECTIONS.flatMap((c) => c.packages),
          ...POPULAR_PACKAGES,
        ]),
      ];
      const all = await fetchPackages(allPackages).catch(
        () => [] as FdroidApp[],
      );
      if (cancelled) return;
      const byPackage = new Map(all.map((a) => [a.package, a]));
      const pick = (packages: string[]) =>
        packages
          .map((pkg) => byPackage.get(pkg))
          .filter((a): a is FdroidApp => Boolean(a));
      setEditorsApps(pick(EDITORS_CHOICE_PACKAGES));
      setCollectionApps(pick(COLLECTIONS.flatMap((c) => c.packages)));
      setPopularApps(pick(POPULAR_PACKAGES));
    }
    void loadCurated();
    return () => {
      cancelled = true;
    };
  }, [t]);

  // Haal hi mein dekhi — localStorage se packages, phir un ki details.
  const loadRecent = useCallback(async () => {
    const list = getRecentlyViewed();
    if (list.length === 0) {
      setRecentApps([]);
      return;
    }
    try {
      const data = await apiJson<FdroidResponse>(
        await fetch(
          `/api/fdroid?packages=${list.map(encodeURIComponent).join(",")}`,
        ),
        t("home.errorLoadRecent"),
      );
      if (Array.isArray(data.apps)) setRecentApps(data.apps);
    } catch {
      // Row chhupi rahegi.
    }
  }, [t]);

  useEffect(() => {
    const timer = setTimeout(() => void loadRecent(), 900);
    const sync = () => void loadRecent();
    window.addEventListener("maba:recent-changed", sync);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("maba:recent-changed", sync);
    };
  }, [loadRecent]);

  const showSections =
    !debouncedSearch &&
    !category &&
    !sort &&
    !smallOnly &&
    !wishlistMode &&
    !downloadsMode;

  // Search suggestions — type karte hi loaded list se 6 naam.
  const suggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q.length < 2) return [];
    return apps
      .filter((a) => a.name.toLowerCase().includes(q))
      .slice(0, 6);
  }, [search, apps]);

  // App of the Day — package naam ki tartib par seed, taake roz aik
  // app ho aur list ki limit badalne se na badle.
  const appOfTheDay = useMemo(() => {
    if (apps.length === 0) return null;
    const ordered = [...apps].sort((a, b) =>
      a.package.localeCompare(b.package),
    );
    return seededPick(ordered, daySeed(), 1)[0] ?? null;
  }, [apps]);

  // Aaj ki Trending — mashhoor apps mein se rozana 8 (seeded). Pehle
  // alag se fetch ki hui popular list se chuno; woh na mile to hi
  // main list se fallback.
  const trending = useMemo(() => {
    if (popularApps.length >= 4) return seededPick(popularApps, daySeed(), 8);
    if (apps.length === 0) return [];
    return seededPick(apps, daySeed() + 1, 8);
  }, [popularApps, apps]);

  // MABA ki Pasand — Editor's Choice (alaga se fetch ki hui apps).
  const editorsChoice = useMemo(() => {
    if (editorsApps.length === 0) return [];
    const byPackage = new Map(editorsApps.map((a) => [a.package, a]));
    return EDITORS_CHOICE_PACKAGES.map((p) => byPackage.get(p)).filter(
      (a): a is FdroidApp => Boolean(a),
    );
  }, [editorsApps]);

  // Collections — har collection mein sirf maujood apps (kam se kam 3).
  const collections = useMemo(() => {
    if (collectionApps.length === 0) return [];
    const byPackage = new Map(collectionApps.map((a) => [a.package, a]));
    return COLLECTIONS.map((c) => ({
      titleKey: c.titleKey,
      apps: c.packages
        .map((p) => byPackage.get(p))
        .filter((a): a is FdroidApp => Boolean(a)),
    })).filter((c) => c.apps.length >= 3);
  }, [collectionApps]);

  const gamesApps = useMemo(
    () =>
      apps
        .filter((a) => a.categories?.some((c) => /game/i.test(c)))
        .slice(0, 12),
    [apps],
  );

  const pickCategory = (name: string) => {
    setWishlistMode(false);
    setDownloadsMode(false);
    setCategory(name);
  };

  // Picture wali pehli 5 tiles — asal catalog categories se judi hui.
  const findCategory = (pattern: RegExp) =>
    categories.find((c) => pattern.test(c.name))?.name ?? "";
  const pictureTiles = [
    { label: t("home.categoryAll"), icon: "Sab", value: "" },
    { label: t("home.tileGames"), icon: "Games", value: findCategory(/game/i) },
    { label: t("home.tileApps"), icon: "Apps", value: findCategory(/system/i) },
    { label: t("home.tileMovies"), icon: "Multimedia", value: findCategory(/multimedia|video|media/i) },
    { label: t("home.tileBooks"), icon: "Reading", value: findCategory(/reading|education/i) },
  ];

  const setView = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(VIEW_MODE_KEY, mode);
    } catch {
      // ignore
    }
  };

  return (
    <section>
      {/* Approved fold design hero (2026-12-26) */}
      <FoldHero
        total={total}
        popular={trending.slice(0, 6).map((a) => ({ name: a.name, package: a.package, icon: a.icon }))}
        onSearch={() => {
          const el = document.getElementById("fdroid-search");
          el?.scrollIntoView({ behavior: "smooth", block: "center" });
          setTimeout(() => el?.focus(), 350);
        }}
        onGames={() => {
          const c = findCategory(/game/i);
          if (c) pickCategory(c);
          document
            .getElementById("sab-apps")
            ?.scrollIntoView({ behavior: "smooth" });
        }}
      />
      {/* App search */}
      <div className="relative z-30 mt-5">
        <div className="glass-search flex items-center gap-2 rounded-full px-4 py-1.5">
          <svg
            aria-hidden
            className="h-5 w-5 shrink-0 text-sky-200/70"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.3-4.3" />
          </svg>
          <label htmlFor="fdroid-search" className="sr-only">
            {t("home.searchApps")}
          </label>
          <input
            id="fdroid-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() =>
              setTimeout(() => setSearchFocused(false), 150)
            }
            placeholder={t("home.searchAppsPlaceholder")}
            autoComplete="off"
            className="w-full bg-transparent py-2 text-sm text-white outline-none placeholder:text-sky-200/50"
          />
          {!search ? (
            <svg aria-hidden className="h-5 w-5 shrink-0 text-cyan-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="9" y="2" width="6" height="12" rx="3" />
              <path d="M5 10a7 7 0 0 0 14 0" />
              <path d="M12 19v3" />
            </svg>
          ) : null}
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label={t("home.clearSearch")}
              className="rounded-full bg-sky-400/15 px-2.5 py-1 text-xs font-bold text-sky-100"
            >
              ✕
            </button>
          ) : null}
        </div>

        {/* Search suggestions — type karte hi naam ki list */}
        {searchFocused && search.trim().length >= 2 && suggestions.length > 0 ? (
          <div
            className="glass-strong absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-[2rem]"
            onMouseDown={(e) => e.preventDefault()}
          >
            {suggestions.map((a) => (
              <Link
                key={a.package}
                href={`/fdroid/${encodeURIComponent(a.package)}`}
                className="flex items-center gap-3 px-4 py-2.5 text-left transition hover:bg-sky-400/15"
              >
                {a.icon ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={a.icon}
                    alt=""
                    aria-hidden
                    loading="lazy"
                    decoding="async"
                    width={32}
                    height={32}
                    className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-line"
                  />
                ) : (
                  <span
                    aria-hidden
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-navy-deep text-sm font-extrabold text-white"
                  >
                    {initialsOf(a.name)}
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold text-ink">
                    {a.name}
                  </span>
                  <span className="block truncate text-xs text-ink/50">
                    v{a.version} • {formatSize(a.size)}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        ) : null}

        {/* Search history — khaali search par pichli searches */}
        {searchFocused && search === "" && searchHistory.length > 0 ? (
          <div className="mt-2 flex flex-wrap items-center gap-2 px-1">
            <span className="text-xs font-semibold text-sky-200/70">
              {t("home.recentSearches")}
            </span>
            {searchHistory.map((q) => (
              <button
                key={q}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setSearch(q)}
                className="glass-chip rounded-full px-3 py-1.5 text-xs font-bold"
              >
                {q}
              </button>
            ))}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => clearSearchHistory()}
              className="rounded-full px-3 py-1.5 text-xs font-bold text-cyan-300"
            >
              {t("home.clear")}
            </button>
          </div>
        ) : null}
      </div>


      {/* Category tiles — picture jaisi ek row: All, Games, Apps, Movies, Books */}
      <div
        className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-2"
        role="group"
        aria-label={t("home.categories")}
      >
        {pictureTiles.map((tile) => {
          // Bug fix: categories load honay se pehle baaki tiles ki
          // value "" hoti thi, is liye saaray chips aik saath active
          // (cyan) dikhtay thay. Sirf "Sab" hi "" par active ho.
          const active =
            !wishlistMode &&
            !downloadsMode &&
            (tile.icon === "Sab"
              ? category === ""
              : tile.value !== "" && category === tile.value);
          return (
            <button
              key={tile.label}
              type="button"
              onClick={() => {
                if (tile.icon !== "Sab" && !tile.value) return;
                pickCategory(tile.value);
              }}
              aria-pressed={active}
              className={catBtnClass(active)}
            >
              <span className={catIconClass(active)}>
                <CategoryIcon name={tile.icon} />
              </span>
              <span className="truncate leading-tight">{tile.label}</span>
            </button>
          );
        })}
        {categories
          .filter((c) => !pictureTiles.some((tile) => tile.value === c.name))
          .slice(0, 12)
          .map((c, i) => {
            const active = !wishlistMode && !downloadsMode && category === c.name;
            return (
              <button
                key={c.name}
                type="button"
                onClick={() => pickCategory(c.name)}
                aria-pressed={active}
                className={catBtnClass(active)}
              >
                <span className={catIconClass(active)}>
                  <CategoryIcon name={c.name} />
                </span>
                <span className="truncate leading-tight">
                  {CATEGORY_LABEL_KEYS[c.name] ? t(CATEGORY_LABEL_KEYS[c.name]) : c.name}
                </span>
              </button>
            );
          })}
        <button
          type="button"
          onClick={() => {
            setCategory("");
            setDownloadsMode(false);
            setWishlistMode((v) => !v);
          }}
          aria-pressed={wishlistMode}
          className={catBtnClass(wishlistMode)}
        >
          <span className={catIconClass(wishlistMode)}>
            <svg aria-hidden className="h-6 w-6" viewBox="0 0 24 24" fill={wishlistMode ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
            </svg>
          </span>
          <span className="truncate leading-tight">
            {t("home.wishlist")}{wishlistCount > 0 ? ` ${wishlistCount}` : ""}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            setCategory("");
            setWishlistMode(false);
            setDownloadsMode((v) => !v);
          }}
          aria-pressed={downloadsMode}
          className={catBtnClass(downloadsMode)}
        >
          <span className={catIconClass(downloadsMode)}>
            <svg aria-hidden className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 4v12" />
              <path d="M6 10l6 6 6-6" />
              <path d="M4 20h16" />
            </svg>
          </span>
          <span className="truncate leading-tight">
            {t("home.downloads")}{downloadsCount > 0 ? ` ${downloadsCount}` : ""}
          </span>
        </button>
      </div>

      {/* NEXT GEN hero — Glassmorphism reference jaisa glass card, chamakta gola */}
      {showSections && appOfTheDay ? (
        <div className="rang-aaj relative mt-3 overflow-hidden rounded-[1.8rem] p-5">
          <div aria-hidden className="glass-orb pointer-events-none absolute -right-6 top-6 h-44 w-44 rounded-full" />
          <div className="relative max-w-[68%]">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-cyan-300">
              Next Gen
            </span>
            <span className="mt-1.5 block text-[1.9rem] font-black leading-[1.05] tracking-tight text-white">
              Explore
              <br />
              Beyond Limits
            </span>
            <span className="mt-2 block text-sm font-semibold text-sky-200">
              Premium Apps &amp; Games
            </span>
            <span className="mt-1 block truncate text-xs font-bold text-sky-200/80">
              {t("home.appOfTheDay")}: {appOfTheDay.name} • {t("home.freeLabel")} • {formatSize(appOfTheDay.size)} • v{appOfTheDay.version}
            </span>
            <div className="mt-4 flex items-center gap-2">
              <Link
                href={`/fdroid/${encodeURIComponent(appOfTheDay.package)}`}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-cyan-300 to-sky-500 px-6 py-2.5 text-sm font-extrabold text-sky-950 shadow-[0_0_12px_rgba(34,211,238,.5)]"
              >
                Explore
                <svg aria-hidden className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg>
              </Link>
              <WishlistButton pkg={appOfTheDay.package} className="relative right-auto top-auto" />
            </div>
          </div>
          <Link href={`/fdroid/${encodeURIComponent(appOfTheDay.package)}`} className="absolute bottom-5 right-5" aria-label={appOfTheDay.name}>
            {appOfTheDay.icon ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={appOfTheDay.icon}
                alt={t("home.appIconAlt", { name: appOfTheDay.name })}
                decoding="async"
                width={64}
                height={64}
                className="block h-16 w-16 rounded-[1.2rem] bg-white/90 object-cover p-1 shadow-[0_8px_18px_rgba(0,0,0,.35)] ring-1 ring-sky-200/60"
              />
            ) : (
              <span className="flex h-16 w-16 items-center justify-center rounded-[1.2rem] bg-sky-400/20 text-2xl font-black text-cyan-200 ring-1 ring-sky-200/50" aria-hidden>
                {initialsOf(appOfTheDay.name)}
              </span>
            )}
          </Link>
          <div aria-hidden className="relative mt-5 flex items-center gap-1.5">
            <span className="h-1.5 w-5 rounded-full bg-cyan-300" />
            <span className="h-1.5 w-1.5 rounded-full bg-white/40" />
            <span className="h-1.5 w-1.5 rounded-full bg-white/40" />
            <span className="h-1.5 w-1.5 rounded-full bg-white/40" />
          </div>
        </div>
      ) : null}

      {/* Popular Apps — glass cards, icon upar, naam, cyan Install */}
      {showSections && trending.length > 0 ? (
        <div className="mt-7">
          <div className="flex items-end justify-between">
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
              {t("home.popularApps")}
            </h2>
            <a href="#sab-apps" className="text-sm font-bold text-[#66752e]">
              {t("common.seeAll")}
            </a>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2.5 sm:grid-cols-5">
            {trending.slice(0, 8).map((app) => (
              <Link
                key={app.package}
                href={`/fdroid/${encodeURIComponent(app.package)}`}
                className="flex flex-col items-center rounded-[1.3rem] bg-white px-1.5 pb-2.5 pt-3 text-center"
              >
                {app.icon ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={app.icon} alt="" aria-hidden loading="lazy" decoding="async" width={48} height={48} className="h-12 w-12 shrink-0 rounded-[0.9rem] object-cover ring-1 ring-sky-200/40" />
                ) : (
                  <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[0.9rem] bg-gradient-to-br from-cyan-400 to-blue-600 text-lg font-extrabold text-white">
                    {initialsOf(app.name)}
                  </span>
                )}
                <span className="mt-2 line-clamp-1 block w-full truncate text-[12px] font-bold text-slate-900">{app.name}</span>
                <span className="mt-0.5 block text-[10px] font-semibold text-slate-500">
                  {t("home.freeLabel")} • {formatSize(app.size)}
                </span>
                <span
                  aria-hidden
                  className="rang-install mt-2 w-full rounded-full px-1 py-1.5 text-center text-[11px] font-extrabold"
                >
                  {t("home.installShort")}
                </span>
              </Link>
            ))}
          </div>
          {/* Do chhote feature cards — Games aur Tools categories */}
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => { const c = findCategory(/game/i); if (c) pickCategory(c); }}
              className="relative overflow-hidden rounded-[1.3rem] bg-white px-4 py-4 text-left"
            >
              <span aria-hidden className="glass-orb pointer-events-none absolute -right-5 -top-7 h-24 w-24 rounded-full opacity-70" />
              <span className="relative block text-[15px] font-extrabold text-slate-900">{t("home.tileGames")}</span>
              <span className="relative mt-0.5 block text-[11px] font-semibold text-slate-500">{t("home.freeLabel")}</span>
            </button>
            <button
              type="button"
              onClick={() => { const c = findCategory(/system|tool/i); if (c) pickCategory(c); }}
              className="relative overflow-hidden rounded-[1.3rem] bg-white px-4 py-4 text-left"
            >
              <span aria-hidden className="glass-orb pointer-events-none absolute -right-5 -top-7 h-24 w-24 rounded-full opacity-70" />
              <span className="relative block text-[15px] font-extrabold text-slate-900">AI Tools</span>
              <span className="relative mt-0.5 block text-[11px] font-semibold text-slate-500">{t("home.freeLabel")} • {t("home.tileApps")}</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Apni App Release Karo — bara glowing glass button */}
      <Link
        href="/release"
        className="glass-release mt-5 flex items-center justify-center gap-2.5 rounded-[1.4rem] px-4 py-4 text-white"
      >
        <svg aria-hidden className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 16V4" />
          <path d="m6 10 6-6 6 6" />
          <path d="M4 20h16" />
        </svg>
        <span className="text-base font-extrabold leading-tight">{t("release.title")}</span>
      </Link>

      {/* Ads — sirf aik chhota banner, Popular Apps ke neeche.
          Abhi band hai, kuch nazar nahi aata (AdSlot.tsx dekho). */}
      {showSections ? <AdSlot /> : null}

      {showSections && gamesApps.length > 0 ? (
        <div id="games-section" className="perf-section mt-8 scroll-mt-4"><div className="flex items-end justify-between"><h2 className="text-lg font-extrabold tracking-tight text-slate-900">Games</h2></div>
        <div className="no-scrollbar mt-3 flex items-stretch gap-3 overflow-x-auto pb-1">{gamesApps.map((app,i)=>(<div key={app.package} className="w-[6.5rem] shrink-0 sm:w-28"><FdroidTile app={app} index={i} /></div>))}</div></div>
      ) : null}
      {/* Nayi Apps */}
      {showSections && newApps.length > 0 ? (
        <div className="perf-section mt-8">
          <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
            {t("home.newApps")}
          </h2>
          <div className="no-scrollbar mt-3 flex items-stretch gap-3 overflow-x-auto pb-1">
            {newApps.map((app, i) => (
              <div key={app.package} className="w-[6.5rem] shrink-0 sm:w-28">
                <FdroidTile app={app} index={i} />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* MABA ki Pasand — Editor's Choice */}
      {showSections && editorsChoice.length > 0 ? (
        <div className="perf-section mt-8 rounded-[2rem] bg-white px-4 py-5 ring-1 ring-violet-100">
          <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
            {t("home.editorsChoice")}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {t("home.editorsChoiceSub")}
          </p>
          <div className="no-scrollbar mt-3 flex items-stretch gap-3 overflow-x-auto pb-1">
            {editorsChoice.map((app, i) => (
              <div key={app.package} className="w-[6.5rem] shrink-0 sm:w-28">
                <FdroidTile app={app} index={i} />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Collections */}
      {showSections
        ? collections.map((c) => (
            <div key={c.titleKey} className="perf-section mt-8">
              <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
                {t(c.titleKey)}
              </h2>
              <div className="no-scrollbar mt-3 flex items-stretch gap-3 overflow-x-auto pb-1">
                {c.apps.map((app, i) => (
                  <div key={app.package} className="w-[6.5rem] shrink-0 sm:w-28">
                    <FdroidTile app={app} index={i} />
                  </div>
                ))}
              </div>
            </div>
          ))
        : null}

      {/* Haal hi mein dekhi */}
      {showSections && recentApps.length > 0 ? (
        <div className="perf-section mt-8">
          <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
            {t("home.recentlyViewed")}
          </h2>
          <div className="no-scrollbar mt-3 flex items-stretch gap-3 overflow-x-auto pb-1">
            {recentApps.map((app, i) => (
              <div key={app.package} className="w-[6.5rem] shrink-0 sm:w-28">
                <FdroidTile app={app} index={i} />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div id="sab-apps" className="mt-8 flex scroll-mt-4 items-end justify-between">
        <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
          {t("home.allApps")}
        </h2>
      </div>

      {/* Sort + chhoti apps filter */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label htmlFor="fdroid-sort" className="sr-only">
          {t("home.sortLabel")}
        </label>
        <select
          id="fdroid-sort"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          className="neo-chip rounded-full px-4 py-2 text-sm font-bold text-ink/80 outline-none"
        >
          {SORT_OPTIONS.map((o) => (
            <option
              key={o.value}
              value={o.value}
              style={{ backgroundColor: "#06204d", color: "#f0f9ff" }}
            >
              {t(o.labelKey)}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setSmallOnly((v) => !v)}
          aria-pressed={smallOnly}
          className={`rounded-full px-4 py-2 text-sm font-bold transition ${
            smallOnly
              ? "bg-primary text-white shadow-[0_0_16px_rgba(47,47,126,0.22)]"
              : "neo-chip text-ink/75 hover:text-ink"
          }`}
        >
          {t("home.smallApps")}
        </button>
        {/* Grid / List view */}
        <div
          className="neo-inset inline-flex rounded-full p-1"
          role="group"
          aria-label={t("home.viewModeLabel")}
        >
          <button
            type="button"
            onClick={() => setView("grid")}
            aria-pressed={viewMode === "grid"}
            aria-label={t("home.gridView")}
            title={t("home.gridView")}
            className={`flex items-center justify-center rounded-full p-2 transition ${
              viewMode === "grid"
                ? "bg-primary text-white"
                : "text-ink/60 hover:text-ink"
            }`}
          >
            <svg
              aria-hidden
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setView("list")}
            aria-pressed={viewMode === "list"}
            aria-label={t("home.listView")}
            title={t("home.listView")}
            className={`flex items-center justify-center rounded-full p-2 transition ${
              viewMode === "list"
                ? "bg-primary text-white"
                : "text-ink/60 hover:text-ink"
            }`}
          >
            <svg
              aria-hidden
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M8 6h13" />
              <path d="M8 12h13" />
              <path d="M8 18h13" />
              <path d="M3.5 6h.01" />
              <path d="M3.5 12h.01" />
              <path d="M3.5 18h.01" />
            </svg>
          </button>
        </div>
        {wishlistMode ? (
          <span className="text-xs font-semibold text-ink/50">
            {t(total === 1 ? "home.wishlistCountOne" : "home.wishlistCountMany", { count: total })}
          </span>
        ) : null}
        {downloadsMode ? (
          <span className="text-xs font-semibold text-ink/50">
            {t(total === 1 ? "home.downloadsCountOne" : "home.downloadsCountMany", { count: total })}
          </span>
        ) : null}
      </div>

      {loading ? (
        <Spinner label={t("home.loadingLabel")} />
      ) : error ? (
        <div className="mt-6">
          <ErrorBox message={error} onRetry={() => void load()} />
        </div>
      ) : apps.length === 0 ? (
        <p className="mt-4 px-4 py-10 text-center text-sm text-ink/55">
          {wishlistMode
            ? t("home.emptyWishlist")
            : downloadsMode
              ? t("home.emptyDownloads")
              : t("home.emptySearch")}
        </p>
      ) : (
        <>
          {viewMode === "list" ? (
            <div className="mt-3 flex flex-col gap-2.5">
              {apps.map((app, i) => (
                <FdroidTile
                  key={app.package}
                  app={app}
                  index={i}
                  layout="list"
                />
              ))}
            </div>
          ) : (
            <div className="mt-4 grid auto-rows-fr grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {apps.map((app, i) => (
                <FdroidTile key={app.package} app={app} index={i} />
              ))}
            </div>
          )}
          <p className="mt-3 text-center text-xs text-ink/45">
            {t("home.showingCount", { shown: apps.length, total })}
            {source === "snapshot" ? t("home.snapshotNote") : ""}
          </p>
          {!wishlistMode && !downloadsMode && total > apps.length && limit < 100 ? (
            <div className="mt-3 text-center">
              <button
                type="button"
                onClick={() => setLimit((v) => Math.min(v + 36, 100))}
                className="btn-install rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-white"
              >
                {t("home.showMoreApps")}
              </button>
            </div>
          ) : null}
        </>
      )}

      {/* App Request */}
      <div className="perf-section mt-10">
        <AppRequestForm />
      </div>

      {/* Review / Masla Batao — seedha owner ke Admin panel mein */}
      <div className="perf-section mt-4">
        <FeedbackForm />
      </div>
    </section>
  );
}
