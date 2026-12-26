"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ErrorBox, Spinner } from "@/components/ui";
import { AppIcon } from "@/components/AppTile";
import { uploadToBlob } from "@/lib/blob-upload";
import { useLanguage } from "@/lib/i18n";
import {
  apiErrorMessage,
  apiJson,
  CATEGORIES,
  formatDate,
  formatDownloads,
  formatSize,
  type MyAppItem,
} from "@/components/types";

const inputCls = "field";

function statusBadge(status: string): string {
  if (status === "approved") return "bg-primary/15 text-primary";
  if (status === "rejected") return "bg-red-50 text-red-600";
  if (status === "disabled") return "bg-red-50 text-red-600";
  return "bg-amber-50 text-amber-600";
}

/** Screenshot ki preview — object URL aik dafa banti hai, unmount par revoke. */
function ShotPreview({ file, index }: { file: File; index: number }) {
  const { t } = useLanguage();
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={t("myapps.screenshotN", { n: index + 1 })}
        className="h-16 w-full rounded-2xl object-cover"
      />
      <span className="mt-1 line-clamp-1 text-[11px] font-semibold text-primary">
        {file.name}
      </span>
    </>
  );
}

/** 3 screenshots chunne wala picker (optional ya required — parent batata hai). */
function ShotPicker({
  shots,
  onChange,
  required,
}: {
  shots: (File | null)[];
  onChange: (next: (File | null)[]) => void;
  required: boolean;
}) {
  const { t } = useLanguage();
  const [err, setErr] = useState<string | null>(null);
  return (
    <div>
      <p className="text-sm font-semibold text-ink/75">
        {t(required ? "myapps.screenshotsRequired" : "myapps.screenshotsOptional")}
      </p>
      {err ? (
        <p className="mt-1 text-xs text-red-600">{err}</p>
      ) : null}
      <div className="mt-2 grid grid-cols-3 gap-3">
        {shots.map((shot, i) => (
          <div key={i}>
            <label
              htmlFor={`myapp-shot-${i + 1}`}
              className="flex h-28 cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-primary/40 bg-primary/5 px-2 text-center"
            >
              {shot ? (
                <ShotPreview file={shot} index={i} />
              ) : (
                <>
                  <span className="text-xl font-black text-primary">+</span>
                  <span className="mt-1 text-[11px] font-semibold text-ink/60">
                    {t("myapps.screenshotN", { n: i + 1 })}
                  </span>
                </>
              )}
            </label>
            <input
              id={`myapp-shot-${i + 1}`}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                if (f && f.type && !f.type.startsWith("image/")) {
                  setErr(t("myapps.screenshotTypeError"));
                  e.target.value = "";
                  return;
                }
                setErr(null);
                const next = [...shots];
                next[i] = f;
                onChange(next);
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

type MineResponse = { apps: MyAppItem[] };

/**
 * "Meri Apps" — developer dashboard, Account page ke andar.
 * Developer ko apni saari apps nazar aati hain (review mein / live /
 * reject / band), details edit kar sakta hai, aur live app ki nai update bhej
 * sakta hai — sab apne account se.
 */
export default function MyAppsSection({ email }: { email: string }) {
  const { t } = useLanguage();
  const statusLabel = (status: string): string =>
    status === "pending"
      ? t("myapps.statusPending")
      : status === "approved"
        ? t("myapps.statusLive")
        : status === "rejected"
          ? t("myapps.statusRejected")
          : status === "disabled"
            ? t("myapps.statusDisabled")
            : status;
  const [apps, setApps] = useState<MyAppItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement | null>(null);

  // Error aye to nazar ke samne lao — warna phone par lagta hai
  // "submit nahi ho rahi" aur wajah upar chhupi rehti hai.
  useEffect(() => {
    if (error) {
      errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [error]);
  const [info, setInfo] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);

  // Edit form state
  const [eName, setEName] = useState("");
  const [eDeveloper, setEDeveloper] = useState("");
  const [eVersion, setEVersion] = useState("");
  const [eCategory, setECategory] = useState("Apps");
  const [eDescription, setEDescription] = useState("");
  const [eIcon, setEIcon] = useState<File | null>(null);
  const [eShots, setEShots] = useState<(File | null)[]>([null, null, null]);

  // Update form state
  const [uVersion, setUVersion] = useState("");
  const [uApk, setUApk] = useState<File | null>(null);
  const [uIcon, setUIcon] = useState<File | null>(null);
  const [uShots, setUShots] = useState<(File | null)[]>([null, null, null]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiJson<MineResponse>(
        await fetch("/api/apps/mine", { credentials: "same-origin" }),
        t("myapps.loadFailed"),
      );
      setApps(Array.isArray(data.apps) ? data.apps : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("myapps.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  function openEdit(app: MyAppItem) {
    setUpdatingId(null);
    setEditingId(app.id);
    setEName(app.name);
    setEDeveloper(app.developer ?? "");
    setEVersion(app.version ?? "");
    setECategory(app.category ?? "Apps");
    setEDescription(app.description ?? "");
    setEIcon(null);
    setEShots([null, null, null]);
    setError(null);
    setInfo(null);
  }

  function openUpdate(app: MyAppItem) {
    setEditingId(null);
    setUpdatingId(app.id);
    setUVersion("");
    setUApk(null);
    setUIcon(null);
    setUShots([null, null, null]);
    setError(null);
    setInfo(null);
  }

  async function uploadShots(
    shots: (File | null)[],
  ): Promise<string[] | null> {
    const picked = shots.filter((s): s is File => s !== null);
    if (picked.length === 0) return null;
    if (picked.length !== 3) {
      throw new Error(t("myapps.screenshotsPickThree"));
    }
    const urls: string[] = [];
    for (let i = 0; i < 3; i++) {
      setProgress(t("myapps.screenshotUploading", { current: i + 1 }));
      const blob = await uploadToBlob("screenshots", email, picked[i]);
      urls.push(blob.url);
    }
    return urls;
  }

  async function submitEdit(e: FormEvent, app: MyAppItem) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    setProgress(null);
    try {
      let iconUrl: string | undefined;
      if (eIcon) {
        setProgress(t("myapps.iconUploading"));
        iconUrl = (await uploadToBlob("icons", email, eIcon)).url;
      }
      const shotUrls = await uploadShots(eShots);
      setProgress(t("myapps.detailsSaving"));
      const body: Record<string, unknown> = {
        name: eName.trim(),
        developer: eDeveloper.trim(),
        version: eVersion.trim(),
        category: eCategory,
        description: eDescription.trim(),
      };
      if (iconUrl) body.icon_url = iconUrl;
      if (shotUrls) body.screenshots = shotUrls;
      const res = await fetch(`/api/apps/mine/${encodeURIComponent(app.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body),
      });
      if (!res.ok)
        throw new Error(
          await apiErrorMessage(res, t("myapps.detailsSaveFailed")),
        );
      setInfo(
        app.status === "rejected"
          ? t("myapps.detailsSavedResubmitted")
          : t("myapps.detailsSaved"),
      );
      setEditingId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("myapps.detailsSaveFailed"));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function submitUpdate(e: FormEvent, app: MyAppItem) {
    e.preventDefault();
    if (!uApk) {
      setError(t("myapps.apkRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    setInfo(null);
    setProgress(null);
    try {
      setProgress(t("myapps.apkUploading", { pct: 0 }));
      const apkBlob = await uploadToBlob("apks", email, uApk, (pct) =>
        setProgress(t("myapps.apkUploading", { pct })),
      );
      let iconUrl: string | undefined;
      if (uIcon) {
        setProgress(t("myapps.iconUploading"));
        iconUrl = (await uploadToBlob("icons", email, uIcon)).url;
      }
      const shotUrls = await uploadShots(uShots);
      setProgress(t("myapps.updateSubmitting"));
      const body: Record<string, unknown> = {
        version: uVersion.trim(),
        apk_pathname: apkBlob.pathname,
        apk_size: uApk.size,
      };
      if (iconUrl) body.icon_url = iconUrl;
      if (shotUrls) body.screenshots = shotUrls;
      const res = await fetch(
        `/api/apps/mine/${encodeURIComponent(app.id)}/update`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify(body),
        },
      );
      if (!res.ok)
        throw new Error(
          await apiErrorMessage(res, t("myapps.updateSubmitFailed")),
        );
      setInfo(
        t("myapps.updateSubmitted"),
      );
      setUpdatingId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("myapps.updateSubmitFailed"));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  return (
    <div className="glass rounded-[2rem] p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold tracking-tight text-ink">{t("myapps.title")}</h3>
          <p className="mt-1 text-sm leading-relaxed text-ink/60">
            {t("myapps.intro")}
          </p>
        </div>
        <Link
          href="/release"
          className="btn-install shrink-0 rounded-full bg-primary px-4 py-2 text-sm font-bold text-white"
        >{t("myapps.submitNewApp")}
        </Link>
      </div>

      {info ? (
        <p className="glass animate-pop-in mt-4 rounded-[2rem] border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary">
          {info}
        </p>
      ) : null}
      {error ? (
        <div className="mt-4" ref={errorRef}>
          <ErrorBox message={error} />
        </div>
      ) : null}

      {loading ? (
        <div className="mt-4">
          <Spinner label={t("myapps.loading")} />
        </div>
      ) : apps.length === 0 ? (
        <div className="mt-4 rounded-[1.75rem] border border-dashed border-lavender-soft bg-lavender/50 px-4 py-8 text-center">
          <p className="font-bold text-ink">{t("myapps.emptyTitle")}</p>
          <p className="mt-1 text-sm text-ink/55">
            {t("myapps.emptyHint")}
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {apps.map((app) => (
            <li
              key={app.id}
              className="neo-inset rounded-[1.75rem] p-4"
            >
              <div className="flex items-start gap-3">
                <AppIcon app={app} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-extrabold text-ink">
                        {app.name}
                      </p>
                      <p className="mt-0.5 text-xs text-ink/55">
                        v{app.version || "—"} • {app.category || t("myapps.app")} •{" "}
                        {formatDate(app.created_at)}
                        {app.status === "approved"
                          ? ` • ${t("myapps.downloadsCount", { count: formatDownloads(app.downloads) })}`
                          : ""}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${statusBadge(app.status)}`}
                    >
                      {statusLabel(app.status)}
                    </span>
                  </div>
                  {app.replaces_id ? (
                    <p className="mt-1.5 rounded-2xl bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary">
                      {t("myapps.updateOf", {
                        name: app.replaces_name ?? t("myapps.app").toLowerCase(),
                        version: app.replaces_version ?? "—",
                      })}
                    </p>
                  ) : null}
                  {app.status === "rejected" && app.rejection_note ? (
                    <p className="mt-1.5 rounded-2xl bg-red-50 px-3 py-1.5 text-xs text-red-700">
                      {t("myapps.reason", { note: app.rejection_note })}
                    </p>
                  ) : null}
                  {app.status === "disabled" && app.disabled_note ? (
                    <p className="mt-1.5 rounded-2xl bg-red-50 px-3 py-1.5 text-xs text-red-700">
                      {t("myapps.reason", { note: app.disabled_note })}
                    </p>
                  ) : null}
                  {app.screenshots.length > 0 ? (
                    <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                      {app.screenshots.map((src, i) => (
                        <a
                          key={src}
                          href={src}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={t("myapps.screenshotViewLarge", { n: i + 1 })}
                          className="shrink-0 overflow-hidden rounded-2xl ring-1 ring-line"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={src}
                            alt={t("myapps.screenshotAlt", { name: app.name, n: i + 1 })}
                            loading="lazy"
                            className="h-20 w-auto max-w-[40vw] object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {app.status === "approved" && !app.replaces_id ? (
                  <>
                    <Link
                      href={`/apps/${app.id}`}
                      className="neo-chip rounded-full px-4 py-2 text-sm font-bold text-ink/85 hover:text-ink"
                    >{t("myapps.viewInStore")}
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        updatingId === app.id
                          ? setUpdatingId(null)
                          : openUpdate(app)
                      }
                      className="btn-install rounded-full bg-primary px-4 py-2 text-sm font-bold text-white"
                    >
                      {updatingId === app.id ? t("common.cancel") : t("myapps.newUpdate")}
                    </button>
                  </>
                ) : null}
                {app.status === "pending" || app.status === "rejected" ? (
                  <button
                    type="button"
                    onClick={() =>
                      editingId === app.id ? setEditingId(null) : openEdit(app)
                    }
                    className="btn-install rounded-full bg-primary px-4 py-2 text-sm font-bold text-white"
                  >
                    {editingId === app.id ? t("common.cancel") : t("myapps.editDetails")}
                  </button>
                ) : null}
                {app.status === "rejected" ? (
                  <p className="w-full text-xs text-ink/50">
                    {t("myapps.rejectedHint")}
                  </p>
                ) : null}
              </div>

              {editingId === app.id ? (
                <form
                  onSubmit={(e) => void submitEdit(e, app)}
                  className="neo-inset mt-4 space-y-3 rounded-[1.75rem] p-4"
                >
                  <p className="text-sm font-extrabold text-ink">{t("myapps.editDetailsHeading")}
                  </p>
                  <div>
                    <label htmlFor={`edit-name-${app.id}`} className="text-sm font-semibold text-ink/75">{t("myapps.appName")}</label>
                    <input id={`edit-name-${app.id}`} className={inputCls} value={eName} onChange={(e) => setEName(e.target.value)} required />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor={`edit-dev-${app.id}`} className="text-sm font-semibold text-ink/75">{t("myapps.developer")}</label>
                      <input id={`edit-dev-${app.id}`} className={inputCls} value={eDeveloper} onChange={(e) => setEDeveloper(e.target.value)} />
                    </div>
                    <div>
                      <label htmlFor={`edit-ver-${app.id}`} className="text-sm font-semibold text-ink/75">{t("myapps.version")}</label>
                      <input id={`edit-ver-${app.id}`} className={inputCls} value={eVersion} onChange={(e) => setEVersion(e.target.value)} />
                    </div>
                  </div>
                  <div>
                    <label htmlFor={`edit-cat-${app.id}`} className="text-sm font-semibold text-ink/75">{t("myapps.category")}</label>
                    <select id={`edit-cat-${app.id}`} className={inputCls} value={eCategory} onChange={(e) => setECategory(e.target.value)}>
                      {CATEGORIES.filter((c) => c !== "Sab").map((c) => (
                        <option key={c} value={c}>{t(`cat.${c.toLowerCase()}`)}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor={`edit-desc-${app.id}`} className="text-sm font-semibold text-ink/75">{t("myapps.description")}</label>
                    <textarea id={`edit-desc-${app.id}`} className={`${inputCls} min-h-20 resize-y`} value={eDescription} onChange={(e) => setEDescription(e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor={`edit-icon-${app.id}`} className="text-sm font-semibold text-ink/75">{t("myapps.changeIconOptional")}</label>
                    <input
                      id={`edit-icon-${app.id}`}
                      type="file"
                      accept="image/*"
                      className="mt-1 block w-full cursor-pointer rounded-[1.25rem] border border-dashed border-lavender-soft bg-lavender/50 px-3 py-2.5 text-sm text-ink/80 file:mr-3 file:rounded-full file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-sm file:font-bold file:text-white"
                      onChange={(e) => setEIcon(e.target.files?.[0] ?? null)}
                    />
                    {eIcon ? <p className="mt-1 text-xs text-primary/80">{eIcon.name}</p> : null}
                  </div>
                  <ShotPicker shots={eShots} onChange={setEShots} required={false} />
                  <button
                    type="submit"
                    disabled={busy}
                    className="btn-install w-full rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                  >
                    {busy ? (progress ?? t("myapps.saving")) : t("myapps.save")}
                  </button>
                </form>
              ) : null}

              {updatingId === app.id ? (
                <form
                  onSubmit={(e) => void submitUpdate(e, app)}
                  className="neo-inset mt-4 space-y-3 rounded-[1.75rem] p-4"
                >
                  <p className="text-sm font-extrabold text-ink">
                    {t("myapps.newUpdateHeading", {
                      name: app.name,
                      version: app.version || "—",
                    })}
                  </p>
                  <p className="text-xs leading-relaxed text-ink/55">
                    {t("myapps.updateHint")}
                  </p>
                  <div>
                    <label htmlFor={`upd-ver-${app.id}`} className="text-sm font-semibold text-ink/75">{t("myapps.newVersion")}</label>
                    <input
                      id={`upd-ver-${app.id}`}
                      className={inputCls}
                      value={uVersion}
                      onChange={(e) => setUVersion(e.target.value)}
                      placeholder={t("myapps.versionPlaceholder", {
                        version: app.version ?? "1.0.0",
                      })}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor={`upd-apk-${app.id}`} className="text-sm font-semibold text-ink/75">{t("myapps.newApkFile")}</label>
                    <input
                      id={`upd-apk-${app.id}`}
                      type="file"
                      accept=".apk,application/vnd.android.package-archive"
                      required
                      className="mt-1 block w-full cursor-pointer rounded-2xl border border-dashed border-primary/40 bg-primary/5 px-3 py-2.5 text-sm text-ink/80 file:mr-3 file:rounded-full file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-sm file:font-bold file:text-white"
                      onChange={(e) => setUApk(e.target.files?.[0] ?? null)}
                    />
                    {uApk ? (
                      <p className="mt-1 text-xs text-primary/80">
                        {t("myapps.fileWithSize", {
                          name: uApk.name,
                          size: formatSize(uApk.size),
                        })}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <label htmlFor={`upd-icon-${app.id}`} className="text-sm font-semibold text-ink/75">{t("myapps.changeIconOptional")}</label>
                    <input
                      id={`upd-icon-${app.id}`}
                      type="file"
                      accept="image/*"
                      className="mt-1 block w-full cursor-pointer rounded-[1.25rem] border border-dashed border-lavender-soft bg-lavender/50 px-3 py-2.5 text-sm text-ink/80 file:mr-3 file:rounded-full file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-sm file:font-bold file:text-white"
                      onChange={(e) => setUIcon(e.target.files?.[0] ?? null)}
                    />
                    {uIcon ? <p className="mt-1 text-xs text-primary/80">{uIcon.name}</p> : null}
                  </div>
                  <ShotPicker shots={uShots} onChange={setUShots} required={false} />
                  <p className="text-xs text-ink/45">{t("myapps.keepScreenshotsHint")}
                  </p>
                  <button
                    type="submit"
                    disabled={busy}
                    className="btn-install w-full rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                  >
                    {busy ? (progress ?? t("myapps.submitting")) : t("myapps.submitUpdate")}
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
