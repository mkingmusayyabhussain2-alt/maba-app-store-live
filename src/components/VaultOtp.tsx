"use client";

import { useRef } from "react";

export type VaultOtpStatus = "idle" | "error" | "success";

/**
 * VaultOtp — bank-vault style OTP (Musayyab ki bheji reel jaisa):
 * har digit par dial ghoomta hai aur ring ka 1/6 hissa jal jata hai.
 * Ghalat code = laal + jhatka (jam), sahi code = bolts peeche,
 * darwaza do hisson mein khulta hai aur success text ubharta hai.
 * Asli input neeche waisa hi hai — paste, backspace, numeric
 * keyboard sab chalta hai. Sirf CSS animation, koi heavy library nahi.
 */
export default function VaultOtp({
  id,
  label,
  value,
  onChange,
  status = "idle",
  successText,
  disabled = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  status?: VaultOtpStatus;
  successText?: string;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const digits = value.split("");
  // Dial har digit par ghoomta hai — digit ki value jitna zyada, utna zyada turn.
  const rotation = digits.reduce((sum, d) => sum + (Number(d) + 3) * 24, 0);
  const ringColor =
    status === "error" ? "#ef4444" : status === "success" ? "#22c55e" : "#38bdf8";

  return (
    <div className="mt-4">
      <label htmlFor={id} className="block text-sm font-semibold text-ink/75">
        {label}
      </label>

      <button
        type="button"
        aria-label={label}
        onClick={() => inputRef.current?.focus()}
        className={`vault-wrap ${status === "error" ? "vault-jam" : ""}`}
      >
        {/* Ring — 6 hisse, har digit par aik jalta hai */}
        <svg viewBox="0 0 200 200" className="vault-ring" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, i) => {
            const lit = status === "success" || i < value.length;
            return (
              <circle
                key={i}
                cx="100"
                cy="100"
                r="88"
                fill="none"
                stroke={lit ? ringColor : "rgba(100,140,190,0.18)"}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={`${(2 * Math.PI * 88) / 6 - 14} ${2 * Math.PI * 88}`}
                transform={`rotate(${-90 + i * 60} 100 100)`}
                style={{
                  transition: "stroke 0.35s ease, filter 0.35s ease",
                  filter: lit ? `drop-shadow(0 0 6px ${ringColor})` : "none",
                }}
              />
            );
          })}
        </svg>

        {/* Bolts — sahi code par peeche hat jate hain */}
        {Array.from({ length: 6 }).map((_, i) => (
          <span
            key={i}
            aria-hidden="true"
            className="vault-bolt"
            style={{
              transform: `rotate(${i * 60 + 30}deg) translateY(${status === "success" ? -86 : -72}px)`,
              background: status === "error" ? "#ef4444" : undefined,
            }}
          />
        ))}

        {/* Darwaza — do hisse, sahi code par split ho kar khulte hain */}
        <span aria-hidden="true" className={`vault-door vault-door-left ${status === "success" ? "vault-open-left" : ""}`} />
        <span aria-hidden="true" className={`vault-door vault-door-right ${status === "success" ? "vault-open-right" : ""}`} />

        {/* Dial — har digit par ghoomta hai */}
        <span
          aria-hidden="true"
          className="vault-dial"
          style={{
            transform: `rotate(${status === "error" ? rotation - 14 : rotation}deg)`,
            borderColor: status === "error" ? "#ef4444" : undefined,
          }}
        >
          <span className="vault-dial-mark" />
          <span className="vault-dial-hub" />
        </span>

        {/* Sahi code par success text ubharta hai */}
        {status === "success" && successText ? (
          <span className="vault-granted">{successText}</span>
        ) : null}
      </button>

      {/* Digit boxes — sirf dikhawa, asli input neeche hai */}
      <div className="mt-3 flex justify-center gap-2" aria-hidden="true" dir="ltr">
        {Array.from({ length: 6 }).map((_, i) => (
          <span
            key={i}
            className="flex h-11 w-10 items-center justify-center rounded-xl border text-lg font-extrabold transition-all duration-300"
            style={{
              borderColor:
                status === "error"
                  ? "#ef4444"
                  : status === "success"
                    ? "#22c55e"
                    : i < value.length
                      ? "#38bdf8"
                      : "rgba(100,140,190,0.25)",
              color: status === "error" ? "#ef4444" : "#0f2a43",
              background: i < value.length ? "rgba(56,189,248,0.10)" : "#fff",
              transform: i === value.length - 1 ? "scale(1.08)" : "scale(1)",
            }}
          >
            {digits[i] ?? "•"}
          </span>
        ))}
      </div>

      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        minLength={6}
        maxLength={6}
        disabled={disabled}
        dir="ltr"
        className="field mt-3 text-center text-xl font-bold tracking-[0.5em]"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        placeholder="••••••"
      />
    </div>
  );
}
