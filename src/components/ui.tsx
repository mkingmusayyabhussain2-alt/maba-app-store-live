"use client";

import { useLanguage } from "@/lib/i18n";

export function Spinner({ label }: { label?: string }) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-14 text-ink/70">
      <span
        aria-hidden
        className="h-8 w-8 rounded-full border-2 border-primary/30 border-t-primary animate-spin"
      />
      <p className="text-sm">{label ?? t("common.loading")}</p>
    </div>
  );
}

export function ErrorBox({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { t } = useLanguage();
  return (
    <div className="glass animate-pop-in rounded-[2rem] border-red-200 bg-red-50 p-5 text-sm text-red-700">
      <p className="font-semibold">{t("common.errorTitle")}</p>
      <p className="mt-1 opacity-90">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-full bg-red-100 px-4 py-1.5 font-semibold text-red-700 transition hover:bg-red-100"
        >
          {t("common.retry")}
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="glass animate-fade-up rounded-[2rem] px-6 py-12 text-center">
      <div className="neo-inset mx-auto flex h-16 w-16 items-center justify-center rounded-full text-primary">
        <svg
          aria-hidden
          className="h-8 w-8"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" />
          <path d="M3 8l9 5 9-5" />
          <path d="M12 13v8" />
        </svg>
      </div>
      <h3 className="mt-5 text-lg font-bold text-ink">{title}</h3>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink/60">
        {body}
      </p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
