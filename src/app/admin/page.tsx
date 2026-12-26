"use client";

/**
 * MABA Admin — poora control dashboard (2026-12-26, Musayyab ka hukum:
 * "Admin app ka saara UI change kar do... app band kar sakoon, app
 * chala sakoon, saare qanoon main apne hisaab se kar sakoon").
 *
 * Tabs: Hisaab / Review / Apps / Users / Appeals / Reviews.
 * Har cheez yahin se: pending app ke screenshots + APK install karke
 * try + approve/reject, live app band/chalu/delete, user
 * approve/reject/ban/unban, appeal ka faisla, feedback.
 *
 * Purana masla: login khatam (401) par poora page sirf error dikhata
 * tha, login ka rasta hi nahi tha — "kuch nazar nahi aa raha".
 * Ab 401 par saaf login screen aati hai.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ErrorBox, Spinner } from "@/components/ui";
import {
  apiErrorMessage,
  formatDate,
  formatSize,
  type AdminAccountItem,
  type ReleaseItem,
} from "@/components/types";

type SourceTotals = { today: number; last7: number; last30: number; all: number };
type StatsResponse = {
  totals: Record<string, SourceTotals>;
  topPackages: { package: string; count: number }[];
  daily: { date: string; downloadSite: number; storeInstall: number; total: number }[];
  recentDownloads: { source: string; package: string | null; country: string | null; createdAt: string }[];
  active: { last30min: number; today: number; last7: number };
  accounts: { total: number; today: number };
};
type FeedbackItem = {
  id: string; type: string; rating: number | null; message: string;
  profile_email: string | null; username: string | null;
  guest_name: string | null; country: string | null; status: string;
  created_at: string; read_at: string | null;
};
type FeedbackResponse = {
  feedback: FeedbackItem[];
  summary: { newCount: number; total: number; averageRating: number | null; ratingCount: number };
};
type AppealItem = {
  id: string; email: string; message: string; status: string;
  created_at: string; decided_at: string | null; decided_note: string | null;
  account_name: string | null; account_username: string | null;
  ban_reason: string | null; auto_banned: boolean;
};

const FEEDBACK_TYPE_LABEL: Record<string, string> = {
  review: "Review", problem: "Masla", request: "Darkhwast", suggestion: "Suggestion",
};
const STATUS_LABEL: Record<string, string> = {
  pending: "Review mein", approved: "Live hai", rejected: "Reject ho gayi", disabled: "Band hai",
};
const ACCOUNT_STATUS_LABEL: Record<string, string> = {
  pending: "Review mein", approved: "Approved", rejected: "Rejected", banned: "Ban hai",
};

function pktTime(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return iso;
  return d.toLocaleString("en-GB", {
    timeZone: "Asia/Karachi", day: "numeric", month: "short",
    hour: "numeric", minute: "2-digit", hour12: true,
  });
}

type Tab = "hisaab" | "review" | "apps" | "users" | "appeals" | "reviews";

/** Ek admin GET — 401/403 ko alag pehchano taake login screen aaye. */
async function adminGet<T>(path: string): Promise<T> {
  const res = await fetch(path, { credentials: "same-origin", cache: "no-store" });
  if (res.status === 401) throw new Error("LOGIN_KHATAM");
  if (res.status === 403) throw new Error("SIRF_OWNER");
  if (!res.ok) throw new Error(await apiErrorMessage(res, "Load nahi ho saka."));
  return (await res.json()) as T;
}

async function adminPost(path: string, body?: unknown): Promise<void> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(body ?? {}),
  });
  if (res.status === 401) throw new Error("LOGIN_KHATAM");
  if (!res.ok) throw new Error(await apiErrorMessage(res, "Kaam nahi ho saka."));
}

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>("hisaab");
  const [gate, setGate] = useState<"loading" | "login" | "owner" | "ok">("loading");
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [acting, setActing] = useState<string | null>(null);

  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [releases, setReleases] = useState<ReleaseItem[]>([]);
  const [accounts, setAccounts] = useState<AdminAccountItem[]>([]);
  const [appeals, setAppeals] = useState<AppealItem[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [feedbackSummary, setFeedbackSummary] = useState<FeedbackResponse["summary"] | null>(null);
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});

  // Chhoti confirm/wajah wali haalat — ek waqt mein ek hi khula.
  const [openBox, setOpenBox] = useState<string | null>(null);
  const [boxText, setBoxText] = useState("");
  const [banDays, setBanDays] = useState("7");
  const [appFilter, setAppFilter] = useState<"sab" | "live" | "band" | "reject">("sab");
  const [userFilter, setUserFilter] = useState<"sab" | "pending" | "ban">("sab");

  const loadAll = useCallback(async () => {
    try {
      const [s, r, a, ap, f] = await Promise.all([
        adminGet<StatsResponse>("/api/admin/stats"),
        adminGet<{ releases: ReleaseItem[] }>("/api/admin/releases"),
        adminGet<{ accounts: AdminAccountItem[] }>("/api/admin/accounts"),
        adminGet<{ appeals: AppealItem[] }>("/api/admin/appeals"),
        adminGet<FeedbackResponse>("/api/admin/feedback"),
      ]);
      setStats(s);
      setReleases(Array.isArray(r.releases) ? r.releases : []);
      setAccounts(Array.isArray(a.accounts) ? a.accounts : []);
      setAppeals(Array.isArray(ap.appeals) ? ap.appeals : []);
      setFeedback(Array.isArray(f.feedback) ? f.feedback : []);
      setFeedbackSummary(f.summary ?? null);
      setLoaded({ all: true });
      setGate("ok");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (msg === "LOGIN_KHATAM") setGate("login");
      else if (msg === "SIRF_OWNER") setGate("owner");
      else {
        setGate("ok");
        setError(msg || "Admin load nahi ho saka.");
      }
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function act(key: string, fn: () => Promise<void>, doneMsg: string) {
    setActing(key);
    setError(null);
    setInfo(null);
    try {
      await fn();
      setInfo(doneMsg);
      setOpenBox(null);
      setBoxText("");
      await loadAll();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Kaam nahi ho saka.";
      if (msg === "LOGIN_KHATAM") setGate("login");
      else setError(msg);
    } finally {
      setActing(null);
    }
  }

  if (gate === "loading") return <Spinner label="Admin load ho raha hai…" />;

  if (gate === "login") {
    return (
      <div className="glass mx-auto max-w-lg rounded-[2rem] p-6 text-center">
        <h1 className="text-xl font-extrabold">Login khatam ho gaya hai</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink/60">
          Admin dekhne ke liye pehle owner account se login karo. Login ke
          baad wapas Admin par aao, sab kuch yahin nazar aayega — pending
          apps, screenshots, APK try, users, sab control.
        </p>
        <Link
          href="/account"
          className="mt-6 inline-flex rounded-full bg-black px-6 py-3 text-sm font-bold text-white"
        >
          Login karo
        </Link>
        <div>
          <button
            type="button"
            onClick={() => { setGate("loading"); void loadAll(); }}
            className="neo-chip mt-3 rounded-full px-5 py-2 text-sm font-bold"
          >
            Dobara check karo
          </button>
        </div>
      </div>
    );
  }

  if (gate === "owner") {
    return (
      <div className="glass mx-auto max-w-lg rounded-[2rem] p-6 text-center">
        <h1 className="text-xl font-extrabold">Sirf owner ke liye hai</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink/60">
          Tum is waqt jis account se login ho wo owner account nahi hai.
          Logout karke owner account se login karo, phir admin khulega.
        </p>
        <Link
          href="/account"
          className="mt-6 inline-flex rounded-full bg-black px-6 py-3 text-sm font-bold text-white"
        >
          Account par jao
        </Link>
      </div>
    );
  }

  const pending = releases.filter((r) => r.status === "pending");
  const live = releases.filter((r) => r.status === "approved");
  const band = releases.filter((r) => r.status === "disabled");
  const pendingUsers = accounts.filter((a) => a.status === "pending");
  const pendingAppeals = appeals.filter((a) => a.status === "pending");
  const emptyTotals: SourceTotals = { today: 0, last7: 0, last30: 0, all: 0 };
  const webTotals = stats?.totals["download-site"] ?? emptyTotals;
  const storeTotals = stats?.totals["store-install"] ?? emptyTotals;
  const kulDownloads = webTotals.all + storeTotals.all;

  const tabs: { id: Tab; label: string; badge: number }[] = [
    { id: "hisaab", label: "Hisaab", badge: 0 },
    { id: "review", label: "Review", badge: pending.length },
    { id: "apps", label: "Apps", badge: band.length },
    { id: "users", label: "Users", badge: pendingUsers.length },
    { id: "appeals", label: "Appeals", badge: pendingAppeals.length },
    { id: "reviews", label: "Reviews", badge: feedbackSummary?.newCount ?? 0 },
  ];

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">MABA Admin</h1>
          <p className="mt-0.5 text-sm text-ink/55">
            Poora control tumhare haath mein — app band/chalu, user ban/unban,
            review, sab yahin se.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="neo-chip shrink-0 rounded-full px-4 py-2 text-sm font-bold"
        >
          Refresh
        </button>
      </div>

      {info ? (
        <p className="mt-4 rounded-[1.5rem] bg-[#eef2df] px-4 py-3 text-sm font-semibold text-[#42501a]">
          {info}
        </p>
      ) : null}
      {error ? (
        <div className="mt-4">
          <ErrorBox message={error} onRetry={() => void loadAll()} />
        </div>
      ) : null}

      {/* Upar ka hisaab — asli numbers */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Kul accounts", value: stats?.accounts.total ?? accounts.length, sub: `Aaj naye: ${stats?.accounts.today ?? 0}` },
          { label: "Kul downloads", value: kulDownloads, sub: `Aaj: ${webTotals.today + storeTotals.today}` },
          { label: "Review mein apps", value: pending.length, sub: `Live: ${live.length} • Band: ${band.length}` },
          { label: "Active users", value: stats?.active.today ?? 0, sub: `Abhi 30 min: ${stats?.active.last30min ?? 0}` },
        ].map((c) => (
          <div key={c.label} className="glass rounded-[1.5rem] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-ink/50">{c.label}</p>
            <p className="mt-1 text-3xl font-black">{c.value.toLocaleString("en-US")}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-ink/50">{c.sub}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="mt-5 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Admin sections">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`relative shrink-0 rounded-full px-4 py-2.5 text-sm font-bold transition ${
              tab === t.id ? "bg-black text-white" : "neo-chip"
            }`}
          >
            {t.label}
            {t.badge > 0 ? (
              <span className="ml-1.5 rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-black text-white">
                {t.badge}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* ---------- HISAAB ---------- */}
      {tab === "hisaab" ? (
        <section className="glass mt-4 rounded-[2rem] p-5">
          <h2 className="text-lg font-extrabold">Downloads ka hisaab</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {[
              { title: "Website se downloads", totals: webTotals },
              { title: "Store mein installs", totals: storeTotals },
            ].map(({ title, totals }) => (
              <div key={title} className="neo-inset rounded-[1.5rem] p-4">
                <p className="text-sm font-bold text-ink/70">{title}</p>
                <p className="mt-1 text-4xl font-black">{totals.all.toLocaleString("en-US")}</p>
                <p className="text-xs font-semibold text-ink/50">
                  Aaj {totals.today} • 7 din {totals.last7} • 30 din {totals.last30}
                </p>
              </div>
            ))}
          </div>
          <h3 className="mt-5 text-sm font-extrabold">Sab se zyada download hone wali apps (30 din)</h3>
          {stats && stats.topPackages.length > 0 ? (
            <ul className="mt-2 divide-y divide-line">
              {stats.topPackages.map((row, i) => (
                <li key={row.package} className="flex items-center gap-3 py-2 text-sm">
                  <span className="w-6 text-center font-extrabold">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{row.package}</span>
                  <span className="font-extrabold">{row.count.toLocaleString("en-US")}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink/55">Abhi store ke andar koi download record nahi hua.</p>
          )}
          <h3 className="mt-5 text-sm font-extrabold">Aakhri downloads</h3>
          {stats && stats.recentDownloads.length > 0 ? (
            <ul className="mt-2 space-y-1.5 text-sm">
              {stats.recentDownloads.slice(0, 15).map((d, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate font-semibold">
                    {d.package ?? (d.source === "download-site" ? "Store APK (website)" : "Store install")}
                    {d.country ? ` • ${d.country}` : ""}
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-ink/50">{pktTime(d.createdAt)} PKT</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink/55">Abhi koi download nahi hua.</p>
          )}
          <p className="mt-5 text-xs text-ink/50">
            Active users — pichhle 30 minute: {stats?.active.last30min ?? 0} • aaj:{" "}
            {stats?.active.today ?? 0} • 7 din: {stats?.active.last7 ?? 0}
          </p>
        </section>
      ) : null}

      {/* ---------- REVIEW + APPS (ek hi card, controls status ke hisaab se) ---------- */}
      {tab === "review" || tab === "apps" ? (
        <section className="mt-4">
          {tab === "apps" ? (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {([
                { id: "sab", label: `Sab (${releases.length})` },
                { id: "live", label: `Live (${live.length})` },
                { id: "band", label: `Band (${band.length})` },
                { id: "reject", label: `Reject (${releases.filter((r) => r.status === "rejected").length})` },
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAppFilter(f.id)}
                  className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold ${appFilter === f.id ? "bg-[#66752e] text-white" : "neo-chip"}`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink/55">
              Nayi apps yahan review karo — screenshots dekho, APK install karke
              khud try karo, phir approve ya reject karo. Security tumhare haath mein hai.
            </p>
          )}

          {(() => {
            const list =
              tab === "review"
                ? pending
                : releases.filter((r) =>
                    appFilter === "sab" ? true
                    : appFilter === "live" ? r.status === "approved"
                    : appFilter === "band" ? r.status === "disabled"
                    : r.status === "rejected",
                  );
            if (!loaded.all) return <Spinner label="Apps load ho rahi hain…" />;
            if (list.length === 0)
              return (
                <div className="glass mt-4 rounded-[2rem] px-6 py-10 text-center">
                  <p className="font-bold">
                    {tab === "review" ? "Koi app review mein nahi hai" : "Is list mein koi app nahi hai"}
                  </p>
                  <p className="mt-1 text-sm text-ink/55">
                    {tab === "review"
                      ? "Sab apps review ho chuki hain. Nayi app aate hi yahan nazar aayegi."
                      : "Filter badal kar dekho."}
                  </p>
                </div>
              );
            return (
              <ul className="mt-4 space-y-3">
                {list.map((r) => (
                  <li key={r.id} className="glass rounded-[2rem] p-5">
                    <div className="flex items-start gap-3">
                      {r.icon_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={r.icon_url} alt={`${r.name} ka icon`} loading="lazy"
                          className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-1 ring-line" />
                      ) : (
                        <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#eef2df] text-xl font-extrabold text-[#42501a]">
                          {(r.name || "?").trim().charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <h3 className="font-extrabold">{r.name}</h3>
                        <p className="mt-0.5 text-sm text-ink/60">
                          {r.developer} • Version {r.version} • {r.category} • {formatSize(r.apk_size)}
                        </p>
                        {r.replaces_id ? (
                          <p className="mt-1 inline-block rounded-full bg-[#eef2df] px-3 py-1 text-[11px] font-bold text-[#42501a]">
                            Update — {r.replaces_name ?? "app"} v{r.replaces_version ?? "—"} ki nai version
                          </p>
                        ) : null}
                      </div>
                      <span className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                        r.status === "pending" ? "bg-amber-100 text-amber-700"
                        : r.status === "approved" ? "bg-[#eef2df] text-[#42501a]"
                        : "bg-red-50 text-red-600"}`}>
                        {STATUS_LABEL[r.status] ?? r.status}
                      </span>
                    </div>

                    <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-ink/70">
                      {r.description || "Koi description nahi di gayi."}
                    </p>

                    {r.screenshots && r.screenshots.length > 0 ? (
                      <div className="mt-4">
                        <h4 className="text-sm font-extrabold">Screenshots ({r.screenshots.length}) — tap par bare</h4>
                        <div className="mt-2 flex gap-2.5 overflow-x-auto pb-1">
                          {r.screenshots.map((src, si) => (
                            <a key={src} href={src} target="_blank" rel="noopener noreferrer"
                              aria-label={`${r.name} ka screenshot ${si + 1} bara dekho`}
                              className="shrink-0 overflow-hidden rounded-2xl ring-1 ring-line">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={src} alt={`${r.name} ka screenshot ${si + 1}`} loading="lazy"
                                className="object-cover" style={{ height: 160, width: "auto", maxWidth: "40vw" }} />
                            </a>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="mt-4 text-sm font-semibold text-red-600">Is app ke screenshots nahi aye.</p>
                    )}

                    {r.apk_url ? (
                      <a href={`/api/admin/releases/${encodeURIComponent(r.id)}/download`}
                        className="mt-4 flex w-full items-center justify-center rounded-full bg-black px-4 py-3 text-sm font-bold text-white">
                        APK Install Karke Try Karo ({formatSize(r.apk_size)})
                      </a>
                    ) : (
                      <p className="mt-4 text-sm font-semibold text-red-600">Is app ki APK file nahi aayi.</p>
                    )}

                    {r.rejection_note ? (
                      <p className="mt-3 text-sm text-ink/65">Reject ki wajah: {r.rejection_note}</p>
                    ) : null}
                    {r.status === "disabled" && r.disabled_note ? (
                      <p className="mt-3 text-sm text-ink/65">Band karne ki wajah: {r.disabled_note}</p>
                    ) : null}

                    <dl className="mt-4 space-y-1.5 border-t border-line pt-3 text-xs text-ink/60">
                      <div className="flex justify-between gap-4"><dt>Package</dt>
                        <dd className="break-all font-semibold text-ink/85">{r.package_name || "Nahi diya gaya"}</dd></div>
                      <div className="flex justify-between gap-4"><dt>Downloads</dt>
                        <dd className="font-semibold text-ink/85">{(r.downloads ?? 0).toLocaleString("en-US")}</dd></div>
                      <div className="flex justify-between gap-4"><dt>Submitter</dt>
                        <dd className="break-all font-semibold text-ink/85">{r.submitter_email}</dd></div>
                      <div className="flex justify-between gap-4"><dt>Proof email / phone</dt>
                        <dd className="break-all font-semibold text-ink/85">{r.proof_email} • {r.proof_phone}</dd></div>
                      <div className="flex justify-between gap-4"><dt>Bheji gayi</dt>
                        <dd className="font-semibold text-ink/85">{formatDate(r.created_at)}</dd></div>
                    </dl>

                    {/* Controls — status ke hisaab se, sab owner ke haath mein */}
                    <div className="mt-4 flex flex-wrap gap-2">
                      {r.status === "pending" ? (
                        <>
                          <button type="button" disabled={acting === r.id}
                            onClick={() => void act(r.id, () => adminPost(`/api/admin/releases/${encodeURIComponent(r.id)}/approve`), "App approve ho gayi — ab store mein public hai.")}
                            className="flex-1 rounded-full bg-[#66752e] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                            {acting === r.id ? "Ho raha hai…" : "Approve"}
                          </button>
                          <button type="button" disabled={acting === r.id}
                            onClick={() => { setOpenBox(openBox === `reject-${r.id}` ? null : `reject-${r.id}`); setBoxText(""); }}
                            className="flex-1 rounded-full bg-red-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                            Reject
                          </button>
                        </>
                      ) : null}
                      {r.status === "approved" ? (
                        <button type="button" disabled={acting === r.id}
                          onClick={() => { setOpenBox(openBox === `band-${r.id}` ? null : `band-${r.id}`); setBoxText(""); }}
                          className="flex-1 rounded-full bg-red-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                          App Band Karo
                        </button>
                      ) : null}
                      {r.status === "disabled" ? (
                        <button type="button" disabled={acting === r.id}
                          onClick={() => void act(r.id, () => adminPost(`/api/admin/apps/${encodeURIComponent(r.id)}/enable`), "App dobara chalu ho gayi — store mein wapas live hai.")}
                          className="flex-1 rounded-full bg-[#66752e] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                          Dobara Chalu Karo
                        </button>
                      ) : null}
                      {r.status === "rejected" ? (
                        <button type="button" disabled={acting === r.id}
                          onClick={() => void act(r.id, () => adminPost(`/api/admin/releases/${encodeURIComponent(r.id)}/approve`), "App approve ho gayi — ab store mein public hai.")}
                          className="flex-1 rounded-full bg-[#66752e] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                          Phir Bhi Approve Karo
                        </button>
                      ) : null}
                      <button type="button" disabled={acting === r.id}
                        onClick={() => { setOpenBox(openBox === `delete-${r.id}` ? null : `delete-${r.id}`); setBoxText(""); }}
                        className="rounded-full border border-red-300 px-4 py-2.5 text-sm font-bold text-red-600 disabled:opacity-50">
                        Delete
                      </button>
                    </div>

                    {openBox === `reject-${r.id}` || openBox === `band-${r.id}` ? (
                      <div className="neo-inset mt-3 rounded-[1.5rem] p-3">
                        <label className="text-sm font-semibold" htmlFor={`box-${r.id}`}>
                          {openBox.startsWith("band") ? "Band karne ki wajah (zaroori)" : "Reject ki wajah (optional)"}
                        </label>
                        <input id={`box-${r.id}`} className="field mt-2 w-full" value={boxText}
                          onChange={(e) => setBoxText(e.target.value)} placeholder="Wajah likho…" />
                        <div className="mt-3 flex gap-2">
                          <button type="button" disabled={acting === r.id}
                            onClick={() => {
                              const note = boxText.trim();
                              if (openBox.startsWith("band")) {
                                if (!note) { setError("Band karne ki wajah likho."); return; }
                                void act(r.id, () => adminPost(`/api/admin/apps/${encodeURIComponent(r.id)}/disable`, { reason: note }), "App band ho gayi — store se gayab hai.");
                              } else {
                                void act(r.id, () => adminPost(`/api/admin/releases/${encodeURIComponent(r.id)}/reject`, note ? { note } : {}), "App reject kar di gayi.");
                              }
                            }}
                            className="flex-1 rounded-full bg-red-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                            {acting === r.id ? "Ho raha hai…" : "Confirm Karo"}
                          </button>
                          <button type="button" onClick={() => setOpenBox(null)}
                            className="neo-chip rounded-full px-4 py-2.5 text-sm font-bold">Cancel</button>
                        </div>
                      </div>
                    ) : null}

                    {openBox === `delete-${r.id}` ? (
                      <div className="mt-3 rounded-[1.5rem] bg-red-50 p-3">
                        <p className="text-sm font-semibold text-red-700">
                          &quot;{r.name}&quot; hamesha ke liye delete ho jayegi. Ye wapas nahi aayegi. Pakka?
                        </p>
                        <div className="mt-3 flex gap-2">
                          <button type="button" disabled={acting === r.id}
                            onClick={() => void act(r.id, () => adminPost(`/api/admin/apps/${encodeURIComponent(r.id)}/delete`), "App delete ho gayi.")}
                            className="flex-1 rounded-full bg-red-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                            {acting === r.id ? "Ho raha hai…" : "Han, Delete Kar Do"}
                          </button>
                          <button type="button" onClick={() => setOpenBox(null)}
                            className="neo-chip rounded-full px-4 py-2.5 text-sm font-bold">Cancel</button>
                        </div>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            );
          })()}
        </section>
      ) : null}

      {/* ---------- USERS ---------- */}
      {tab === "users" ? (
        <section className="mt-4">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {([
              { id: "sab", label: `Sab users (${accounts.length})` },
              { id: "pending", label: `Review mein (${pendingUsers.length})` },
              { id: "ban", label: `Ban (${accounts.filter((a) => a.status === "banned").length})` },
            ] as const).map((f) => (
              <button key={f.id} type="button" onClick={() => setUserFilter(f.id)}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold ${userFilter === f.id ? "bg-[#66752e] text-white" : "neo-chip"}`}>
                {f.label}
              </button>
            ))}
          </div>
          {(() => {
            const list = accounts.filter((a) =>
              userFilter === "sab" ? true
              : userFilter === "pending" ? a.status === "pending"
              : a.status === "banned");
            if (list.length === 0)
              return (
                <div className="glass mt-4 rounded-[2rem] px-6 py-10 text-center">
                  <p className="font-bold">Is list mein koi user nahi hai</p>
                </div>
              );
            return (
              <ul className="mt-4 space-y-3">
                {list.map((a) => (
                  <li key={a.id} className="glass rounded-[2rem] p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-extrabold">{a.name ?? "Naam nahi hai"}</h3>
                        <p className="mt-0.5 break-all text-sm text-ink/60">
                          {a.username ? `@${a.username} • ` : ""}{a.email}
                        </p>
                        <p className="mt-0.5 text-xs text-ink/50">
                          {a.purpose ?? "—"} • {a.place ?? "—"} • {formatDate(a.created_at)}
                        </p>
                        {a.auto_banned ? (
                          <p className="mt-1.5 inline-block rounded-full bg-red-50 px-3 py-1 text-[11px] font-bold text-red-600">
                            Auto band — 4 ghalat password
                          </p>
                        ) : null}
                        {a.status === "banned" ? (
                          <p className="mt-1 text-xs text-ink/60">
                            Ban: {a.ban_until ? `${formatDate(a.ban_until)} tak` : "permanent"}
                            {a.review_note ? ` • Wajah: ${a.review_note}` : ""}
                          </p>
                        ) : a.review_note ? (
                          <p className="mt-1 text-xs text-ink/60">Note: {a.review_note}</p>
                        ) : null}
                      </div>
                      <span className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                        a.status === "pending" ? "bg-amber-100 text-amber-700"
                        : a.status === "approved" ? "bg-[#eef2df] text-[#42501a]"
                        : "bg-red-50 text-red-600"}`}>
                        {ACCOUNT_STATUS_LABEL[a.status] ?? a.status}
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {a.status === "pending" || a.status === "rejected" ? (
                        <button type="button" disabled={acting === a.email}
                          onClick={() => void act(a.email, () => adminPost(`/api/admin/accounts/${encodeURIComponent(a.email)}/approve`), "Account approve ho gaya — user ab login kar sakta hai.")}
                          className="flex-1 rounded-full bg-[#66752e] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                          Account Approve Karo
                        </button>
                      ) : null}
                      {a.status === "pending" ? (
                        <button type="button" disabled={acting === a.email}
                          onClick={() => { setOpenBox(openBox === `ureject-${a.id}` ? null : `ureject-${a.id}`); setBoxText(""); }}
                          className="flex-1 rounded-full bg-red-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                          Reject
                        </button>
                      ) : null}
                      {a.status === "banned" ? (
                        <button type="button" disabled={acting === a.email}
                          onClick={() => void act(a.email, () => adminPost(`/api/admin/accounts/${encodeURIComponent(a.email)}/unban`), "Account khul gaya — user dobara login kar sakta hai.")}
                          className="flex-1 rounded-full bg-[#66752e] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                          Account Kholo (Unban)
                        </button>
                      ) : a.status === "approved" ? (
                        <button type="button" disabled={acting === a.email}
                          onClick={() => { setOpenBox(openBox === `ban-${a.id}` ? null : `ban-${a.id}`); setBoxText(""); setBanDays("7"); }}
                          className="flex-1 rounded-full bg-red-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                          Ban Karo
                        </button>
                      ) : null}
                    </div>

                    {openBox === `ureject-${a.id}` || openBox === `ban-${a.id}` ? (
                      <div className="neo-inset mt-3 rounded-[1.5rem] p-3">
                        {openBox.startsWith("ban") ? (
                          <>
                            <label className="text-sm font-semibold" htmlFor={`bandays-${a.id}`}>
                              Kitne din ban? (0 = permanent)
                            </label>
                            <input id={`bandays-${a.id}`} className="field mt-2 w-full" inputMode="numeric"
                              value={banDays} onChange={(e) => setBanDays(e.target.value)} />
                          </>
                        ) : null}
                        <label className="mt-3 block text-sm font-semibold" htmlFor={`ubox-${a.id}`}>
                          {openBox.startsWith("ban") ? "Ban ki wajah (zaroori)" : "Reject ki wajah (optional)"}
                        </label>
                        <input id={`ubox-${a.id}`} className="field mt-2 w-full" value={boxText}
                          onChange={(e) => setBoxText(e.target.value)} placeholder="Wajah likho…" />
                        <div className="mt-3 flex gap-2">
                          <button type="button" disabled={acting === a.email}
                            onClick={() => {
                              const note = boxText.trim();
                              if (openBox.startsWith("ban")) {
                                const days = Number.parseInt(banDays, 10);
                                if (!note) { setError("Ban ki wajah likho."); return; }
                                if (!Number.isInteger(days) || days < 0) { setError("Ban ke din sahi likho (0 = permanent)."); return; }
                                void act(a.email, () => adminPost(`/api/admin/accounts/${encodeURIComponent(a.email)}/ban`, { days, reason: note }), "Account ban ho gaya.");
                              } else {
                                void act(a.email, () => adminPost(`/api/admin/accounts/${encodeURIComponent(a.email)}/reject`, note ? { note } : {}), "Account reject kar diya gaya.");
                              }
                            }}
                            className="flex-1 rounded-full bg-red-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                            {acting === a.email ? "Ho raha hai…" : "Confirm Karo"}
                          </button>
                          <button type="button" onClick={() => setOpenBox(null)}
                            className="neo-chip rounded-full px-4 py-2.5 text-sm font-bold">Cancel</button>
                        </div>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            );
          })()}
        </section>
      ) : null}

      {/* ---------- APPEALS ---------- */}
      {tab === "appeals" ? (
        <section className="mt-4">
          <p className="text-sm text-ink/55">
            Ban hue users ki appeals — manzoor karne par account khul jayega,
            reject karne par ban barkarar rahega.
          </p>
          {appeals.length === 0 ? (
            <div className="glass mt-4 rounded-[2rem] px-6 py-10 text-center">
              <p className="font-bold">Koi appeal nahi aayi</p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {appeals.map((ap) => (
                <li key={ap.id} className="glass rounded-[2rem] p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-extrabold">
                        {ap.account_name ?? ap.account_username ?? "User"}
                      </h3>
                      <p className="mt-0.5 break-all text-sm text-ink/60">
                        {ap.account_username ? `@${ap.account_username} • ` : ""}{ap.email}
                      </p>
                      <p className="mt-0.5 text-xs text-ink/50">{pktTime(ap.created_at)} PKT</p>
                      {ap.auto_banned ? (
                        <p className="mt-1.5 inline-block rounded-full bg-red-50 px-3 py-1 text-[11px] font-bold text-red-600">
                          Auto band — 4 ghalat password
                        </p>
                      ) : null}
                      {ap.ban_reason ? (
                        <p className="mt-1 text-xs text-ink/60">Ban ki wajah: {ap.ban_reason}</p>
                      ) : null}
                    </div>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                      ap.status === "pending" ? "bg-amber-100 text-amber-700"
                      : ap.status === "approved" ? "bg-[#eef2df] text-[#42501a]"
                      : "bg-red-50 text-red-600"}`}>
                      {ap.status === "pending" ? "Faisla baqi" : ap.status === "approved" ? "Manzoor" : "Reject"}
                    </span>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap rounded-[1.25rem] bg-[#f6f6f3] p-3 text-sm leading-relaxed">
                    {ap.message}
                  </p>
                  {ap.decided_note ? (
                    <p className="mt-2 text-xs text-ink/60">Tumhara note: {ap.decided_note}</p>
                  ) : null}
                  {ap.status === "pending" ? (
                    <div className="mt-4 flex gap-2">
                      <button type="button" disabled={acting === ap.id}
                        onClick={() => void act(ap.id, () => adminPost(`/api/admin/appeals/${encodeURIComponent(ap.id)}/decide`, { decision: "approved" }), "Appeal manzoor — account khul gaya.")}
                        className="flex-1 rounded-full bg-[#66752e] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                        Manzoor — Account Kholo
                      </button>
                      <button type="button" disabled={acting === ap.id}
                        onClick={() => { setOpenBox(openBox === `appeal-${ap.id}` ? null : `appeal-${ap.id}`); setBoxText(""); }}
                        className="flex-1 rounded-full bg-red-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                        Reject
                      </button>
                    </div>
                  ) : null}
                  {openBox === `appeal-${ap.id}` ? (
                    <div className="neo-inset mt-3 rounded-[1.5rem] p-3">
                      <label className="text-sm font-semibold" htmlFor={`abox-${ap.id}`}>
                        Reject ka note (optional)
                      </label>
                      <input id={`abox-${ap.id}`} className="field mt-2 w-full" value={boxText}
                        onChange={(e) => setBoxText(e.target.value)} placeholder="Note likho…" />
                      <div className="mt-3 flex gap-2">
                        <button type="button" disabled={acting === ap.id}
                          onClick={() => void act(ap.id, () => adminPost(`/api/admin/appeals/${encodeURIComponent(ap.id)}/decide`, { decision: "rejected", note: boxText.trim() || undefined }), "Appeal reject kar di — ban barkarar hai.")}
                          className="flex-1 rounded-full bg-red-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                          Reject Confirm Karo
                        </button>
                        <button type="button" onClick={() => setOpenBox(null)}
                          className="neo-chip rounded-full px-4 py-2.5 text-sm font-bold">Cancel</button>
                      </div>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* ---------- REVIEWS / FEEDBACK ---------- */}
      {tab === "reviews" ? (
        <section className="mt-4">
          <p className="text-sm text-ink/55">
            Logon ke review, maslay aur darkhwasten — naye sab se oopar.
            {feedbackSummary && feedbackSummary.averageRating !== null
              ? ` Average rating ${feedbackSummary.averageRating} / 5 (${feedbackSummary.ratingCount} reviews).`
              : ""}
          </p>
          {feedback.length === 0 ? (
            <div className="glass mt-4 rounded-[2rem] px-6 py-10 text-center">
              <p className="font-bold">Abhi koi review ya message nahi aaya</p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {feedback.map((f) => (
                <li key={f.id} className={`glass rounded-[2rem] p-5 ${f.status === "new" ? "ring-2 ring-red-200" : ""}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                      f.type === "problem" ? "bg-red-50 text-red-600"
                      : f.type === "review" ? "bg-amber-100 text-amber-700"
                      : "bg-[#eef2df] text-[#42501a]"}`}>
                      {FEEDBACK_TYPE_LABEL[f.type] ?? f.type}
                    </span>
                    {f.rating ? (
                      <span className="text-sm font-extrabold text-amber-500" aria-label={`${f.rating} stars`}>
                        {"★".repeat(f.rating)}
                        <span className="text-ink/20">{"★".repeat(5 - f.rating)}</span>
                      </span>
                    ) : null}
                    {f.status === "new" ? (
                      <span className="rounded-full bg-red-500 px-2.5 py-0.5 text-[10px] font-bold text-white">NAYA</span>
                    ) : null}
                    <span className="ml-auto text-xs font-semibold text-ink/50">{pktTime(f.created_at)} PKT</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{f.message}</p>
                  <p className="mt-2 text-xs text-ink/55">
                    {f.username ? `Username: ${f.username}` : f.guest_name ? `Naam: ${f.guest_name} (guest)` : "Guest"}
                    {f.profile_email ? ` • ${f.profile_email}` : ""}
                    {f.country ? ` • ${f.country}` : ""}
                  </p>
                  <div className="mt-3 flex gap-2">
                    {f.status === "new" ? (
                      <button type="button" disabled={acting === f.id}
                        onClick={() => void act(f.id, () => adminPost(`/api/admin/feedback/${encodeURIComponent(f.id)}`, { action: "read" }), "Feedback parha hua mark kar diya.")}
                        className="rounded-full bg-[#66752e] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                        Parh Liya Mark Karo
                      </button>
                    ) : (
                      <button type="button" disabled={acting === f.id}
                        onClick={() => void act(f.id, () => adminPost(`/api/admin/feedback/${encodeURIComponent(f.id)}`, { action: "unread" }), "Feedback wapas naya mark kar diya.")}
                        className="neo-chip rounded-full px-4 py-2 text-sm font-bold disabled:opacity-50">
                        Wapas Naya Karo
                      </button>
                    )}
                    <button type="button" disabled={acting === f.id}
                      onClick={() => void act(f.id, () => adminPost(`/api/admin/feedback/${encodeURIComponent(f.id)}`, { action: "delete" }), "Feedback delete kar diya.")}
                      className="rounded-full bg-red-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
