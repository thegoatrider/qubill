import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { PricingSection } from "@/components/PricingSection";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { getActivePlans } from "@/lib/plans";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing",
};

export default async function PricingPage() {
  const { plans } = await getActivePlans();

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar />
      <main className="flex-1">
        <PricingSection plans={plans} />

        <section className="mx-auto max-w-4xl px-4 py-14 text-center sm:px-6">
          <h2 className="text-xl font-bold text-slate-900">
            Running more than 25 outlets or custom enterprise billing?
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Talk to our team on WhatsApp for custom outlet limits, GST billing,
            and assisted multi-branch onboarding.
          </p>
          <div className="mt-5 flex justify-center">
            <WhatsAppButton label="Contact on WhatsApp" />
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
