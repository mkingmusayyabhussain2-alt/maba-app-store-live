/**
 * AdSlot — MABA App Store ka sirf AIK chhota banner ad slot.
 *
 * Musayyab ka order (2026-12-23): ads bohat kam hon — is liye poori
 * store mein sirf ye aik jagah hai (homepage, Popular Apps ke
 * neeche). Koi popup, koi interstitial, koi doosra banner nahi.
 *
 * Abhi ads BAND hain: ADS_ENABLED false hai, is liye ye component
 * kuch bhi render nahi karta — user ko koi khaali dabba ya
 * placeholder nazar nahi aata.
 *
 * Jab ad network ka account ban jaye (maslan AdSense / koi aur):
 *   1. Neeche ADS_ENABLED ko true karo.
 *   2. Network ka diya hua ad tag / script is file mein
 *      "AD NETWORK CODE YAHAN" wali jagah par lagao.
 *   3. Agar network ko <head> mein script chahiye to woh
 *      src/app/layout.tsx mein lagana hoga.
 * Koi fake ad ID ya network code khud se mat banao — sirf asal
 * account se mila hua code hi lagega.
 */
const ADS_ENABLED = false;

export default function AdSlot() {
  if (!ADS_ENABLED) return null;

  return (
    <div
      aria-label="Advertisement"
      className="mt-5 flex min-h-[60px] items-center justify-center overflow-hidden rounded-[1.3rem]"
    >
      {/* AD NETWORK CODE YAHAN — asal ad tag is div ke andar aayega */}
    </div>
  );
}
