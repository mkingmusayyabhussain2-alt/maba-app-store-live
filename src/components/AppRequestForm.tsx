"use client";

import { useState, type FormEvent } from "react";

/**
 * App Request form — backend nahi hai (Supabase paused hai), is liye
 * request email se jati hai: submit dabate hi email app khulti hai,
 * subject + body pehle se bhara hota hai. Koi fake "ho gaya" message
 * nahi — agar email app na khule to "Email kholo" button bhi hai.
 */
const REQUEST_EMAIL = "maba.net.56z@gmail.com";

export default function AppRequestForm() {
  const [appName, setAppName] = useState("");
  const [note, setNote] = useState("");
  const [opened, setOpened] = useState(false);

  const mailto = `mailto:${REQUEST_EMAIL}?subject=${encodeURIComponent(
    `App Request: ${appName.trim()}`,
  )}&body=${encodeURIComponent(
    `App ka naam: ${appName.trim()}\n\nNote: ${note.trim() || "-"}\n\n— MABA App Store se request`,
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
    <div className="glass rounded-3xl p-5">
      <h2 className="text-base font-extrabold text-emerald-50">
        App Request karo
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-emerald-100/55">
        Jo app store mein nahi hai, us ka naam bhejo — request seedha MABA
        ko email se jayegi.
      </p>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <div>
          <label
            htmlFor="request-app-name"
            className="text-sm font-semibold text-emerald-100/75"
          >
            App ka naam
          </label>
          <input
            id="request-app-name"
            className="field"
            value={appName}
            onChange={(e) => setAppName(e.target.value)}
            placeholder="jaise: CapCut, Canva…"
            required
          />
        </div>
        <div>
          <label
            htmlFor="request-note"
            className="text-sm font-semibold text-emerald-100/75"
          >
            Note (marzi se)
          </label>
          <textarea
            id="request-note"
            className="field min-h-20 resize-y"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Is app ke baare mein kuch batana ho to…"
          />
        </div>
        <button
          type="submit"
          disabled={!appName.trim()}
          className="btn-install w-full rounded-full bg-emerald-500 px-4 py-2.5 text-sm font-bold text-emerald-950 disabled:opacity-50"
        >
          Email se request bhejo
        </button>
      </form>
      {opened ? (
        <div className="mt-3 rounded-2xl bg-white/5 px-4 py-3 ring-1 ring-white/10">
          <p className="text-sm text-emerald-100/75">
            Email app khul gayi hogi — wahan Send dabao. Agar email app nahi
            khuli to:
          </p>
          <a
            href={mailto}
            className="btn-install mt-3 inline-flex rounded-full bg-emerald-500 px-5 py-2 text-sm font-bold text-emerald-950"
          >
            Email kholo
          </a>
        </div>
      ) : null}
    </div>
  );
}
