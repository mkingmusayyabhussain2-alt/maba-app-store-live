"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLanguage } from "@/lib/i18n";
import { apiErrorMessage, type MeResponse } from "@/components/types";

/**
 * Feedback / Review form — store se seedha owner ke Admin panel mein.
 * Qism: Review (stars optional) / Masla hai / Kuch chahiye / Suggestion.
 * Login user ka username khud lag jata hai; guest naam optional hai.
 * POST /api/feedback par jata hai (server rate-limit + validation karta
 * hai). Koi fake "ho gaya" nahi — shukriya sirf asal kamyabi par.
 */

type FeedbackType = "review" | "problem" | "request" | "suggestion";

const TYPES: { value: FeedbackType; labelKey: string }[] = [
  { value: "review", labelKey: "feedback.typeReview" },
  { value: "problem", labelKey: "feedback.typeProblem" },
  { value: "request", labelKey: "feedback.typeRequest" },
  { value: "suggestion", labelKey: "feedback.typeSuggestion" },
];

export default function FeedbackForm() {
  const { t } = useLanguage();
  const [type, setType] = useState<FeedbackType>("review");
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [accountName, setAccountName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  // Login hai to username/naam khud dikhao — guest ko naam ka khana milega.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/me", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as MeResponse;
        if (cancelled) return;
        const who = data.account?.username || data.account?.name || null;
        setAccountName(who);
      } catch {
        /* offline — guest form chalega */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || message.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          type,
          rating: type === "review" && rating > 0 ? rating : null,
          message: message.trim(),
          name: accountName ? undefined : name.trim() || undefined,
        }),
      });
      if (!res.ok) {
        throw new Error(await apiErrorMessage(res, t("feedback.errorGeneric")));
      }
      setSent(true);
      setMessage("");
      setRating(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("feedback.errorGeneric"));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="glass rounded-[2rem] p-5 text-center">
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
        <h2 className="mt-3 text-base font-extrabold tracking-tight text-ink">
          {t("feedback.sentTitle")}
        </h2>
        <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-ink/55">
          {t("feedback.sentBody")}
        </p>
        <button
          type="button"
          onClick={() => setSent(false)}
          className="btn-install mt-4 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white"
        >
          {t("feedback.sendAnother")}
        </button>
      </div>
    );
  }

  return (
    <div className="glass rounded-[2rem] p-5">
      <h2 className="snow-heading text-base font-extrabold tracking-tight">
        {t("feedback.title")}
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-ink/55">
        {t("feedback.subtitle")}
      </p>

      <form onSubmit={submit} className="mt-4 space-y-4">
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label={t("feedback.title")}
        >
          {TYPES.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setType(opt.value)}
              aria-pressed={type === opt.value}
              className={`rounded-full px-4 py-2 text-sm font-bold transition ${
                type === opt.value
                  ? "bg-primary text-white shadow-[0_0_18px_rgba(47,47,126,0.28)]"
                  : "neo-chip text-ink/75 hover:text-ink"
              }`}
            >
              {t(opt.labelKey)}
            </button>
          ))}
        </div>

        {type === "review" ? (
          <div>
            <p className="text-sm font-semibold text-ink/75">
              {t("feedback.ratingLabel")}
            </p>
            <div className="mt-1.5 flex gap-1" role="group" aria-label={t("feedback.ratingLabel")}>
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(rating === star ? 0 : star)}
                  aria-pressed={rating === star}
                  aria-label={`${star}`}
                  className="rounded-full p-1 transition hover:scale-110"
                >
                  <svg
                    className={`h-8 w-8 ${
                      star <= rating ? "text-amber-400" : "text-ink/20"
                    }`}
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden
                  >
                    <path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.4l-5.8 3-1.1-6.4L.4 9.4l6.5-.9L12 2.6z" />
                  </svg>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div>
          <label
            htmlFor="feedback-message"
            className="text-sm font-semibold text-ink/75"
          >
            {t("feedback.messageLabel")}
          </label>
          <textarea
            id="feedback-message"
            className="field min-h-24 resize-y"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={t("feedback.messagePlaceholder")}
            maxLength={1000}
            required
          />
        </div>

        {accountName ? (
          <p className="text-xs font-semibold text-ink/50">
            {t("feedback.sendingAs", { name: accountName })}
          </p>
        ) : (
          <div>
            <label
              htmlFor="feedback-name"
              className="text-sm font-semibold text-ink/75"
            >
              {t("feedback.nameLabel")}
            </label>
            <input
              id="feedback-name"
              className="field"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("feedback.namePlaceholder")}
              maxLength={60}
            />
          </div>
        )}

        {error ? (
          <p className="rounded-3xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={busy || message.trim().length < 3}
          className="btn-install w-full rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
        >
          {busy ? t("feedback.sending") : t("feedback.sendButton")}
        </button>
      </form>
    </div>
  );
}
