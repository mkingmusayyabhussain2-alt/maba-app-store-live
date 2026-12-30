/* MABA App Store — Service Worker (offline support)
 *
 * Maqsad: internet na ho tab bhi store khule aur aakhri dafa dekhi
 * hui apps ki list nazar aaye. Pehli dafa khulne ke liye internet
 * zaroori hai (cache tab banta hai).
 *
 * Strategy:
 *  - Documents (pages): stale-while-revalidate — cache se foran kholo,
 *    peeche se taaza copy cache mein daal do (agli dafa naya mile ga,
 *    purana HTML hamesha ke liye nahi phansta).
 *  - Catalog API (GET /api/fdroid, /api/apps): stale-while-revalidate —
 *    cache wali list FORAN dikhao, taaza copy peeche se la kar cache
 *    update kar do (agli dafa nayi mile gi). Cache na ho to network ka
 *    intezaar karo, khaali jawab kabhi mat do.
 *  - /_next/static + tasaveer/icons: cache-first (hashed files kabhi
 *    nahi badaltin), images par cap hai taake storage na bhare.
 *  - KABHI cache nahi: POST, auth, admin, stats, track-download,
 *    blob-upload, fdroid-download, app-update.json, .apk files.
 *    Account/admin/release pages bhi cache nahi hotin (private hain).
 */

const VERSION = "v23";
const STATIC_CACHE = "maba-static-" + VERSION;
const PAGES_CACHE = "maba-pages-" + VERSION;
const API_CACHE = "maba-api-" + VERSION;
const IMG_CACHE = "maba-img-" + VERSION;
const ALL_CACHES = [STATIC_CACHE, PAGES_CACHE, API_CACHE, IMG_CACHE];

const IMG_CAP = 160;
const API_TIMEOUT_MS = 2500; // (ab istemal nahi — catalog SWR hai)
const PRECACHE = ["/", "/search", "/offline.html", "/maba-icon.svg"];
const PRIVATE_PREFIXES = ["/account", "/admin", "/release"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const pages = await caches.open(PAGES_CACHE);
      const statik = await caches.open(STATIC_CACHE);
      // Har file alag se — aik fail ho to baaki phir bhi cache hon.
      await Promise.allSettled(
        PRECACHE.map(async (url) => {
          const res = await fetch(url, { credentials: "same-origin" });
          if (!res.ok) return;
          if (url.endsWith(".png")) await statik.put(url, res);
          else await pages.put(url, res);
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith("maba-") && !ALL_CACHES.includes(k))
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

/** Cache ko cap se zyada na barhne do — sab se purani entries hatao. */
async function trimCache(cacheName, cap) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= cap) return;
  await Promise.all(keys.slice(0, keys.length - cap).map((k) => cache.delete(k)));
}

function isPrivatePath(pathname) {
  return PRIVATE_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(p + "/"),
  );
}

/** Sirf ye do GET catalog endpoints cache hote hain, baaki API nahi. */
function isCacheableApi(pathname) {
  return pathname === "/api/fdroid" || pathname === "/api/apps";
}

const API_FRESH_MS = 12 * 60 * 60 * 1000; // catalog cache 12 ghante taaza (CPU bachat)

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  // Cache 6 ghante se purana na ho to network bilkul mat chhedo —
  // pehle har homepage fetch cache honay par bhi server tak jati thi
  // (Vercel CPU/invocations). Date header na mile to purana SWR rasta.
  if (cached) {
    const date = cached.headers.get("date");
    const age = date ? Date.now() - Date.parse(date) : NaN;
    if (Number.isFinite(age) && age >= 0 && age < API_FRESH_MS) {
      return cached;
    }
  }
  const network = fetch(request)
    .then(async (res) => {
      if (res && res.ok) await cache.put(request, res.clone());
      return res;
    })
    .catch(() => null);
  if (cached) {
    // Background mein taaza copy aati rahe gi.
    network.catch(() => {});
    return cached;
  }
  const res = await network;
  if (!res) throw new Error("offline, cache bhi nahi");
  return res;
}

async function networkFirstWithTimeout(request, cacheName, timeoutMs) {
  const cache = await caches.open(cacheName);
  const network = fetch(request);
  try {
    const res = await Promise.race([
      network,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("timeout")), timeoutMs),
      ),
    ]);
    if (res && res.ok) await cache.put(request, res.clone());
    return res;
  } catch (e) {
    const cached = await cache.match(request);
    if (cached) return cached;
    // Cache nahi hai to khaali jawab mat do — asal network jawab ka
    // intezaar karo (cold catalog 2.5s se zyada le sakta hai, warna
    // Sab grid khaali "koi app nahi mili" dikhata tha).
    const res = await network;
    if (res && res.ok) await cache.put(request, res.clone());
    return res;
  }
}

async function cacheFirst(request, cacheName, cap) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  // Opaque (cross-origin icons) bhi cache karo — status 0 hota hai.
  if (res && (res.ok || res.type === "opaque")) {
    await cache.put(request, res.clone());
    if (cap) trimCache(cacheName, cap).catch(() => {});
  }
  return res;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Cross-origin: sirf tasaveer/icons cache karo (app icons waghera).
  if (url.origin !== self.location.origin) {
    if (request.destination === "image") {
      event.respondWith(cacheFirst(request, IMG_CACHE, IMG_CAP));
    }
    return;
  }

  const { pathname } = url;

  // Ye kabhi cache nahi — hamesha seedha network.
  if (
    pathname === "/app-update.json" ||
    pathname.endsWith(".apk") ||
    pathname === "/sw.js"
  ) {
    return;
  }

  // API: sirf catalog list cache, baaki sab (auth/admin/stats/track/
  // download) seedha network.
  if (pathname.startsWith("/api/")) {
    if (isCacheableApi(pathname)) {
      event.respondWith(
        staleWhileRevalidate(request, API_CACHE).catch(
          () =>
            new Response(
              JSON.stringify({ apps: [], total: 0, offline: true }),
              {
                status: 200,
                headers: { "Content-Type": "application/json" },
              },
            ),
        ),
      );
    }
    return;
  }

  // Private pages cache nahi.
  if (isPrivatePath(pathname)) return;

  // Hashed static assets — cache-first.
  if (pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, STATIC_CACHE, 0));
    return;
  }

  // Apni tasaveer/icons — cache-first cap ke saath.
  if (
    request.destination === "image" ||
    /\.(png|jpe?g|webp|svg|ico|gif)$/i.test(pathname)
  ) {
    event.respondWith(cacheFirst(request, IMG_CACHE, IMG_CAP));
    return;
  }

  // Pages (navigation) + Next RSC payloads — SWR, offline fallback
  // ke saath: pehle wahi page, phir homepage, phir offline page.
  const isNavigation = request.mode === "navigate";
  const isRsc =
    url.searchParams.has("_rsc") ||
    request.headers.get("RSC") === "1" ||
    request.headers.get("Next-Router-State-Tree") !== null;
  if (isNavigation || isRsc) {
    event.respondWith(
      (async () => {
        const res = await networkFirstWithTimeout(request, PAGES_CACHE, 3000).catch(() => null);
        if (res) return res;
        if (isNavigation) {
          const pages = await caches.open(PAGES_CACHE);
          const home = await pages.match("/");
          if (home) return home;
          const offline = await pages.match("/offline.html");
          if (offline) return offline;
        }
        return fetch(request);
      })(),
    );
  }
});
