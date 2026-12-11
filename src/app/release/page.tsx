"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { ErrorBox, Spinner } from "@/components/ui";
import { uploadToBlob } from "@/lib/blob-upload";
import { apiErrorMessage, apiJson, CATEGORIES, type MeResponse } from "@/components/types";

const inputCls = "field";
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

/** Screenshot ki preview — object URL aik dafa banti hai, unmount par revoke. */
function ShotPreview({ file, index }: { file: File; index: number }) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={`Screenshot ${index + 1}`}
        className="h-16 w-full rounded-2xl object-cover"
      />
      <span className="mt-1 line-clamp-1 text-[11px] font-semibold text-primary">
        {file.name}
      </span>
    </>
  );
}

type AccountState = "none" | "pending" | "approved" | "rejected" | "banned";

export default function ReleasePage() {
  const [checking, setChecking] = useState(true);
  const [accountState, setAccountState] = useState<AccountState>("none");
  const [accountEmail, setAccountEmail] = useState("");
  const [reviewNote, setReviewNote] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [developer, setDeveloper] = useState("");
  const [version, setVersion] = useState("1.0.0");
  const [packageName, setPackageName] = useState("");
  const [category, setCategory] = useState<string>("Apps");
  const [description, setDescription] = useState("");
  const [proofEmail, setProofEmail] = useState("");
  const [proofPhone, setProofPhone] = useState("");
  const [apk, setApk] = useState<File | null>(null);
  const [icon, setIcon] = useState<File | null>(null);
  const [shots, setShots] = useState<(File | null)[]>([null, null, null]);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiJson<MeResponse>(
          await fetch("/api/auth/me", { credentials: "same-origin" }),
          "Account check nahi ho saka.",
        );
        if (cancelled) return;
        const acct = data.account;
        if (!acct?.name) {
          setAccountState("none");
        } else if (acct.status === "approved") {
          setAccountState("approved");
          setAccountEmail(acct.email);
        } else if (acct.status === "pending") {
          setAccountState("pending");
        } else if (acct.status === "rejected") {
          setAccountState("rejected");
          setReviewNote(acct.review_note ?? null);
        } else if (acct.status === "banned") {
          setAccountState("banned");
          setReviewNote(acct.review_note ?? null);
        } else {
          setAccountState("pending");
        }
      } catch {
        if (!cancelled) setAccountState("none");
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function setShot(i: number, file: File | null) {
    setShots((prev) => {
      const next = [...prev];
      next[i] = file;
      return next;
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!apk) {
      setError("APK file zaroori hai — pehle apni app ki APK chuno.");
      return;
    }
    const missing = shots.filter((s) => !s).length;
    if (missing > 0) {
      setError(`3 screenshots zaroori hain — ${missing} aur select karo.`);
      return;
    }
    setBusy(true);
    setError(null);
    setProgress(null);
    try {
      // 1) APK seedha Blob par (bari file bhi chalegi — server se nahi guzarti).
      setProgress("APK upload ho rahi hai… 0%");
      const apkBlob = await uploadToBlob("apks", accountEmail, apk, (pct) =>
        setProgress(`APK upload ho rahi hai… ${pct}%`),
      );
      // 2) Icon (optional).
      let iconUrl: string | null = null;
      if (icon) {
        setProgress("Icon upload ho raha hai…");
        const iconBlob = await uploadToBlob("icons", accountEmail, icon);
        iconUrl = iconBlob.url;
      }
      // 3) 3 screenshots.
      const screenshotUrls: string[] = [];
      for (let i = 0; i < 3; i++) {
        const file = shots[i];
        if (!file) throw new Error("3 screenshots zaroori hain.");
        setProgress(`Screenshot ${i + 1}/3 upload ho raha hai…`);
        const shotBlob = await uploadToBlob("screenshots", accountEmail, file);
        screenshotUrls.push(shotBlob.url);
      }
      // 4) Metadata submit karo — APK ka sirf pathname jata hai.
      setProgress("Details submit ho rahi hain…");
      const res = await fetch("/api/release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          name: name.trim(),
          developer: developer.trim(),
          version: version.trim(),
          category,
          description: description.trim(),
          proof_email: proofEmail.trim(),
          proof_phone: proofPhone.trim(),
          apk_pathname: apkBlob.pathname,
          apk_size: apk.size,
          icon_url: iconUrl,
          screenshots: screenshotUrls,
          package_name: packageName.trim(),
        }),
      });
      if (!res.ok)
        throw new Error(
          await apiErrorMessage(res, "App submit nahi ho saki. Dobara try karo."),
        );
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "App submit nahi ho saki.");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  function resetForm() {
    setSubmitted(false);
    setName("");
    setDeveloper("");
    setVersion("1.0.0");
    setPackageName("");
    setCategory("Apps");
    setDescription("");
    setProofEmail("");
    setProofPhone("");
    setApk(null);
    setIcon(null);
    setShots([null, null, null]);
  }

  if (checking) return <Spinner label="Account check ho raha hai…" />;

  if (accountState === "none") {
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
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V7a4 4 0 018 0v4" />
          </svg>
        </div>
        <h1 className="mt-3 text-xl font-extrabold text-ink">
          Pehle account banao
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink/60">
          App release karne ke liye pehle apna account banana zaroori hai. Ye
          sirf 1 minute ka kaam hai — email par code aayega, koi password nahi.
        </p>
        <Link
          href="/account"
          className="btn-install mt-6 inline-flex rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-white"
        >
          Account Banao
        </Link>
      </div>
    );
  }

  if (accountState === "pending") {
    return (
      <div className="glass animate-pop-in mx-auto max-w-lg rounded-[2rem] border-amber-200 bg-amber-50 p-6 text-center">
        <div
          aria-hidden
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600"
        >
          <svg
            className="h-7 w-7"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
        </div>
        <h1 className="mt-3 text-xl font-extrabold text-amber-700">
          Aap ka account review mein hai
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-amber-700/80">
          Aap ki details save ho gayi hain. Store ka owner 1 din ke andar
          aap ka account approve karega — approve hote hi aap yahan se apni
          app submit kar sakenge. Tab tak submit band hai.
        </p>
        <Link
          href="/account"
          className="btn-install mt-6 inline-flex rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-white"
        >
          Mera Account Dekho
        </Link>
      </div>
    );
  }

  if (accountState === "rejected" || accountState === "banned") {
    return (
      <div className="glass animate-pop-in mx-auto max-w-lg rounded-[2rem] border-red-200 bg-red-50 p-6 text-center">
        <h1 className="mt-3 text-xl font-extrabold text-red-700">
          {accountState === "rejected"
            ? "Aap ka account reject kar diya gaya hai"
            : "Aap ka account ban hai"}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-red-700/80">
          {accountState === "rejected"
            ? "Owner ne aap ka account approve nahi kiya — is liye app submit nahi kar sakte."
            : "Aap ka account ban hai — is liye app submit nahi kar sakte. Owner se rabta karen."}
        </p>
        {reviewNote ? (
          <p className="mt-3 rounded-[1.5rem] bg-white/70 px-4 py-3 text-sm text-red-700/80">
            Wajah: {reviewNote}
          </p>
        ) : null}
        <Link
          href="/"
          className="btn-install mt-6 inline-flex rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-white"
        >
          Store par jao
        </Link>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="glass glow-soft animate-pop-in mx-auto max-w-lg rounded-[2rem] p-6 text-center">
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
        <h1 className="mt-3 text-xl font-extrabold text-ink">
          Application mil gayi!
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink/70">
          Your application is under review — please wait 2 business days.
        </p>
        <p className="mt-2 text-sm leading-relaxed text-ink/55">
          Owner aapki app check karega. Approve hote hi woh store mein public
          ho jayegi. Apni apps ki haalat "Mera Account" mein "Meri Apps" se
          dekh sakte ho.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link
            href="/account"
            className="btn-install rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-white"
          >
            Meri Apps Dekho
          </Link>
          <button
            type="button"
            onClick={resetForm}
            className="neo-chip rounded-full px-6 py-2.5 text-sm font-bold text-ink/85 hover:text-ink"
          >
            Aur App Submit Karo
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-up mx-auto max-w-lg">
      <h1 className="text-xl font-extrabold text-ink">
        Apni App Release Karo
      </h1>
      <p className="mt-1 text-sm leading-relaxed text-ink/55">
        Apni app ki details bharo, APK aur 3 screenshots upload karo. Owner
        review ke baad approve karega — tabhi app store mein public hogi.
      </p>

      {error ? (
        <div className="mt-4">
          <ErrorBox message={error} />
        </div>
      ) : null}

      <form onSubmit={submit} className="glass mt-5 space-y-4 rounded-[2rem] p-5">
        <div>
          <label htmlFor="rel-name" className="text-sm font-semibold text-ink/75">App ka naam *</label>
          <input id="rel-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Meri App" required />
        </div>
        <div>
          <label htmlFor="rel-dev" className="text-sm font-semibold text-ink/75">Developer ka naam *</label>
          <input id="rel-dev" className={inputCls} value={developer} onChange={(e) => setDeveloper(e.target.value)} placeholder="Developer / company ka naam" required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="rel-version" className="text-sm font-semibold text-ink/75">Version *</label>
            <input id="rel-version" className={inputCls} value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.0.0" required />
          </div>
          <div>
            <label htmlFor="rel-category" className="text-sm font-semibold text-ink/75">Category *</label>
            <select id="rel-category" className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.filter((c) => c !== "Sab").map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="rel-package" className="text-sm font-semibold text-ink/75">Package name (optional)</label>
          <input id="rel-package" className={inputCls} value={packageName} onChange={(e) => setPackageName(e.target.value)} placeholder="masalan com.example.app" />
          <p className="mt-1 text-xs text-ink/45">
            Aap ki app ka Android package name — country control ke liye.
            Na pata ho to khaali chhor do.
          </p>
        </div>
        <div>
          <label htmlFor="rel-desc" className="text-sm font-semibold text-ink/75">Description *</label>
          <textarea id="rel-desc" className={`${inputCls} min-h-24 resize-y`} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="App kya karti hai? Logon ko kyun pasand aayegi?" required />
        </div>

        <div>
          <label htmlFor="rel-apk" className="text-sm font-semibold text-ink/75">APK file *</label>
          <input
            id="rel-apk"
            type="file"
            accept=".apk,application/vnd.android.package-archive"
            required
            className="mt-1 block w-full cursor-pointer rounded-2xl border border-dashed border-primary/40 bg-primary/5 px-3 py-3 text-sm text-ink/80 file:mr-3 file:rounded-full file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:font-bold file:text-white"
            onChange={(e) => setApk(e.target.files?.[0] ?? null)}
          />
          {apk ? (
            <p className="mt-1 text-xs text-primary/80">
              {apk.name} — {(apk.size / (1024 * 1024)).toFixed(1)} MB
            </p>
          ) : (
            <p className="mt-1 text-xs text-ink/45">
              Sirf APK file upload karo — APK yahan nahi banti, pehle se bani
              hui APK chahiye. Bari APK bhi chalegi (zyada se zyada 100 MB).
            </p>
          )}
        </div>

        <div>
          <label htmlFor="rel-icon" className="text-sm font-semibold text-ink/75">App icon (optional)</label>
          <input
            id="rel-icon"
            type="file"
            accept="image/*"
            className="mt-1 block w-full cursor-pointer rounded-[1.25rem] border border-dashed border-lavender-soft bg-lavender/50 px-3 py-3 text-sm text-ink/80 file:mr-3 file:rounded-full file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:font-bold file:text-white"
            onChange={(e) => setIcon(e.target.files?.[0] ?? null)}
          />
          {icon ? <p className="mt-1 text-xs text-primary/80">{icon.name}</p> : null}
        </div>

        <div>
          <p className="text-sm font-semibold text-ink/75">
            Screenshots — 3 zaroori hain *
          </p>
          <p className="mt-1 text-xs text-ink/45">
            App ke 3 screenshots chuno (PNG, JPG ya WEBP). Ye app ke neeche
            store mein dikhaye jayenge.
          </p>
          <div className="mt-3 grid grid-cols-3 gap-3">
            {shots.map((shot, i) => (
              <div key={i}>
                <label
                  htmlFor={`rel-shot-${i + 1}`}
                  className="flex h-28 cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-primary/40 bg-primary/5 px-2 text-center"
                >
                  {shot ? (
                    <ShotPreview file={shot} index={i} />
                  ) : (
                    <>
                      <span className="text-xl font-black text-primary">+</span>
                      <span className="mt-1 text-[11px] font-semibold text-ink/60">
                        Screenshot {i + 1}
                      </span>
                    </>
                  )}
                </label>
                <input
                  id={`rel-shot-${i + 1}`}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  required
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    if (f && !IMAGE_TYPES.includes(f.type)) {
                      setError("Screenshot sirf PNG, JPG, WEBP ya GIF ho sakta hai.");
                      e.target.value = "";
                      return;
                    }
                    setShot(i, f);
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="neo-inset rounded-[1.75rem] p-4">
          <p className="text-sm font-bold text-ink">
            Proof — sirf ye do cheezein
          </p>
          <p className="mt-1 text-xs text-ink/50">
            Owner aapse rabta kar sake, is liye email aur phone number zaroori
            hain. Ye public nahi dikhaye jayenge.
          </p>
          <div className="mt-3 space-y-3">
            <div>
              <label htmlFor="rel-proof-email" className="text-sm font-semibold text-ink/75">Email *</label>
              <input id="rel-proof-email" type="email" className={inputCls} value={proofEmail} onChange={(e) => setProofEmail(e.target.value)} placeholder="aapki@email.com" required />
            </div>
            <div>
              <label htmlFor="rel-proof-phone" className="text-sm font-semibold text-ink/75">Phone number *</label>
              <input id="rel-proof-phone" type="tel" className={inputCls} value={proofPhone} onChange={(e) => setProofPhone(e.target.value)} placeholder="03XX-XXXXXXX" required />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="btn-install w-full rounded-full bg-primary px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
        >
          {busy ? (progress ?? "Submit ho rahi hai…") : "App Submit Karo"}
        </button>
        <p className="text-center text-xs text-ink/45">
          Submit karne ke baad app seedha public nahi hogi — pehle owner
          review karega.
        </p>
      </form>
    </div>
  );
}
