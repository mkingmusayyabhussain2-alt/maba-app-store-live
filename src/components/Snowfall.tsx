"use client";

import { useEffect, useRef } from "react";

/**
 * Winter look — halki si girti hui barf poori store par.
 * Canvas overlay, pointer-events-none: taps/scroll bilkul nahi rukte.
 * ~90 flakes, mukhtalif size, halka sway. prefers-reduced-motion par
 * bilkul band. Tab chhupa ho to animation ruk jati hai.
 */
export function Snowfall() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = 0;
    let h = 0;
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    type Flake = {
      x: number;
      y: number;
      r: number;
      speed: number;
      sway: number;
      phase: number;
      alpha: number;
      blue: boolean;
    };
    const COUNT = 90;
    const flakes: Flake[] = Array.from({ length: COUNT }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 1 + Math.random() * 3.8,
      speed: 0.3 + Math.random() * 0.75,
      sway: 0.5 + Math.random() * 1.3,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.4 + Math.random() * 0.55,
      blue: Math.random() < 0.45,
    }));

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(now - last, 50) / 16.7;
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += f.speed * dt;
        f.phase += 0.008 * dt;
        const x = f.x + Math.sin(f.phase) * 20 * f.sway;
        if (f.y > h + 6) {
          f.y = -6;
          f.x = Math.random() * w;
        }
        ctx.beginPath();
        ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = f.blue
          ? `rgba(150,190,245,${f.alpha})`
          : `rgba(255,255,255,${f.alpha})`;
        ctx.fill();
        if (f.r > 3.6) {
          ctx.beginPath();
          ctx.arc(x, f.y, f.r * 0.45, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255,255,255,${Math.min(1, f.alpha + 0.25)})`;
          ctx.fill();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const onVis = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
      } else {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-40"
    />
  );
}

/** Chhota sa snowflake SVG — badges/decorations ke liye (emoji nahi). */
export function SnowflakeIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      className={className}
    >
      <path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17" />
      <path d="M12 2l-2.5 2.5M12 2l2.5 2.5M12 22l-2.5-2.5M12 22l2.5-2.5" />
      <path d="M3.3 7l3.6.4M3.3 7l.4 3.6M20.7 17l-3.6-.4M20.7 17l-.4-3.6" />
      <path d="M20.7 7l-3.6.4M20.7 7l-.4 3.6M3.3 17l3.6-.4M3.3 17l.4-3.6" />
    </svg>
  );
}

/**
 * Neeche jami hui barf ki teh (snow drift) — viewport ke bilkul
 * neeche, bottom nav ke peeche. pointer-events-none: nav ke taps
 * bilkul nahi rukte. Sirf mobile par (desktop par nav nahi hota,
 * wahan halki si teh phir bhi achi lagti hai — is liye sab par).
 */
export function SnowDrift() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1440 90"
      preserveAspectRatio="none"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-14 w-full md:h-10"
    >
      <path
        d="M0,90 L0,58 C120,34 240,66 380,50 C520,34 620,62 760,48 C900,34 1010,64 1150,50 C1280,38 1370,58 1440,46 L1440,90 Z"
        fill="rgba(255,255,255,0.92)"
      />
      <path
        d="M0,90 L0,72 C160,52 300,78 470,64 C640,50 780,76 950,62 C1120,48 1280,74 1440,60 L1440,90 Z"
        fill="rgba(217,236,255,0.85)"
      />
    </svg>
  );
}

/** Latakti icicles ki qataar — header/hero ke neeche kinare ke liye. */
export function Icicles({ className = "" }: { className?: string }) {
  const drops = [
    26, 14, 34, 18, 42, 16, 30, 12, 38, 20, 28, 15, 44, 17, 32, 13, 36,
    21, 27, 15, 40, 18, 31, 14, 35, 19, 25, 13, 39, 16, 29, 20, 33, 15,
    41, 17, 26, 12, 37, 19,
  ];
  const step = 1440 / drops.length;
  let d = "M0,0 ";
  drops.forEach((len, i) => {
    const x = i * step;
    d += `L${(x + step / 2).toFixed(1)},${len} L${(x + step).toFixed(1)},0 `;
  });
  d += "Z";
  return (
    <svg
      aria-hidden
      viewBox="0 0 1440 48"
      preserveAspectRatio="none"
      className={`pointer-events-none ${className}`}
    >
      <defs>
        <linearGradient id="icicle-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(240,249,255,0.98)" />
          <stop offset="100%" stopColor="rgba(150,205,250,0.35)" />
        </linearGradient>
      </defs>
      <path d={d} fill="url(#icicle-grad)" />
    </svg>
  );
}
