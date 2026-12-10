import type { Metadata } from "next";
import { getFdroidApps } from "@/lib/fdroid";
import { getBlockedPackages } from "@/lib/availability";
import FdroidDetailClient from "./FdroidDetailClient";

/**
 * F-Droid app detail page — server wrapper (SEO metadata) + client UI.
 * Har app page ko asli title/description aur Open Graph tags milte hain,
 * taake share aur search mein sahi dikhe.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ package: string }>;
}): Promise<Metadata> {
  const { package: pkg } = await params;
  try {
    // Blocked package ka page search/share mein "App nahi mili" dikhe —
    // best-effort, page kabhi is par nahi toot-ta.
    const blocked = await getBlockedPackages();
    if (blocked.has(pkg)) {
      return { title: "App nahi mili — MABA App Store" };
    }
    const { apps } = await getFdroidApps();
    const app = apps.find((a) => a.package === pkg);
    if (!app) {
      return { title: "App nahi mili — MABA App Store" };
    }
    const title = `${app.name} — MABA App Store`;
    const description =
      app.summary?.trim() ||
      `${app.name} free download karo MABA App Store se.`;
    return {
      title,
      description,
      openGraph: {
        title,
        description,
        images: app.icon ? [{ url: app.icon, alt: app.name }] : undefined,
      },
    };
  } catch {
    return { title: "MABA App Store — Apni Apps Download Karo" };
  }
}

export default async function FdroidDetailPage({
  params,
}: {
  params: Promise<{ package: string }>;
}) {
  const { package: pkg } = await params;
  return <FdroidDetailClient pkg={pkg} />;
}
