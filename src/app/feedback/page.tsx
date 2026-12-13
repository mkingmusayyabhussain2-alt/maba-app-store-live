import FeedbackForm from "@/components/FeedbackForm";

export const metadata = {
  title: "Review / Masla Batao — MABA App Store",
  description:
    "MABA App Store ka review do, koi masla batao, ya jo chahiye wo likho — message seedha owner ke paas jayega.",
};

/** /feedback — review / masla / darkhwast / suggestion ka apna page. */
export default function FeedbackPage() {
  return (
    <div className="animate-fade-up mx-auto max-w-lg">
      <FeedbackForm />
    </div>
  );
}
