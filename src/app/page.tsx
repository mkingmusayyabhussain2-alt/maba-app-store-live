import FdroidSection from "@/components/FdroidSection";

/**
 * Homepage — sirf F-Droid apps.
 * Store ki apni (Supabase) apps ka top hissa yahan se hata diya gaya hai;
 * woh routes (account, release, /apps/[id]) abhi bhi maujood hain.
 */
export default function Home() {
  return (
    <div className="animate-fade-in">
      <FdroidSection />
    </div>
  );
}
