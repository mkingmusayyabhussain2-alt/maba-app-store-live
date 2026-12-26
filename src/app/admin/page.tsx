"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ErrorBox, Spinner } from "@/components/ui";
import {
  apiErrorMessage,
  apiJson,
  formatDate,
  formatSize,
  type AdminAccountItem,
  type ReleaseItem,
} from "@/components/types";

type ReleasesResponse = { releases: ReleaseItem[] };
type AccountsResponse = { accounts: AdminAccountItem[] };

type SourceTotals = {
  today: number;
  last7: number;
  last30: number;
  all: number;
};
type FeedbackItem = {
  id: string;
  type: string;
  rating: number | null;
  message: string;
  profile_email: string | null;
  username: string | null;
  guest_name: string | null;
  country: string | null;
  status: string;
  created_at: string;
  read_at: string | null;
};
type FeedbackResponse = {
  feedback: FeedbackItem[];
  summary: {
    newCount: number;
    total: number;
    averageRating: number | null;
    ratingCount: number;
  };
};

const FEEDBACK_TYPE_LABEL: Record<string, string> = {
  review: "Review",
  problem: "Masla",
  request: "Darkhwast",
  suggestion: "Suggestion",
};

/** ISO waqt ko Pakistan time mein dikhao: "13 Dec, 2:05 PM". */
function pktTime(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return iso;
  return d.toLocaleString("en-GB", {
    timeZone: "Asia/Karachi",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

type StatsResponse = {
  totals: Record<string, SourceTotals>;
  topPackages: { package: string; count: number }[];
  daily: {
    date: string;
    downloadSite: number;
    storeInstall: number;
    total: number;
  }[];
};

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** 'YYYY-MM-DD' ko '12 Dec' jesa chhota label banao. */
function dayLabel(date: string): string {
  const parts = date.split("-");
  if (parts.length !== 3) return date;
  const month = MONTHS[Number(parts[1]) - 1] ?? parts[1];
  return `${Number(parts[2])} ${month}`;
}

const ACCOUNT_STATUS_LABEL: Record<string, string> = {
  pending: "Review mein",
  approved: "Approved",
  rejected: "Rejected",
  banned: "Ban",
};

const STATUS_LABEL: Record<string, string> = {
  pending: "Review mein",
  approved: "Approve ho gayi",
  rejected: "Reject ho gayi",
  disabled: "Band hai",
};

export default function AdminPage() {
  const [releases, setReleases] = useState<ReleaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const [actingId, setActingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [info, setInfo] = useState<string | null>(null);

  // Accounts review — naye developers ke accounts approve/reject karo.
  const [accounts, setAccounts] = useState<AdminAccountItem[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const [rejectingAccount, setRejectingAccount] = useState<string | null>(null);
  const [accountRejectNote, setAccountRejectNote] = useState("");
  const [accountActing, setAccountActing] = useState<string | null>(null);

  // Downloads ka hisaab — website downloads + store installs ki ginati.
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);

  // Reviews / Feedback — store se aaye review, maslay, darkhwasten.
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [feedbackSummary, setFeedbackSummary] =
    useState<FeedbackResponse["summary"] | null>(null);
  const [feedbackLoading, setFeedbackLoading] = useState(true);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackActing, setFeedbackActing] = useState<string | null>(null);

  const fetchReleases = useCallback(async (): Promise<ReleaseItem[]> => {
    const res = await fetch("/api/admin/releases", {
      credentials: "same-origin",
    });
    if (res.status === 403) {
      setForbidden(true);
      return [];
    }
    const data = await apiJson<ReleasesResponse>(
      res,
      "Releases load nahi ho sakein.",
    );
    return Array.isArray(data.releases) ? data.releases : [];
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      setReleases(await fetchReleases());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Releases load nahi ho sakein.");
    } finally {
      setLoading(false);
    }
  }, [fetchReleases]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await fetchReleases();
        if (!cancelled) setReleases(result);
      } catch (e) {
        if (!cancelled)
          setError(
            e instanceof Error ? e.message : "Releases load nahi ho sakein.",
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchReleases]);

  const loadAccounts = useCallback(async () => {
    setAccountsLoading(true);
    setAccountsError(null);
    try {
      const data = await apiJson<AccountsResponse>(
        await fetch("/api/admin/accounts", { credentials: "same-origin" }),
        "Accounts load nahi ho sakein.",
      );
      setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
    } catch (e) {
      setAccountsError(
        e instanceof Error ? e.message : "Accounts load nahi ho sakein.",
      );
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsError(null);
    try {
      const data = await apiJson<StatsResponse>(
        await fetch("/api/admin/stats", { credentials: "same-origin" }),
        "Downloads ka hisaab load nahi ho saka.",
      );
      setStats(data);
    } catch (e) {
      setStatsError(
        e instanceof Error ? e.message : "Downloads ka hisaab load nahi ho saka.",
      );
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const loadFeedback = useCallback(async () => {
    setFeedbackLoading(true);
    setFeedbackError(null);
    try {
      const data = await apiJson<FeedbackResponse>(
        await fetch("/api/admin/feedback", { credentials: "same-origin" }),
        "Reviews load nahi ho sake.",
      );
      setFeedback(Array.isArray(data.feedback) ? data.feedback : []);
      setFeedbackSummary(data.summary ?? null);
    } catch (e) {
      setFeedbackError(
        e instanceof Error ? e.message : "Reviews load nahi ho sake.",
      );
    } finally {
      setFeedbackLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiJson<FeedbackResponse>(
          await fetch("/api/admin/feedback", { credentials: "same-origin" }),
          "Reviews load nahi ho sake.",
        );
        if (cancelled) return;
        setFeedback(Array.isArray(data.feedback) ? data.feedback : []);
        setFeedbackSummary(data.summary ?? null);
      } catch (e) {
        if (!cancelled)
          setFeedbackError(
            e instanceof Error ? e.message : "Reviews load nahi ho sake.",
          );
      } finally {
        if (!cancelled) setFeedbackLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function actFeedback(
    id: string,
    action: "read" | "unread" | "delete",
  ) {
    setFeedbackActing(id);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch(`/api/admin/feedback/${encodeURIComponent(id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action }),
      });
      if (!res.ok)
        throw new Error(
          await apiErrorMessage(res, "Feedback par kaam nahi ho saka."),
        );
      setInfo(
        action === "delete"
          ? "Feedback delete kar diya gaya."
          : action === "read"
            ? "Feedback parha hua mark kar diya gaya."
            : "Feedback wapas naya mark kar diya gaya.",
      );
      await loadFeedback();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kaam nahi ho saka.");
    } finally {
      setFeedbackActing(null);
    }
  }

  async function actAccount(
    targetEmail: string,
    action: "approve" | "reject",
    note?: string,
  ) {
    setAccountActing(targetEmail);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch(
        `/api/admin/accounts/${encodeURIComponent(targetEmail)}/${action}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify(note ? { note } : {}),
        },
      );
      if (!res.ok)
        throw new Error(
          await apiErrorMessage(
            res,
            action === "approve"
              ? "Account approve nahi ho saka."
              : "Account reject nahi ho saka.",
          ),
        );
      setInfo(
        action === "approve"
          ? "Account approve ho gaya — developer ab app submit kar sakta hai."
          : "Account reject kar diya gaya.",
      );
      setRejectingAccount(null);
      setAccountRejectNote("");
      await loadAccounts();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kaam nahi ho saka.");
    } finally {
      setAccountActing(null);
    }
  }

  async function act(
    id: string,
    action: "approve" | "reject",
    note?: string,
  ) {
    setActingId(id);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch(`/api/admin/releases/${encodeURIComponent(id)}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(note ? { note } : {}),
      });
      if (!res.ok)
        throw new Error(
          await apiErrorMessage(
            res,
            action === "approve"
              ? "Approve nahi ho saki."
              : "Reject nahi ho saki.",
          ),
        );
      setInfo(
        action === "approve"
          ? "App approve ho gayi — ab store mein public hai."
          : "App reject kar di gayi.",
      );
      setRejectingId(null);
      setRejectNote("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kaam nahi ho saka.");
    } finally {
      setActingId(null);
    }
  }

  if (loading) return <Spinner label="Releases load ho rahi hain…" />;

  if (forbidden) {
    return (
      <div className="glass animate-pop-in mx-auto max-w-lg rounded-[2rem] p-6 text-center">
        <div
          aria-hidden
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/15 text-primary"
        >
          <svg
            className="h-7 w-7"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 3l7 3v5c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6l7-3z" />
            <path d="M9 12l2 2 4-4" />
          </svg>
        </div>
        <h1 className="mt-3 text-xl font-extrabold text-ink">
          Sirf owner ke liye hai
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink/60">
          Ye page sirf store ka owner dekh sakta hai. Aap owner nahi hain to
          yahan kuch nahi hai.
        </p>
        <Link
          href="/"
          className="btn-install mt-6 inline-flex rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-white"
        >
          Store par jao
        </Link>
      </div>
    );
  }

  if (error) return <ErrorBox message={error} onRetry={() => void load()} />;

  const visible =
    filter === "pending"
      ? releases.filter((r) => r.status === "pending")
      : releases;

  const emptyTotals: SourceTotals = { today: 0, last7: 0, last30: 0, all: 0 };
  const websiteTotals = stats?.totals["download-site"] ?? emptyTotals;
  const storeTotals = stats?.totals["store-install"] ?? emptyTotals;
  const maxDaily = Math.max(1, ...(stats?.daily.map((d) => d.total) ?? [1]));

  return (
    <div className="animate-fade-up mx-auto max-w-2xl">
      <h1 className="text-xl font-extrabold text-ink">Admin — Review</h1>
      <p className="mt-1 text-sm text-ink/55">
        Nayi apps yahan review karo. Approve karne par app store mein public ho
        jayegi.
      </p>

      {/* Downloads ka hisaab — kisi ne download kiya bhi hai ke nahi */}
      <section className="glass mt-5 rounded-[2rem] p-5">
        <h2 className="text-lg font-extrabold text-ink">Downloads ka hisaab</h2>
        <p className="mt-0.5 text-xs text-ink/55">
          Website se store APK ke downloads aur store ke andar apps ke
          mukammal downloads ki ginati.
        </p>

        {statsLoading ? (
          <div className="mt-4">
            <Spinner label="Hisaab load ho raha hai…" />
          </div>
        ) : statsError ? (
          <div className="mt-4">
            <ErrorBox message={statsError} onRetry={() => void loadStats()} />
          </div>
        ) : (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {(
                [
                  { title: "Website se downloads", totals: websiteTotals },
                  { title: "Store mein installs", totals: storeTotals },
                ] as const
              ).map(({ title, totals }) => (
                <div key={title} className="neo-inset rounded-[1.75rem] p-4">
                  <p className="text-sm font-bold text-ink/70">{title}</p>
                  <p className="mt-1 text-4xl font-black tracking-tight text-primary">
                    {totals.all.toLocaleString("en-US")}
                  </p>
                  <p className="text-xs font-semibold text-ink/50">Kul</p>
                  <div className="mt-3 grid grid-cols-3 divide-x divide-line border-t border-line pt-3 text-center">
                    {(
                      [
                        { label: "Aaj", value: totals.today },
                        { label: "7 din", value: totals.last7 },
                        { label: "30 din", value: totals.last30 },
                      ] as const
                    ).map(({ label, value }) => (
                      <div key={label} className="px-1">
                        <p className="text-base font-extrabold text-ink">
                          {value.toLocaleString("en-US")}
                        </p>
                        <p className="text-[11px] text-ink/50">{label}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <h3 className="mt-5 text-sm font-extrabold text-ink">
              Sab se zyada download hone wali apps
              <span className="ml-1 font-semibold text-ink/45">
                (pichhle 30 din)
              </span>
            </h3>
            {stats && stats.topPackages.length > 0 ? (
              <ul className="mt-2 divide-y divide-line">
                {stats.topPackages.map((row, i) => (
                  <li
                    key={row.package}
                    className="flex items-center gap-3 py-2 text-sm"
                  >
                    <span className="w-6 shrink-0 text-center font-extrabold text-primary">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold text-ink">
                      {row.package}
                    </span>
                    <span className="shrink-0 font-extrabold text-ink">
                      {row.count.toLocaleString("en-US")}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink/55">
                Abhi store ke andar koi download record nahi hua.
              </p>
            )}

            <h3 className="mt-5 text-sm font-extrabold text-ink">
              Pichhle 14 din
            </h3>
            <ul className="mt-2 space-y-1.5">
              {(stats?.daily ?? []).map((day) => (
                <li key={day.date} className="flex items-center gap-3 text-xs">
                  <span className="w-14 shrink-0 font-bold text-ink/60">
                    {dayLabel(day.date)}
                  </span>
                  <span className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-primary/10">
                    <span
                      className="block h-full rounded-full bg-primary transition-[width] duration-300"
                      style={{
                        width: `${Math.round((day.total / maxDaily) * 100)}%`,
                      }}
                    />
                  </span>
                  <span className="w-24 shrink-0 text-right font-semibold text-ink/70">
                    {day.total.toLocaleString("en-US")}
                    <span className="text-ink/45">
                      {" "}
                      ({day.downloadSite} web / {day.storeInstall} store)
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {/* Reviews / Feedback — store se aaye message, naye pehle */}
      <section className="glass mt-5 rounded-[2rem] p-5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-lg font-extrabold text-ink">Reviews / Feedback</h2>
          {feedbackSummary && feedbackSummary.newCount > 0 ? (
            <span className="rounded-full bg-red-50 px-3 py-1 text-[11px] font-bold text-red-600">
              {feedbackSummary.newCount} naye
            </span>
          ) : null}
          {feedbackSummary && feedbackSummary.averageRating !== null ? (
            <span className="text-xs font-semibold text-ink/55">
              Average rating {feedbackSummary.averageRating} / 5 (
              {feedbackSummary.ratingCount} reviews)
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 text-xs text-ink/55">
          Logon ke review, maslay, darkhwasten aur suggestions — naye sab se
          oopar.
        </p>

        {feedbackLoading ? (
          <div className="mt-4">
            <Spinner label="Reviews load ho rahe hain…" />
          </div>
        ) : feedbackError ? (
          <div className="mt-4">
            <ErrorBox
              message={feedbackError}
              onRetry={() => void loadFeedback()}
            />
          </div>
        ) : feedback.length === 0 ? (
          <p className="mt-4 text-sm text-ink/55">
            Abhi koi review ya message nahi aaya. Store par koi &quot;Review /
            Masla Batao&quot; se bhejega to yahan nazar aayega.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {feedback.map((f) => (
              <li
                key={f.id}
                className={`neo-inset rounded-[1.75rem] p-4 ${
                  f.status === "new" ? "ring-2 ring-red-200" : ""
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                      f.type === "problem"
                        ? "bg-red-50 text-red-600"
                        : f.type === "review"
                          ? "bg-amber-50 text-amber-600"
                          : "bg-primary/15 text-primary"
                    }`}
                  >
                    {FEEDBACK_TYPE_LABEL[f.type] ?? f.type}
                  </span>
                  {f.rating ? (
                    <span
                      className="text-sm font-extrabold text-amber-500"
                      aria-label={`${f.rating} stars`}
                    >
                      {"★".repeat(f.rating)}
                      <span className="text-ink/20">
                        {"★".repeat(5 - f.rating)}
                      </span>
                    </span>
                  ) : null}
                  {f.status === "new" ? (
                    <span className="rounded-full bg-red-500 px-2.5 py-0.5 text-[10px] font-bold text-white">
                      NAYA
                    </span>
                  ) : null}
                  <span className="ml-auto text-xs font-semibold text-ink/50">
                    {pktTime(f.created_at)} PKT
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink/80">
                  {f.message}
                </p>
                <p className="mt-2 text-xs text-ink/55">
                  {f.username
                    ? `Username: ${f.username}`
                    : f.guest_name
                      ? `Naam: ${f.guest_name} (guest)`
                      : "Guest (naam nahi diya)"}
                  {f.profile_email ? ` • ${f.profile_email}` : ""}
                  {f.country ? ` • ${f.country}` : ""}
                </p>
                <div className="mt-3 flex gap-2">
                  {f.status === "new" ? (
                    <button
                      type="button"
                      disabled={feedbackActing === f.id}
                      onClick={() => void actFeedback(f.id, "read")}
                      className="btn-install rounded-full bg-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                    >
                      {feedbackActing === f.id
                        ? "Ho raha hai…"
                        : "Parh liya mark karo"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={feedbackActing === f.id}
                      onClick={() => void actFeedback(f.id, "unread")}
                      className="neo-chip rounded-full px-4 py-2 text-sm font-bold text-ink/85 hover:text-ink disabled:opacity-50"
                    >
                      Wapas naya karo
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={feedbackActing === f.id}
                    onClick={() => void actFeedback(f.id, "delete")}
                    className="rounded-full bg-red-500/85 px-4 py-2 text-sm font-bold text-white transition hover:bg-red-500 disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {info ? (
        <p className="glass animate-pop-in mt-4 rounded-[2rem] border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary">
          {info}
        </p>
      ) : null}

      <div className="mt-5 flex gap-2" role="group" aria-label="Filter">
        {(["pending", "all"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={`rounded-full px-4 py-2 text-sm font-bold transition ${
              filter === f
                ? "bg-primary text-white shadow-[0_0_18px_rgba(47,47,126,0.28)]"
                : "neo-chip text-ink/75 hover:text-ink"
            }`}
          >
            {f === "pending" ? "Pending" : "Sab"}
          </button>
        ))}
        <span className="ml-auto self-center text-xs text-ink/50">
          {releases.filter((r) => r.status === "pending").length} pending
        </span>
      </div>

      {visible.length === 0 ? (
        <div className="glass mt-4 rounded-[2rem] px-6 py-12 text-center">
          <div
            aria-hidden
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/15 text-primary"
          >
            <svg
              className="h-7 w-7"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 12.5l5 5L20 6.5" />
            </svg>
          </div>
          <p className="mt-3 font-bold text-ink">
            {filter === "pending"
              ? "Koi pending app nahi hai"
              : "Abhi koi release nahi hai"}
          </p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-ink/55">
            {filter === "pending"
              ? "Sab apps review ho chuki hain. Nayi app aate hi yahan nazar aayegi."
              : "Abhi tak kisi ne koi app submit nahi ki."}
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {visible.map((r, i) => (
            <li
              key={r.id}
              className="glass animate-fade-up rounded-[2rem] p-5"
              style={{ animationDelay: `${Math.min(i, 11) * 55}ms` }}
            >
              <div className="flex items-start justify-between gap-3">
                {r.icon_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={r.icon_url}
                    alt={`${r.name} ka icon`}
                    loading="lazy"
                    className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-1 ring-line"
                  />
                ) : (
                  <span
                    aria-hidden
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-xl font-extrabold text-primary"
                  >
                    {(r.name || "?").trim().charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="font-extrabold text-ink">{r.name}</h2>
                  <p className="mt-0.5 text-sm text-ink/60">
                    {r.developer} • Version {r.version} • {r.category}
                  </p>
                  {r.replaces_id ? (
                    <p className="mt-1.5 inline-block rounded-full bg-primary/10 px-3 py-1 text-[11px] font-bold text-primary">
                      Update — {r.replaces_name ?? "app"} v{r.replaces_version ?? "—"} ki
                      nai version (approve hote hi purani badal jayegi)
                    </p>
                  ) : null}
                </div>
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                    r.status === "pending"
                      ? "bg-amber-50 text-amber-600"
                      : r.status === "approved"
                        ? "bg-primary/15 text-primary"
                        : "bg-red-50 text-red-600"
                  }`}
                >
                  {STATUS_LABEL[r.status] ?? r.status}
                </span>
              </div>

              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-ink/70">
                {r.description || "Koi description nahi di gayi."}
              </p>

              {/* Review ke liye bheje gaye screenshots — tap par bare khulte hain */}
              {r.screenshots && r.screenshots.length > 0 ? (
                <div className="mt-4">
                  <h3 className="text-sm font-extrabold text-ink">
                    Screenshots ({r.screenshots.length})
                  </h3>
                  <div className="mt-2 flex gap-2.5 overflow-x-auto pb-1">
                    {r.screenshots.map((src, si) => (
                      <a
                        key={src}
                        href={src}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${r.name} ka screenshot ${si + 1} bara dekho`}
                        className="shrink-0 overflow-hidden rounded-2xl ring-1 ring-line"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={src}
                          alt={`${r.name} ka screenshot ${si + 1}`}
                          loading="lazy"
                          className="object-cover"
                          style={{ height: 160, width: "auto", maxWidth: "40vw" }}
                        />
                      </a>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-sm font-semibold text-red-600">
                  Is app ke screenshots nahi aye.
                </p>
              )}

              {/* APK download karke khud install/try karo, phir approve/reject */}
              {r.apk_url ? (
                <a
                  href={`/api/admin/releases/${encodeURIComponent(r.id)}/download`}
                  className="btn-install mt-4 flex w-full items-center justify-center rounded-full bg-primary px-4 py-3 text-sm font-bold text-white"
                >
                  APK Download Karke Try Karo ({formatSize(r.apk_size)})
                </a>
              ) : (
                <p className="mt-4 text-sm font-semibold text-red-600">
                  Is app ki APK file nahi aayi.
                </p>
              )}
              {r.rejection_note ? (
                <p className="mt-3 text-sm text-ink/65">
                  Reject ki wajah: {r.rejection_note}
                </p>
              ) : null}

              <dl className="mt-4 space-y-1.5 border-t border-line pt-3 text-xs text-ink/60">
                <div className="flex justify-between gap-4">
                  <dt>Submitter</dt>
                  <dd className="break-all font-semibold text-ink/85">{r.submitter_email}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt>Proof email</dt>
                  <dd className="break-all font-semibold text-ink/85">{r.proof_email}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt>Proof phone</dt>
                  <dd className="font-semibold text-ink/85">{r.proof_phone}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt>Package</dt>
                  <dd className="break-all font-semibold text-ink/85">
                    {r.package_name || "Nahi diya gaya"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt>APK size</dt>
                  <dd className="font-semibold text-ink/85">{formatSize(r.apk_size)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt>Submitted</dt>
                  <dd className="font-semibold text-ink/85">{formatDate(r.created_at)}</dd>
                </div>
              </dl>

              {r.status === "pending" ? (
                <div className="mt-4">
                  {rejectingId === r.id ? (
                    <div className="neo-inset animate-pop-in rounded-[1.75rem] p-3">
                      <label htmlFor={`reject-note-${r.id}`} className="text-sm font-semibold text-ink/75">
                        Reject ki wajah (optional)
                      </label>
                      <input
                        id={`reject-note-${r.id}`}
                        className="field mt-2"
                        value={rejectNote}
                        onChange={(e) => setRejectNote(e.target.value)}
                        placeholder="Wajah likho…"
                      />
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          disabled={actingId === r.id}
                          onClick={() => void act(r.id, "reject", rejectNote.trim() || undefined)}
                          className="flex-1 rounded-full bg-red-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                        >
                          {actingId === r.id ? "Ho raha hai…" : "Reject Confirm Karo"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingId(null);
                            setRejectNote("");
                          }}
                          className="neo-chip rounded-full px-4 py-2.5 text-sm font-bold text-ink/85 hover:text-ink"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={actingId === r.id}
                        onClick={() => void act(r.id, "approve")}
                        className="btn-install flex-1 rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                      >
                        {actingId === r.id ? "Ho raha hai…" : "Approve"}
                      </button>
                      <button
                        type="button"
                        disabled={actingId === r.id}
                        onClick={() => setRejectingId(r.id)}
                        className="flex-1 rounded-full bg-red-500/85 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-500 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {/* Accounts review — naye developers ke accounts yahan approve karo */}
      <h2 className="mt-10 text-xl font-extrabold text-ink">Accounts</h2>
      <p className="mt-1 text-sm text-ink/55">
        Naye accounts yahan approve karo — approve hote hi developer login
        kar ke app submit kar sakta hai. Approve kiye baghair developer
        submit nahi kar sakta.
      </p>

      {accountsLoading ? (
        <div className="mt-4">
          <Spinner label="Accounts load ho rahe hain…" />
        </div>
      ) : accountsError ? (
        <div className="mt-4">
          <ErrorBox message={accountsError} onRetry={() => void loadAccounts()} />
        </div>
      ) : accounts.length === 0 ? (
        <div className="glass mt-4 rounded-[2rem] px-6 py-8 text-center">
          <p className="font-bold text-ink">Abhi koi account nahi hai</p>
          <p className="mt-1 text-sm text-ink/55">
            Naya account bante hi yahan nazar aayega.
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {accounts.map((a) => (
            <li key={a.id} className="glass rounded-[2rem] p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-extrabold text-ink">
                    {a.name ?? "Naam nahi hai"}
                  </h3>
                  <p className="mt-0.5 break-all text-sm text-ink/60">
                    {a.email}
                  </p>
                  <p className="mt-0.5 text-xs text-ink/50">
                    {a.purpose ?? "—"} • {a.place ?? "—"} •{" "}
                    {formatDate(a.created_at)}
                  </p>
                  {a.review_note ? (
                    <p className="mt-1.5 text-xs text-ink/60">
                      Note: {a.review_note}
                    </p>
                  ) : null}
                </div>
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                    a.status === "pending"
                      ? "bg-amber-50 text-amber-600"
                      : a.status === "approved"
                        ? "bg-primary/15 text-primary"
                        : a.status === "rejected"
                          ? "bg-red-50 text-red-600"
                          : "bg-red-50 text-red-600"
                  }`}
                >
                  {ACCOUNT_STATUS_LABEL[a.status] ?? a.status}
                </span>
              </div>

              {a.status === "pending" || a.status === "rejected" ? (
                <div className="mt-4">
                  {rejectingAccount === a.email ? (
                    <div className="neo-inset animate-pop-in rounded-[1.75rem] p-3">
                      <label
                        htmlFor={`account-reject-note-${a.id}`}
                        className="text-sm font-semibold text-ink/75"
                      >
                        Reject ki wajah (optional)
                      </label>
                      <input
                        id={`account-reject-note-${a.id}`}
                        className="field mt-2"
                        value={accountRejectNote}
                        onChange={(e) => setAccountRejectNote(e.target.value)}
                        placeholder="Wajah likho…"
                      />
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          disabled={accountActing === a.email}
                          onClick={() =>
                            void actAccount(
                              a.email,
                              "reject",
                              accountRejectNote.trim() || undefined,
                            )
                          }
                          className="flex-1 rounded-full bg-red-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                        >
                          {accountActing === a.email
                            ? "Ho raha hai…"
                            : "Reject Confirm Karo"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingAccount(null);
                            setAccountRejectNote("");
                          }}
                          className="neo-chip rounded-full px-4 py-2.5 text-sm font-bold text-ink/85 hover:text-ink"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={accountActing === a.email}
                        onClick={() => void actAccount(a.email, "approve")}
                        className="btn-install flex-1 rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                      >
                        {accountActing === a.email
                          ? "Ho raha hai…"
                          : "Account Approve Karo"}
                      </button>
                      {a.status === "pending" ? (
                        <button
                          type="button"
                          disabled={accountActing === a.email}
                          onClick={() => setRejectingAccount(a.email)}
                          className="flex-1 rounded-full bg-red-500/85 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-500 disabled:opacity-50"
                        >
                          Reject
                        </button>
                      ) : null}
                    </div>
                  )}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
