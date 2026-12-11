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

  return (
    <div className="animate-fade-up mx-auto max-w-2xl">
      <h1 className="text-xl font-extrabold text-ink">Admin — Review</h1>
      <p className="mt-1 text-sm text-ink/55">
        Nayi apps yahan review karo. Approve karne par app store mein public ho
        jayegi.
      </p>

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
                <div className="min-w-0">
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
