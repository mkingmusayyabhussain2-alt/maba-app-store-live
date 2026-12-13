"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ErrorBox, Spinner } from "@/components/ui";
import TextSizeControl from "@/components/TextSizeControl";
import { useLanguage } from "@/lib/i18n";
import { LanguageList } from "@/components/LanguagePicker";
import MyAppsSection from "@/components/MyApps";
import FeedbackForm from "@/components/FeedbackForm";
import {
  apiErrorMessage,
  apiJson,
  formatDate,
  initialsOf,
  LANGUAGES,
  PURPOSES,
  type Account,
  type AppealStatusResponse,
  type MeResponse,
} from "@/components/types";

type Step = 1 | 2 | 3;

const inputCls = "field";

function StepDots({ step }: { step: Step }) {
  const { t } = useLanguage();
  return (
    <div className="flex items-center gap-2" aria-label={t("account.stepOf", { step })}>
      {[1, 2, 3].map((n) => (
        <span
          key={n}
          className={`h-2 flex-1 rounded-full transition ${
            n <= step
              ? "bg-gradient-to-r from-violet to-primary shadow-[0_2px_8px_rgba(47,47,126,0.35)]"
              : "bg-lavender-soft"
          }`}
        />
      ))}
    </div>
  );
}

type UsernameState = "idle" | "checking" | "available" | "taken" | "invalid" | "reserved";

/** Username live check — likhte hi server se poochta hai (debounce ke saath). */
function useUsernameAvailability(value: string, enabled: boolean): UsernameState {
  const [state, setState] = useState<UsernameState>("idle");
  useEffect(() => {
    const u = value.trim();
    if (!enabled || !u) {
      setState("idle");
      return;
    }
    if (!/^[a-zA-Z0-9_.]{3,20}$/.test(u) || /^[._]/.test(u) || /[._]$/.test(u) || u.includes("..")) {
      setState("invalid");
      return;
    }
    setState("checking");
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/auth/username-available?username=${encodeURIComponent(u)}`,
          { credentials: "same-origin" },
        );
        const data = (await res.json()) as { available?: boolean; reason?: string };
        if (cancelled) return;
        if (data.available) setState("available");
        else if (data.reason === "reserved") setState("reserved");
        else if (data.reason === "invalid") setState("invalid");
        else setState("taken");
      } catch {
        if (!cancelled) setState("idle");
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value, enabled]);
  return state;
}

function UsernameHint({ state }: { state: UsernameState }) {
  const { t } = useLanguage();
  if (state === "idle") return null;
  const text =
    state === "checking"
      ? t("account.usernameChecking")
      : state === "available"
        ? t("account.usernameAvailable")
        : state === "taken"
          ? t("account.usernameTaken")
          : state === "reserved"
            ? t("account.usernameReserved")
            : t("account.usernameInvalid");
  return (
    <p className={`mt-1 text-xs font-semibold ${state === "available" ? "text-emerald-600" : state === "checking" ? "text-ink/45" : "text-red-600"}`}>
      {text}
    </p>
  );
}

/** Login | Account Banao tabs — auth ke oopar. */
function AuthTabs({
  mode,
  onChange,
}: {
  mode: "password" | "signup" | "forgot" | "old";
  onChange: (m: "password" | "signup") => void;
}) {
  const { t } = useLanguage();
  const tab = (active: boolean) =>
    `flex-1 rounded-full px-4 py-2.5 text-sm font-bold transition ${
      active ? "bg-primary text-white shadow-[0_4px_14px_rgba(47,47,126,0.35)]" : "text-ink/60 hover:text-ink"
    }`;
  return (
    <div className="glass mt-4 flex gap-1 rounded-full p-1" role="tablist">
      <button type="button" role="tab" aria-selected={mode === "password"} className={tab(mode === "password")} onClick={() => onChange("password")}>
        {t("account.login")}
      </button>
      <button type="button" role="tab" aria-selected={mode === "signup"} className={tab(mode === "signup")} onClick={() => onChange("signup")}>
        {t("account.createAccountTitle")}
      </button>
    </div>
  );
}

export default function AccountPage() {
  const { t } = useLanguage();
  const [meLoading, setMeLoading] = useState(true);
  const [meError, setMeError] = useState<string | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [bannedEmail, setBannedEmail] = useState<string | null>(null);

  const [step, setStep] = useState<Step>(1);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  // Naya account review mein gaya ho to ye notice dikhta hai (session nahi milta).
  const [pendingNotice, setPendingNotice] = useState(false);

  // Login mode: password (default — sirf username + password),
  // signup (naya account, aik baar OTP), old (purana account —
  // username set karna), forgot (password reset).
  const [loginMode, setLoginMode] = useState<"password" | "signup" | "forgot" | "old">("password");
  // Ban notice + appeal — login karte waqt ban mile to ye panel dikhta hai.
  const [banPanel, setBanPanel] = useState<{
    email: string;
    ban_until: string | null;
    review_note: string | null;
    auto_banned?: boolean;
  } | null>(null);
  // Login screen se seedhi appeal (account band hai, login nahi ho raha).
  const [appealMode, setAppealMode] = useState(false);

  // Password login
  const [loginId, setLoginId] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Forgot password (code se naya password)
  const [forgotStep, setForgotStep] = useState<1 | 2>(1);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotCode, setForgotCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [forgotUsername, setForgotUsername] = useState("");
  const [forgotNeedsUsername, setForgotNeedsUsername] = useState(false);
  const forgotUsernameState = useUsernameAvailability(forgotUsername, forgotNeedsUsername);

  // Username/password set karna (profile view mein)
  const [credUsername, setCredUsername] = useState("");
  const [credPassword, setCredPassword] = useState("");
  const [credConfirm, setCredConfirm] = useState("");
  const [credBusy, setCredBusy] = useState(false);
  const [credMsg, setCredMsg] = useState<string | null>(null);
  const [credErr, setCredErr] = useState<string | null>(null);

  // Signup / purana account — username + password (step 3)
  const [signupUsername, setSignupUsername] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirm, setSignupConfirm] = useState("");
  const usernameState = useUsernameAvailability(signupUsername, step === 3 || Boolean(account && !account.name));

  // Details form
  const [name, setName] = useState("");
  const [place, setPlace] = useState("");
  const [purpose, setPurpose] = useState<string>("download");
  const [language, setLanguage] = useState<string>("Roman Urdu");

  // Profile view state
  const [editing, setEditing] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [logoutConfirm, setLogoutConfirm] = useState("");
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [logoutDone, setLogoutDone] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const purposeLabels: Record<string, string> = {
    download: t("account.purposeDownload"),
    upload: t("account.purposeUpload"),
    both: t("account.purposeBoth"),
  };

  /** Server ke error code ko user ki zuban mein badlo. */
  const mapErrorCode = useCallback(
    (data: { code?: string; retry_after_seconds?: number; attempts_left?: number; error?: string } | null, fallback: string): string => {
      const minutes = Math.max(1, Math.ceil((data?.retry_after_seconds ?? 300) / 60));
      switch (data?.code) {
        case "use_password":
          return t("account.usePasswordLogin");
        case "otp_cooldown":
          return t("account.otpCooldown", { minutes });
        case "login_locked":
          return t("account.loginLocked", { minutes });
        case "wrong_credentials":
          return typeof data?.attempts_left === "number"
            ? t("account.attemptsLeft", { count: data.attempts_left })
            : t("account.wrongCredentials");
        case "auto_banned":
          return t("account.autoBannedBody");
        case "username_taken":
          return t("account.usernameTaken");
        case "username_invalid":
          return t("account.usernameInvalid");
        case "username_reserved":
          return t("account.usernameReserved");
        case "password_too_short":
          return t("account.passwordTooShort");
        case "username_required":
          return t("account.forgotUsernameNeeded");
        default:
          return data?.error ?? fallback;
      }
    },
    [t],
  );

  const applyMe = useCallback((data: MeResponse) => {
    setBannedEmail(data.bannedEmail ?? null);
    setAccount(data.account ?? null);
    if (data.account) {
      const acct = data.account;
      setEmail(acct.email);
      setName(acct.name ?? "");
      setPlace(acct.place ?? "");
      setPurpose(
        PURPOSES.some((p) => p.value === acct.purpose)
          ? (acct.purpose as string)
          : "download",
      );
      setLanguage(acct.language ?? "Roman Urdu");
      setCredUsername(acct.username ?? "");
      setCredPassword("");
      setCredConfirm("");
      setCredMsg(null);
      setCredErr(null);
    }
  }, []);

  const fetchMe = useCallback(async (): Promise<MeResponse> => {
    return apiJson<MeResponse>(
      await fetch("/api/auth/me", { credentials: "same-origin" }),
      t("account.loadDetailsError"),
    );
  }, [t]);

  const loadMe = useCallback(async () => {
    setMeLoading(true);
    setMeError(null);
    try {
      applyMe(await fetchMe());
    } catch (e) {
      setMeError(e instanceof Error ? e.message : t("account.loadError"));
    } finally {
      setMeLoading(false);
    }
  }, [applyMe, fetchMe, t]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchMe();
        if (!cancelled) applyMe(data);
      } catch (e) {
        if (!cancelled)
          setMeError(e instanceof Error ? e.message : t("account.loadError"));
      } finally {
        if (!cancelled) setMeLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyMe, fetchMe, t]);

  async function requestCode(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/request-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!res.ok) {
        // Ban mila ho to ban notice + appeal panel dikhao (code ka error nahi).
        let banData: unknown = null;
        try {
          banData = await res.clone().json();
        } catch {
          // JSON nahi — neeche generic error dikhega.
        }
        const b = banData as {
          banned?: boolean;
          ban_until?: string | null;
          review_note?: string | null;
          email?: string;
          code?: string;
          retry_after_seconds?: number;
          error?: string;
        } | null;
        if (b?.banned) {
          setBanPanel({
            email: b.email ?? email.trim(),
            ban_until: b.ban_until ?? null,
            review_note: b.review_note ?? null,
          });
          setError(null);
          setInfo(null);
          return;
        }
        if (b?.code === "use_password") {
          // Username/password set hai — OTP login band, login tab par bhejo.
          setLoginMode("password");
          setInfo(t("account.usePasswordLogin"));
          setError(null);
          return;
        }
        throw new Error(mapErrorCode(b, t("account.codeSendFailedRetry")));
      }
      const data = (await res.json().catch(() => ({}))) as { existing_account?: boolean };
      // Purana account nikla to migration wala rasta, naya hai to signup.
      setLoginMode(data.existing_account ? "old" : "signup");
      setInfo(t("account.codeSentInbox"));
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("account.codeSendFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: email.trim(), code: code.trim() }),
      });
      if (!res.ok)
        throw new Error(
          await apiErrorMessage(res, t("account.codeWrongRetry")),
        );
      setInfo(t("account.emailVerified"));
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("account.codeVerifyFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function loginWithPassword(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/login-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ login: loginId.trim(), password: loginPassword }),
      });
      if (!res.ok) {
        // Ban mila ho to ban notice + appeal panel dikhao.
        let banData: unknown = null;
        try {
          banData = await res.clone().json();
        } catch {
          // JSON nahi — neeche generic error dikhega.
        }
        const b = banData as {
          banned?: boolean;
          auto_banned?: boolean;
          ban_until?: string | null;
          review_note?: string | null;
          email?: string;
          code?: string;
          retry_after_seconds?: number;
          attempts_left?: number;
          error?: string;
        } | null;
        if (b?.banned) {
          setBanPanel({
            email: b.email ?? loginId.trim(),
            ban_until: b.ban_until ?? null,
            review_note: b.review_note ?? null,
            auto_banned: Boolean(b.auto_banned),
          });
          setError(null);
          setLoginPassword("");
          return;
        }
        throw new Error(mapErrorCode(b, t("account.loginFailedRetry")));
      }
      setInfo(t("account.loginWelcome"));
      setLoginPassword("");
      await loadMe();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("account.loginFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function forgotPassword(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      if (!res.ok) {
        let banData: unknown = null;
        try {
          banData = await res.clone().json();
        } catch {
          // JSON nahi — neeche generic error dikhega.
        }
        const b = banData as {
          banned?: boolean;
          ban_until?: string | null;
          review_note?: string | null;
          email?: string;
        } | null;
        if (b?.banned) {
          setBanPanel({
            email: b.email ?? forgotEmail.trim(),
            ban_until: b.ban_until ?? null,
            review_note: b.review_note ?? null,
          });
          setError(null);
          return;
        }
        throw new Error(
          mapErrorCode(
            banData as { code?: string; retry_after_seconds?: number; error?: string } | null,
            t("account.codeSendFailedRetry"),
          ),
        );
      }
      setInfo(t("account.codeSentIfAccount"));
      setForgotStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("account.codeSendFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(e: FormEvent) {
    e.preventDefault();
    if (newPassword !== newPasswordConfirm) {
      setError(t("account.passwordsMismatch"));
      return;
    }
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          email: forgotEmail.trim(),
          code: forgotCode.trim(),
          new_password: newPassword,
          ...(forgotNeedsUsername ? { username: forgotUsername.trim() } : {}),
        }),
      });
      if (!res.ok) {
        const data = (await res.clone().json().catch(() => null)) as {
          code?: string;
          error?: string;
        } | null;
        if (data?.code === "username_required") {
          // Purana account hai, username set nahi — wahi code chalega.
          setForgotNeedsUsername(true);
          setError(t("account.forgotUsernameNeeded"));
          return;
        }
        throw new Error(mapErrorCode(data, t("account.passwordChangeFailed")));
      }
      const data = (await res.json().catch(() => ({}))) as { username?: string | null };
      setInfo(t("account.passwordChanged"));
      setLoginId(data.username ?? "");
      setNewPassword("");
      setNewPasswordConfirm("");
      setForgotCode("");
      setForgotStep(1);
      setForgotNeedsUsername(false);
      setForgotUsername("");
      setLoginMode("password");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("account.passwordChangeFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function saveCredentials(e: FormEvent) {
    e.preventDefault();
    if (credPassword !== credConfirm) {
      setCredErr(t("account.passwordsMismatch"));
      return;
    }
    setCredBusy(true);
    setCredErr(null);
    setCredMsg(null);
    try {
      const res = await fetch("/api/auth/set-credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ username: credUsername.trim(), password: credPassword }),
      });
      if (!res.ok) {
        const data = (await res.clone().json().catch(() => null)) as {
          code?: string;
          error?: string;
        } | null;
        throw new Error(mapErrorCode(data, t("account.credentialsSaveFailed")));
      }
      setCredMsg(t("account.credentialsSaved"));
      setCredPassword("");
      setCredConfirm("");
      await loadMe();
    } catch (err) {
      setCredErr(err instanceof Error ? err.message : t("account.credentialsSaveFailed"));
    } finally {
      setCredBusy(false);
    }
  }

  async function completeProfile(e: FormEvent) {
    e.preventDefault();
    if (signupPassword !== signupConfirm) {
      setError(t("account.passwordsMismatch"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/complete-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          name: name.trim(),
          place: place.trim(),
          purpose,
          language,
          username: signupUsername.trim(),
          password: signupPassword,
        }),
      });
      if (!res.ok) {
        const data = (await res.clone().json().catch(() => null)) as {
          code?: string;
          error?: string;
        } | null;
        if (data?.code === "use_password") {
          setLoginMode("password");
          setInfo(t("account.usePasswordLogin"));
          setError(null);
          return;
        }
        throw new Error(mapErrorCode(data, t("account.profileSaveFailed")));
      }
      const data = (await res.json()) as {
        status?: string;
        account?: unknown;
      };
      if (data.status === "pending") {
        // Account review mein chala gaya — session nahi mila.
        setPendingNotice(true);
        setInfo(null);
        return;
      }
      setInfo(loginMode === "old" ? t("account.usernameSetDone") : t("account.accountCreated"));
      setSignupPassword("");
      setSignupConfirm("");
      await loadMe();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("account.profileSaveFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function updateProfile(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/update-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          name: name.trim(),
          place: place.trim(),
          purpose,
          language,
        }),
      });
      if (!res.ok)
        throw new Error(
          await apiErrorMessage(res, t("account.profileUpdateFailed")),
        );
      setEditing(false);
      setInfo(t("account.profileUpdated"));
      await loadMe();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("account.profileUpdateFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function uploadPhoto(file: File) {
    setPhotoBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("photo", file);
      const res = await fetch("/api/auth/photo", {
        method: "POST",
        credentials: "same-origin",
        body: fd,
      });
      if (!res.ok)
        throw new Error(
          await apiErrorMessage(res, t("account.photoUploadFailed")),
        );
      setInfo(t("account.photoAdded"));
      await loadMe();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("account.photoUploadFailed"));
    } finally {
      setPhotoBusy(false);
    }
  }

  async function removePhoto() {
    setPhotoBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/photo", {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!res.ok)
        throw new Error(
          await apiErrorMessage(res, t("account.photoRemoveFailed")),
        );
      setInfo(t("account.photoRemoved"));
      await loadMe();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("account.photoRemoveFailed"));
    } finally {
      setPhotoBusy(false);
    }
  }

  async function permanentLogout() {
    if (!account) return;
    setLogoutBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/logout-permanent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: account.email }),
      });
      if (!res.ok)
        throw new Error(
          await apiErrorMessage(res, t("account.logoutFailedRetry")),
        );
      setLogoutDone(true);
      setAccount(null);
      setLogoutConfirm("");
      await loadMe();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("account.logoutFailed"));
    } finally {
      setLogoutBusy(false);
    }
  }

  if (meLoading) return <Spinner label={t("account.loading")} />;
  if (meError) return <ErrorBox message={meError} onRetry={() => void loadMe()} />;

  // ---- Banned email ----
  if (bannedEmail) {
    return (
      <div className="glass animate-pop-in mx-auto max-w-lg rounded-[2rem] border-red-200 bg-red-50 p-6 text-center">
        <div
          aria-hidden
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600"
        >
          <svg
            className="h-7 w-7"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </div>
        <h1 className="mt-3 text-xl font-extrabold text-red-700">{t("account.emailBannedTitle")}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-red-700/80">
          {t("account.emailBannedBody", { email: bannedEmail })}
        </p>
        <Link
          href="/"
          className="btn-install mt-6 inline-flex rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-white"
        >{t("account.goToStore")}
        </Link>
      </div>
    );
  }

  // ---- Account review mein hai (naya account, abhi approve nahi hua) ----
  if (pendingNotice) {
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
        <h1 className="mt-3 text-xl font-extrabold text-amber-700">{t("account.underReviewTitle")}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-amber-700/80">
          {t("account.pendingBody")}
        </p>
        <Link
          href="/"
          className="btn-install mt-6 inline-flex rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-white"
        >{t("account.goToStore")}
        </Link>
      </div>
    );
  }

  // ---- Ban hai (session abhi bhi hai to) — ban notice + appeal form ----
  if (account && account.name && account.status === "banned") {
    return (
      <div className="animate-fade-up mx-auto max-w-lg">
        <BanAppealBox
          email={account.email}
          banUntil={account.ban_until}
          reviewNote={account.review_note}
        />
      </div>
    );
  }

  // ---- Session hai lekin account abhi approved nahi (reject ya review mein) ----
  if (account && account.name && account.status && account.status !== "approved") {
    const rejected = account.status === "rejected";
    return (
      <div className="glass animate-pop-in mx-auto max-w-lg rounded-[2rem] border-amber-200 bg-amber-50 p-6 text-center">
        <div
          aria-hidden
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
            rejected
              ? "bg-red-50 text-red-600"
              : "bg-amber-50 text-amber-600"
          }`}
        >
          {rejected ? (
            <svg
              className="h-7 w-7"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          ) : (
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
          )}
        </div>
        <h1 className="mt-3 text-xl font-extrabold text-amber-700">
          {rejected
            ? t("account.rejectedTitle")
            : t("account.underReviewTitle")}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-amber-700/80">
          {rejected
            ? t("account.rejectedBody")
            : t("account.reviewBody")}
        </p>
        {rejected && account.review_note ? (
          <p className="mt-3 rounded-[1.5rem] bg-white/70 px-4 py-3 text-sm text-amber-700/80">
            {t("account.reason", { note: account.review_note })}
          </p>
        ) : null}
        <Link
          href="/"
          className="btn-install mt-6 inline-flex rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-white"
        >{t("account.goToStore")}
        </Link>
      </div>
    );
  }

  // ---- Logged-in profile ----
  if (account && account.name) {
    return (
      <div className="animate-fade-up mx-auto max-w-lg space-y-4">
        <h1 className="text-xl font-extrabold text-ink">{t("account.myAccount")}</h1>
        {info ? (
          <p className="glass animate-pop-in rounded-[2rem] border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary">
            {info}
          </p>
        ) : null}
        {error ? <ErrorBox message={error} /> : null}

        <div className="glass glow-soft rounded-[2rem] p-6 text-center">
          {account.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={account.avatar_url}
              alt={t("account.profilePhoto")}
              className="mx-auto h-24 w-24 rounded-full object-cover ring-4 ring-primary shadow-[0_0_28px_rgba(47,47,126,0.25)]"
            />
          ) : (
            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-primary to-navy-deep text-3xl font-black text-white ring-4 ring-primary shadow-[0_0_28px_rgba(47,47,126,0.25)]">
              {initialsOf(account.name, account.email)}
            </div>
          )}
          <h2 className="mt-4 text-xl font-extrabold text-ink">
            {account.name}
          </h2>
          <p className="mt-0.5 text-sm text-ink/60">{account.email}</p>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label={t("account.chooseProfilePhoto")}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void uploadPhoto(f);
              e.target.value = "";
            }}
          />
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              disabled={photoBusy}
              onClick={() => fileRef.current?.click()}
              className="btn-install rounded-full bg-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
            >
              {photoBusy
                ? t("account.uploading")
                : account.avatar_url
                  ? t("account.changePhoto")
                  : t("account.addPhoto")}
            </button>
            {account.avatar_url ? (
              <button
                type="button"
                disabled={photoBusy}
                onClick={() => void removePhoto()}
                className="neo-chip rounded-full px-4 py-2 text-sm font-bold text-ink/85 hover:text-ink disabled:opacity-50"
              >{t("account.removePhoto")}
              </button>
            ) : null}
          </div>
        </div>

        {editing ? (
          <form onSubmit={updateProfile} className="glass rounded-[2rem] p-5">
            <h3 className="text-base font-extrabold tracking-tight text-ink">{t("account.editDetailsHeading")}
            </h3>
            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="edit-name" className="text-sm font-semibold text-ink/75">{t("account.name")}</label>
                <input id="edit-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="edit-place" className="text-sm font-semibold text-ink/75">{t("account.place")}</label>
                <input id="edit-place" className={inputCls} value={place} onChange={(e) => setPlace(e.target.value)} placeholder={t("account.placePlaceholder")} required />
              </div>
              <div>
                <label htmlFor="edit-purpose" className="text-sm font-semibold text-ink/75">{t("account.purpose")}</label>
                <select id="edit-purpose" className={inputCls} value={purpose} onChange={(e) => setPurpose(e.target.value)}>
                  {PURPOSES.map((p) => (
                    <option key={p.value} value={p.value}>{purposeLabels[p.value] ?? p.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="edit-language" className="text-sm font-semibold text-ink/75">{t("account.language")}</label>
                <select id="edit-language" className={inputCls} value={language} onChange={(e) => setLanguage(e.target.value)}>
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <button type="submit" disabled={busy} className="btn-install flex-1 rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                {busy ? t("account.saving") : t("common.save")}
              </button>
              <button type="button" onClick={() => setEditing(false)} className="neo-chip rounded-full px-4 py-2.5 text-sm font-bold text-ink/85 hover:text-ink">{t("common.cancel")}
              </button>
            </div>
          </form>
        ) : (
          <div className="glass rounded-[2rem] p-5">
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-ink/50">{t("account.name")}</dt><dd className="font-semibold text-ink">{account.name}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-ink/50">{t("account.email")}</dt><dd className="break-all font-semibold text-ink">{account.email}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-ink/50">{t("account.place")}</dt><dd className="font-semibold text-ink">{account.place ?? "—"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-ink/50">{t("account.purpose")}</dt><dd className="font-semibold text-ink">{(account.purpose ? purposeLabels[account.purpose] : undefined) ?? account.purpose ?? "—"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-ink/50">{t("account.language")}</dt><dd className="font-semibold text-ink">{account.language ?? "—"}</dd></div>
            </dl>
            <button
              type="button"
              onClick={() => {
                setEditing(true);
                setError(null);
              }}
              className="btn-install mt-5 w-full rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-white"
            >{t("account.editDetails")}
            </button>
          </div>
        )}

        {/* Meri Apps — developer dashboard: apni apps, edit, nai update */}
        <MyAppsSection email={account.email} />

        {/* Username / password — dobara Gmail code ke baghair login ke liye */}
        <div className="glass rounded-[2rem] p-5">
          <h3 className="text-base font-extrabold tracking-tight text-ink">{t("account.loginDetails")}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-ink/60">
            {t("account.username")}:{" "}
            <strong className="text-ink">
              {account.username ?? t("account.valueNotSet")}
            </strong>{" "}
            • {t("account.password")}:{" "}
            <strong className="text-ink">
              {account.has_password ? t("account.valueSet") : t("account.valueNotSet")}
            </strong>
          </p>
          <p className="mt-1 text-xs text-ink/45">
            {t("account.loginDetailsHint")}
          </p>
          <form onSubmit={saveCredentials} className="mt-4 space-y-3">
            <div>
              <label htmlFor="cred-username" className="text-sm font-semibold text-ink/75">{t("account.username")}</label>
              <input
                id="cred-username"
                className={inputCls}
                value={credUsername}
                onChange={(e) => setCredUsername(e.target.value)}
                placeholder={t("account.usernamePlaceholder")}
                autoComplete="username"
                disabled={Boolean(account.username)}
                required
              />
              {account.username ? (
                <p className="mt-1 text-xs text-ink/45">
                  {t("account.usernameLocked")}
                </p>
              ) : null}
            </div>
            <div>
              <label htmlFor="cred-password" className="text-sm font-semibold text-ink/75">
                {account.has_password ? t("account.newPassword") : "Password"}
              </label>
              <input
                id="cred-password"
                type="password"
                className={inputCls}
                value={credPassword}
                onChange={(e) => setCredPassword(e.target.value)}
                placeholder={t("account.minPasswordPlaceholder")}
                autoComplete="new-password"
                required
                minLength={8}
              />
            </div>
            <div>
              <label htmlFor="cred-confirm" className="text-sm font-semibold text-ink/75">{t("account.repeatPassword")}</label>
              <input
                id="cred-confirm"
                type="password"
                className={inputCls}
                value={credConfirm}
                onChange={(e) => setCredConfirm(e.target.value)}
                placeholder={t("account.repeatPassword")}
                autoComplete="new-password"
                required
                minLength={8}
              />
            </div>
            {credErr ? <ErrorBox message={credErr} /> : null}
            {credMsg ? (
              <p className="glass animate-pop-in rounded-[2rem] border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary">
                {credMsg}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={credBusy}
              className="btn-install w-full rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              {credBusy ? t("account.saving") : t("account.saveCredentials")}
            </button>
          </form>
        </div>

        {/* Settings — text size (is phone/browser mein save hota hai) */}
        <div className="glass rounded-[2rem] p-5">
          <h3 className="text-base font-extrabold tracking-tight text-ink">{t("account.settings")}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-ink/60">
            {t("account.textSizeHint")}
          </p>
          <div className="mt-4">
            <TextSizeControl />
          </div>
        </div>

        <LanguageList />

        {/* Review / Masla Batao — seedha owner ke Admin panel mein */}
        <FeedbackForm />

        {/* Permanent log out */}
        <div className="glass rounded-[2rem] border-red-200 bg-red-50 p-5">
          <h3 className="text-base font-extrabold text-red-600">{t("account.permanentLogout")}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-red-700/75">
            {t("account.permanentLogoutWarning")}
          </p>
          {logoutDone ? (
            <p className="mt-3 rounded-3xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
              {t("account.accountClosed")}
            </p>
          ) : (
            <>
              <label htmlFor="logout-confirm" className="mt-4 block text-sm font-semibold text-red-700/85">
                {t("account.confirmEmailLabel", { email: account.email })}
              </label>
              <input
                id="logout-confirm"
                type="email"
                className={inputCls}
                value={logoutConfirm}
                onChange={(e) => setLogoutConfirm(e.target.value)}
                placeholder={account.email}
                autoComplete="off"
              />
              <button
                type="button"
                disabled={logoutBusy || logoutConfirm.trim() !== account.email}
                onClick={() => void permanentLogout()}
                className="mt-3 w-full rounded-full bg-red-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-600 disabled:opacity-40"
              >
                {logoutBusy ? t("account.working") : t("account.logoutForever")}
              </button>
              {logoutConfirm && logoutConfirm.trim() !== account.email ? (
                <p className="mt-2 text-xs text-red-600/80">
                  {t("account.emailMismatchHint")}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
    );
  }

  // ---- Ban notice + appeal (login karte waqt ban mila ho) ----
  if (banPanel && !account) {
    return (
      <div className="animate-fade-up mx-auto max-w-lg">
        <BanAppealBox
          email={banPanel.email}
          banUntil={banPanel.ban_until}
          reviewNote={banPanel.review_note}
          autoBanned={banPanel.auto_banned}
          onBack={() => {
            setBanPanel(null);
            setError(null);
          }}
        />
      </div>
    );
  }

  // ---- Seedhi appeal (login screen se, session ke baghair) ----
  if (!account && appealMode) {
    return (
      <div className="animate-fade-up mx-auto max-w-lg">
        <DirectAppealBox
          initialLogin={loginId.trim()}
          onBack={() => {
            setAppealMode(false);
            setError(null);
            setInfo(null);
          }}
        />
      </div>
    );
  }

  // ---- Username/password login (default) ----
  if (!account && loginMode === "password") {
    return (
      <div className="animate-fade-up mx-auto max-w-lg">
        <h1 className="text-xl font-extrabold text-ink">{t("account.login")}</h1>
        <p className="mt-1 text-sm text-ink/55">
          {t("account.loginSubtitle")}
        </p>
        <AuthTabs
          mode={loginMode}
          onChange={(m) => {
            setStep(1);
            setError(null);
            setInfo(null);
            setLoginMode(m);
          }}
        />

        {info ? (
          <p className="glass animate-pop-in mt-4 rounded-[2rem] border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary">
            {info}
          </p>
        ) : null}
        {error ? (
          <div className="mt-4">
            <ErrorBox message={error} />
          </div>
        ) : null}

        <form onSubmit={loginWithPassword} className="glass mt-4 rounded-[2rem] p-5">
          <div>
            <label htmlFor="login-id" className="text-sm font-semibold text-ink/75">{t("account.username")}</label>
            <input
              id="login-id"
              className={inputCls}
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              placeholder={t("account.usernamePlaceholder")}
              autoComplete="username"
              required
            />
          </div>
          <div className="mt-3">
            <label htmlFor="login-password" className="text-sm font-semibold text-ink/75">{t("account.password")}</label>
            <input
              id="login-password"
              type="password"
              className={inputCls}
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              placeholder={t("account.yourPasswordPlaceholder")}
              autoComplete="current-password"
              required
            />
          </div>
          <button
            type="submit"
            disabled={busy || !loginId.trim() || !loginPassword}
            className="btn-install mt-5 w-full rounded-full bg-primary px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy ? t("account.checking") : t("account.login")}
          </button>
          <button
            type="button"
            onClick={() => {
              setForgotEmail("");
              setForgotStep(1);
              setError(null);
              setInfo(null);
              setLoginMode("forgot");
            }}
            className="mt-3 w-full text-sm font-semibold text-primary/80 hover:text-primary"
          >{t("account.forgotPasswordLink")}
          </button>
          <button
            type="button"
            onClick={() => {
              setStep(1);
              setError(null);
              setInfo(null);
              setLoginMode("old");
            }}
            className="mt-1 w-full text-sm font-semibold text-primary/80 hover:text-primary"
          >{t("account.oldAccountLink")}
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setInfo(null);
              setAppealMode(true);
            }}
            className="mt-1 w-full text-sm font-semibold text-red-600/80 hover:text-red-600"
          >{t("account.appealLink")}
          </button>
          <p className="mt-3 text-center text-xs leading-relaxed text-ink/45">
            {t("account.loginAttemptsHint")}
          </p>
        </form>
        <p className="mt-3 text-center text-xs text-ink/45">
          {t("account.newAccountHint")}
        </p>
        <div className="mt-4">
          <LanguageList />
        </div>
      </div>
    );
  }

  // ---- Forgot password (code se naya password) ----
  if (!account && loginMode === "forgot") {
    return (
      <div className="animate-fade-up mx-auto max-w-lg">
        <h1 className="text-xl font-extrabold text-ink">{t("account.forgotTitle")}
        </h1>
        <p className="mt-1 text-sm text-ink/55">
          {t("account.forgotSubtitle")}
        </p>
        <AuthTabs
          mode={loginMode}
          onChange={(m) => {
            setStep(1);
            setError(null);
            setInfo(null);
            setLoginMode(m);
          }}
        />

        {info ? (
          <p className="glass animate-pop-in mt-4 rounded-[2rem] border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary">
            {info}
          </p>
        ) : null}
        {error ? (
          <div className="mt-4">
            <ErrorBox message={error} />
          </div>
        ) : null}

        {forgotStep === 1 ? (
          <form onSubmit={forgotPassword} className="glass mt-4 rounded-[2rem] p-5">
            <label htmlFor="forgot-email" className="block text-sm font-semibold text-ink/75">
              Email
            </label>
            <input
              id="forgot-email"
              type="email"
              required
              className={inputCls}
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              placeholder="aapki@email.com"
              autoComplete="email"
            />
            <button
              type="submit"
              disabled={busy || !forgotEmail.trim()}
              className="btn-install mt-4 w-full rounded-full bg-primary px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              {busy ? t("account.sending") : t("account.sendCode")}
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setInfo(null);
                setLoginMode("password");
              }}
              className="mt-3 w-full text-sm font-semibold text-primary/80 hover:text-primary"
            >{t("account.backToLogin")}
            </button>
          </form>
        ) : (
          <form onSubmit={resetPassword} className="glass mt-4 rounded-[2rem] p-5">
            <p className="text-sm text-ink/60">
              {t("account.codeSentTo", { email: forgotEmail })}
            </p>
            <label htmlFor="forgot-code" className="mt-4 block text-sm font-semibold text-ink/75">{t("account.code6")}
            </label>
            <input
              id="forgot-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              minLength={6}
              maxLength={6}
              className={`${inputCls} text-center text-xl font-bold tracking-[0.5em]`}
              value={forgotCode}
              onChange={(e) => setForgotCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="••••••"
            />
            <label htmlFor="forgot-new-password" className="mt-4 block text-sm font-semibold text-ink/75">{t("account.newPassword")}
            </label>
            <input
              id="forgot-new-password"
              type="password"
              className={inputCls}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={t("account.minPasswordPlaceholder")}
              autoComplete="new-password"
              required
              minLength={6}
            />
            <label htmlFor="forgot-new-password-confirm" className="mt-3 block text-sm font-semibold text-ink/75">{t("account.repeatNewPassword")}
            </label>
            <input
              id="forgot-new-password-confirm"
              type="password"
              className={inputCls}
              value={newPasswordConfirm}
              onChange={(e) => setNewPasswordConfirm(e.target.value)}
              placeholder={t("account.repeatPassword")}
              autoComplete="new-password"
              required
              minLength={8}
            />
            {forgotNeedsUsername ? (
              <>
                <label htmlFor="forgot-username" className="mt-4 block text-sm font-semibold text-ink/75">{t("account.chooseUsername")}</label>
                <input
                  id="forgot-username"
                  className={inputCls}
                  value={forgotUsername}
                  onChange={(e) => setForgotUsername(e.target.value)}
                  placeholder={t("account.usernamePlaceholder")}
                  autoComplete="username"
                  required
                />
                <UsernameHint state={forgotUsernameState} />
                <p className="mt-1 text-xs text-ink/45">{t("account.usernameHint")}</p>
              </>
            ) : null}
            <button
              type="submit"
              disabled={busy || forgotCode.length !== 6 || newPassword.length < 8 || (forgotNeedsUsername && forgotUsernameState !== "available")}
              className="btn-install mt-5 w-full rounded-full bg-primary px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              {busy ? t("account.saving") : t("account.saveNewPassword")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void forgotPassword()}
              className="mt-3 w-full text-sm font-semibold text-primary/80 hover:text-primary disabled:opacity-50"
            >{t("account.resendCode")}
            </button>
            <button
              type="button"
              onClick={() => {
                setForgotStep(1);
                setError(null);
                setInfo(null);
              }}
              className="mt-1 w-full text-sm font-semibold text-primary/80 hover:text-primary"
            >{t("account.changeEmail")}
            </button>
          </form>
        )}
        <div className="mt-4">
          <LanguageList />
        </div>
      </div>
    );
  }

  // ---- Logged in but profile incomplete -> step 3 ----
  const effectiveStep: Step = account ? 3 : step;

  return (
    <div className="animate-fade-up mx-auto max-w-lg">
      <h1 className="text-xl font-extrabold text-ink">
        {account
          ? t("account.completeDetailsTitle")
          : loginMode === "old"
            ? t("account.oldAccountTitle")
            : t("account.createAccountTitle")}
      </h1>
      <p className="mt-1 text-sm text-ink/55">
        {account
          ? t("account.completeDetailsSubtitle")
          : loginMode === "old"
            ? t("account.oldAccountSubtitle")
            : t("account.createAccountSubtitle")}
      </p>
      {!account ? (
        <AuthTabs
          mode={loginMode}
          onChange={(m) => {
            setStep(1);
            setError(null);
            setInfo(null);
            setLoginMode(m);
          }}
        />
      ) : null}

      <div className="mt-5">
        <StepDots step={effectiveStep} />
      </div>

      {info ? (
        <p className="glass animate-pop-in mt-4 rounded-[2rem] border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary">
          {info}
        </p>
      ) : null}
      {error ? (
        <div className="mt-4">
          <ErrorBox message={error} />
        </div>
      ) : null}

      {effectiveStep === 1 && (
        <form onSubmit={requestCode} className="glass mt-4 rounded-[2rem] p-5">
          <h2 className="text-base font-extrabold tracking-tight text-ink">{t("account.step1Title")}
          </h2>
          <label htmlFor="acc-email" className="mt-4 block text-sm font-semibold text-ink/75">
            Email
          </label>
          <input
            id="acc-email"
            type="email"
            required
            className={inputCls}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="aapki@email.com"
            autoComplete="email"
          />
          <p className="mt-2 text-xs text-ink/45">
            {t("account.signupOtpNote")}
          </p>
          <button
            type="submit"
            disabled={busy || !email.trim()}
            className="btn-install mt-4 w-full rounded-full bg-primary px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy ? t("account.sending") : t("account.sendCode")}
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setInfo(null);
              setLoginMode("password");
            }}
            className="mt-3 w-full text-sm font-semibold text-primary/80 hover:text-primary"
          >{t("account.loginWithPasswordLink")}
          </button>
        </form>
      )}

      {effectiveStep === 2 && (
        <form onSubmit={verifyCode} className="glass mt-4 rounded-[2rem] p-5">
          <h2 className="text-base font-extrabold tracking-tight text-ink">{t("account.step2Title")}
          </h2>
          <p className="mt-1 text-sm text-ink/60">
            {t("account.codeSentTo", { email })}
          </p>
          <label htmlFor="acc-code" className="mt-4 block text-sm font-semibold text-ink/75">{t("account.code6")}
          </label>
          <input
            id="acc-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            minLength={6}
            maxLength={6}
            className={`${inputCls} text-center text-xl font-bold tracking-[0.5em]`}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="••••••"
          />
          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="btn-install mt-4 w-full rounded-full bg-primary px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy ? t("account.checking") : t("account.verify")}
          </button>
          <button
            type="button"
            onClick={() => {
              setStep(1);
              setError(null);
              setInfo(null);
            }}
            className="mt-3 w-full text-sm font-semibold text-primary/80 hover:text-primary"
          >{t("account.changeEmail")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void requestCode()}
            className="mt-1 w-full text-sm font-semibold text-primary/80 hover:text-primary disabled:opacity-50"
          >{t("account.resendCode")}
          </button>
        </form>
      )}

      {effectiveStep === 3 && (
        <form onSubmit={completeProfile} className="glass mt-4 rounded-[2rem] p-5">
          <h2 className="text-base font-extrabold tracking-tight text-ink">{t("account.step3Title")}
          </h2>
          <div className="mt-4 space-y-3">
            <div>
              <label htmlFor="acc-name" className="text-sm font-semibold text-ink/75">{t("account.name")}</label>
              <input id="acc-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("account.yourNamePlaceholder")} required />
            </div>
            <div>
              <label htmlFor="acc-place" className="text-sm font-semibold text-ink/75">{t("account.place")}</label>
              <input id="acc-place" className={inputCls} value={place} onChange={(e) => setPlace(e.target.value)} placeholder={t("account.placePlaceholder")} required />
            </div>
            <div>
              <label htmlFor="acc-purpose" className="text-sm font-semibold text-ink/75">{t("account.purpose")}</label>
              <select id="acc-purpose" className={inputCls} value={purpose} onChange={(e) => setPurpose(e.target.value)}>
                {PURPOSES.map((p) => (
                  <option key={p.value} value={p.value}>{purposeLabels[p.value] ?? p.label}</option>
                ))}
              </select>
              <p className="mt-1 text-xs text-ink/45">
                {t("account.purposeHint")}
              </p>
            </div>
            <div>
              <label htmlFor="acc-language" className="text-sm font-semibold text-ink/75">{t("account.language")}</label>
              <select id="acc-language" className={inputCls} value={language} onChange={(e) => setLanguage(e.target.value)}>
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="acc-username" className="text-sm font-semibold text-ink/75">{t("account.chooseUsername")}</label>
              <input
                id="acc-username"
                className={inputCls}
                value={signupUsername}
                onChange={(e) => setSignupUsername(e.target.value)}
                placeholder={t("account.usernamePlaceholder")}
                autoComplete="username"
                required
              />
              <UsernameHint state={usernameState} />
              <p className="mt-1 text-xs text-ink/45">{t("account.usernameHint")}</p>
            </div>
            <div>
              <label htmlFor="acc-password" className="text-sm font-semibold text-ink/75">{t("account.createPassword")}</label>
              <input
                id="acc-password"
                type="password"
                className={inputCls}
                value={signupPassword}
                onChange={(e) => setSignupPassword(e.target.value)}
                placeholder={t("account.minPasswordPlaceholder")}
                autoComplete="new-password"
                required
                minLength={8}
              />
            </div>
            <div>
              <label htmlFor="acc-password-confirm" className="text-sm font-semibold text-ink/75">{t("account.repeatPassword")}</label>
              <input
                id="acc-password-confirm"
                type="password"
                className={inputCls}
                value={signupConfirm}
                onChange={(e) => setSignupConfirm(e.target.value)}
                placeholder={t("account.repeatPassword")}
                autoComplete="new-password"
                required
                minLength={8}
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={busy || (!account?.username && usernameState !== "available") || signupPassword.length < 8}
            className="btn-install mt-5 w-full rounded-full bg-primary px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy ? t("account.saving") : t("account.completeAccount")}
          </button>
        </form>
      )}
      <div className="mt-4">
        <LanguageList />
      </div>
    </div>
  );
}

/**
 * Ban notice + appeal form. Ban hue user ko dikhta hai — login karte waqt
 * ban mile (banPanel) ya session ke saath account page khole (banned
 * branch). Ban ki muddat + wajah, phir appeal: ek waqt mein ek pending
 * appeal; faisla hote hi user ko email aati hai.
 */
function BanAppealBox({
  email,
  banUntil,
  reviewNote,
  autoBanned,
  onBack,
}: {
  email: string;
  banUntil: string | null;
  reviewNote: string | null;
  autoBanned?: boolean;
  onBack?: () => void;
}) {
  const { t } = useLanguage();
  const [status, setStatus] = useState<AppealStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiJson<AppealStatusResponse>(
        await fetch(
          `/api/auth/appeal-status?email=${encodeURIComponent(email)}`,
          { credentials: "same-origin" },
        ),
        t("account.appealStatusLoadFailed"),
      );
      setStatus(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("account.appealStatusLoadFailed"));
    } finally {
      setLoading(false);
    }
  }, [email, t]);

  useEffect(() => {
    // Async IIFE — effect body mein sync setState nahi (react-hooks rule).
    (async () => {
      await load();
    })();
  }, [load]);

  async function submitAppeal(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/appeal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, message: msg.trim() }),
      });
      if (!res.ok)
        throw new Error(
          await apiErrorMessage(res, t("account.appealSendFailed")),
        );
      setInfo(t("account.appealSent"));
      setMsg("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("account.appealSendFailed"));
    } finally {
      setBusy(false);
    }
  }

  const appeal = status?.appeal ?? null;
  const banned = status?.banned ?? null;
  const until = banned?.ban_until ?? banUntil;
  const note = banned?.review_note ?? reviewNote;
  const isAutoBanned = Boolean(banned?.auto_banned ?? autoBanned);
  const banOver = !banned && status !== null;

  return (
    <div className="glass animate-pop-in mx-auto max-w-lg rounded-[2rem] border-red-200 bg-red-50 p-6 text-center">
      <div
        aria-hidden
        className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600"
      >
        <svg
          className="h-7 w-7"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </div>
      <h1 className="mt-3 text-xl font-extrabold text-red-700">
        {isAutoBanned && !banOver ? t("account.autoBannedTitle") : t("account.bannedTitle")}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-red-700/80">
        {banOver
          ? t("account.banOver")
          : isAutoBanned
            ? t("account.autoBannedBody")
            : until
              ? t("account.banUntil", { date: formatDate(until) })
              : t("account.banPermanent")}
      </p>
      {note ? (
        <p className="mt-3 rounded-[1.5rem] bg-white/70 px-4 py-3 text-sm text-red-700/80">
          {t("account.reason", { note })}
        </p>
      ) : null}

      {error ? (
        <div className="mt-4 text-left">
          <ErrorBox message={error} />
        </div>
      ) : null}
      {info ? (
        <p className="glass animate-pop-in mt-4 rounded-[2rem] border-primary/30 bg-primary/10 px-4 py-3 text-left text-sm text-primary">
          {info}
        </p>
      ) : null}

      {loading ? (
        <div className="mt-4">
          <Spinner label={t("account.appealStatusLoading")} />
        </div>
      ) : banOver ? (
        <Link
          href="/account"
          onClick={(e) => {
            e.preventDefault();
            if (onBack) onBack();
            else window.location.reload();
          }}
          className="btn-install mt-6 inline-flex rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-white"
        >{t("account.loginAgain")}
        </Link>
      ) : appeal?.status === "pending" ? (
        <div className="mt-4 rounded-3xl bg-amber-50 px-4 py-3 text-left">
          <p className="text-sm font-bold text-amber-700">{t("account.appealPendingTitle")}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-amber-700/80">
            {t("account.appealSentOn", { date: formatDate(appeal.created_at) })}
          </p>
          <p className="mt-2 whitespace-pre-wrap text-sm text-amber-700/70">
            “{appeal.message}”
          </p>
        </div>
      ) : appeal?.status === "approved" ? (
        <div className="mt-4 rounded-3xl bg-primary/10 px-4 py-3 text-left">
          <p className="text-sm font-bold text-primary">{t("account.appealApprovedTitle")}
          </p>
          <p className="mt-1 text-sm text-primary/80">{t("account.appealApprovedBody")}
          </p>
        </div>
      ) : (
        <form onSubmit={submitAppeal} className="mt-4 text-left">
          {appeal?.status === "rejected" ? (
            <p className="mb-3 rounded-[1.5rem] bg-white/70 px-4 py-3 text-sm text-red-700/80">
              {appeal.decided_note
                ? t("account.appealRejectedAgainNote", {
                    note: appeal.decided_note,
                  })
                : t("account.appealRejectedAgain")}
            </p>
          ) : null}
          <label
            htmlFor="appeal-message"
            className="text-sm font-semibold text-red-700/85"
          >{t("account.appealLabel")}
          </label>
          <textarea
            id="appeal-message"
            className={`${inputCls} mt-2 min-h-24`}
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            placeholder={t("account.appealPlaceholder")}
            required
            minLength={10}
            maxLength={1000}
          />
          <button
            type="submit"
            disabled={busy || msg.trim().length < 10}
            className="btn-install mt-3 w-full rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy ? t("account.sending") : t("account.sendAppeal")}
          </button>
        </form>
      )}

      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="mt-4 w-full text-sm font-semibold text-red-600/80 hover:text-red-600"
        >{t("account.backToLogin")}
        </button>
      ) : (
        <Link
          href="/"
          className="mt-6 inline-flex neo-chip rounded-full px-6 py-2.5 text-sm font-bold text-ink/85 hover:text-ink"
        >{t("account.goToStore")}
        </Link>
      )}
    </div>
  );
}

/**
 * Seedhi appeal — login screen se, session ke baghair. Band account
 * wala apna username ya email + wajah likh kar appeal bhejta hai;
 * server check karta hai ke account waqai band hai, phir appeal admin
 * Appeals tab mein username + ban ki wajah ke saath nazar aati hai.
 */
function DirectAppealBox({
  initialLogin,
  onBack,
}: {
  initialLogin: string;
  onBack: () => void;
}) {
  const { t } = useLanguage();
  const [login, setLogin] = useState(initialLogin);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/appeal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ login: login.trim(), message: msg.trim() }),
      });
      if (!res.ok)
        throw new Error(await apiErrorMessage(res, t("account.appealSendFailed")));
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("account.appealSendFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="glass animate-pop-in mx-auto max-w-lg rounded-[2rem] border-red-200 bg-red-50 p-6">
      <h1 className="text-center text-xl font-extrabold text-red-700">
        {t("account.appealTitle")}
      </h1>
      <p className="mt-2 text-center text-sm leading-relaxed text-red-700/80">
        {t("account.appealSubtitle")}
      </p>
      {error ? (
        <div className="mt-4">
          <ErrorBox message={error} />
        </div>
      ) : null}
      {sent ? (
        <p className="glass animate-pop-in mt-4 rounded-[2rem] border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary">
          {t("account.appealSent")}
        </p>
      ) : (
        <form onSubmit={submit} className="mt-4 text-left">
          <label htmlFor="appeal-login" className="text-sm font-semibold text-red-700/85">
            {t("account.appealLoginLabel")}
          </label>
          <input
            id="appeal-login"
            className={`${inputCls} mt-2`}
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            placeholder={t("account.appealLoginPlaceholder")}
            autoComplete="username"
            required
          />
          <label
            htmlFor="appeal-direct-message"
            className="mt-3 block text-sm font-semibold text-red-700/85"
          >
            {t("account.appealLabel")}
          </label>
          <textarea
            id="appeal-direct-message"
            className={`${inputCls} mt-2 min-h-24`}
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            placeholder={t("account.appealPlaceholder")}
            required
            minLength={10}
            maxLength={1000}
          />
          <button
            type="submit"
            disabled={busy || !login.trim() || msg.trim().length < 10}
            className="btn-install mt-3 w-full rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy ? t("account.sending") : t("account.sendAppeal")}
          </button>
        </form>
      )}
      <button
        type="button"
        onClick={onBack}
        className="mt-4 w-full text-sm font-semibold text-red-600/80 hover:text-red-600"
      >
        {t("account.backToLogin")}
      </button>
    </div>
  );
}
