"use client";

import { useState, type FormEvent } from "react";
import { useLanguage } from "@/lib/i18n";

/**
 * App Request form — backend nahi hai, is liye
 * request email se jati hai: submit dabate hi email app khulti hai,
 * subject + body pehle se bhara hota hai. Koi fake "ho gaya" message
 * nahi — agar email app na khule to "Email kholo" button bhi hai.
 */
const REQUEST_EMAIL = "maba.net.56z@gmail.com";

export default function AppRequestForm() {
  const { t } = useLanguage();
  const [appName, setAppName] = useState("");
  const [note, setNote] = useState("");
  const [opened, setOpened] = useState(false);

  const mailto = `mailto:${REQUEST_EMAIL}?subject=${encodeURIComponent(
    t("request.emailSubject", { name: appName.trim() }),
  )}&body=${encodeURIComponent(
    t("request.emailBody", {
      name: appName.trim(),
      note: note.trim() || "-",
    }),
  )}`;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!appName.trim()) return;
    setOpened(true);
    try {
      window.location.href = mailto;
    } catch {
      // Email app na khule to neeche "Email kholo" button kaam aayega.
    }
  }

  return (
    <div className="glass rounded-[2rem] p-5">
      <h2 className="text-base font-extrabold tracking-tight text-ink">
        {t("request.title")}
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-ink/55">
        {t("request.subtitle")}
      </p>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <div>
          <label
            htmlFor="request-app-name"
            className="text-sm font-semibold text-ink/75"
          >
            {t("request.appNameLabel")}
          </label>
          <input
            id="request-app-name"
            className="field"
            value={appName}
            onChange={(e) => setAppName(e.target.value)}
            placeholder={t("request.appNamePlaceholder")}
            required
          />
        </div>
        <div>
          <label
            htmlFor="request-note"
            className="text-sm font-semibold text-ink/75"
          >
            {t("request.noteLabel")}
          </label>
          <textarea
            id="request-note"
            className="field min-h-20 resize-y"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("request.notePlaceholder")}
          />
        </div>
        <button
          type="submit"
          disabled={!appName.trim()}
          className="btn-install w-full rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
        >
          {t("request.sendButton")}
        </button>
      </form>
      {opened ? (
        <div className="neo-inset mt-3 rounded-[1.5rem] px-4 py-3">
          <p className="text-sm text-ink/75">
            {t("request.openedHint")}
          </p>
          <a
            href={mailto}
            className="btn-install mt-3 inline-flex rounded-full bg-primary px-5 py-2 text-sm font-bold text-white"
          >
            {t("request.openEmail")}
          </a>
        </div>
      ) : null}
    </div>
  );
}
