/**
 * AdSlot — MABA App Store ka sirf AIK chhota banner ad (320x50).
 *
 * Musayyab ka order (2026-12-23): ads bohat kam hon — poori store
 * mein sirf ye aik jagah hai (homepage, Popular Apps ke neeche).
 * Koi popup, koi interstitial, koi doosra banner nahi.
 *
 * Network: Adsterra publisher "mabaappstore", website Approved,
 * ad unit 320x50_1. Adsterra ka code document.write istemal karta
 * hai, is liye wo aik chhote iframe ke andar chalaya jata hai —
 * warna React page par banner khaali reh jata hai.
 */
const AD_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;overflow:hidden;background:transparent}</style></head><body><script>atOptions={'key':'7dc93223457a3565ce0a79a12580e605','format':'iframe','height':50,'width':320,'params':{}};</script><script data-cfasync="false" src="https://bellnewyork.org/22/7dc93223457a3565ce0a79a12580e605"></script></body></html>`;

export default function AdSlot() {
  return (
    <div
      aria-label="Advertisement"
      className="mt-5 flex min-h-[50px] items-center justify-center overflow-hidden"
    >
      <iframe
        title="Advertisement"
        srcDoc={AD_HTML}
        width={320}
        height={50}
        scrolling="no"
        style={{ border: 0, overflow: "hidden" }}
      />
    </div>
  );
}
