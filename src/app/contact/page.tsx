import type { Metadata } from "next";
import { Mail, MessageCircle } from "lucide-react";
import { ContactForm } from "@/components/ContactForm";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { getAppConfig } from "@/lib/config";

export const metadata: Metadata = {
  title: "Contact",
};

export default function ContactPage() {
  const { appName, supportEmail } = getAppConfig();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-14 sm:px-6 sm:py-20">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <p className="text-sm font-semibold tracking-wide text-emerald-700 uppercase">
              Contact Us
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              Talk to the {appName} onboarding team
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">
              Questions about the 60-day trial, multi-outlet migration, thermal
              printers, or GST invoicing? Reach out directly on WhatsApp or
              submit a ticket.
            </p>

            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm">
                <Mail className="h-5 w-5 text-emerald-600" />
                <div>
                  <p className="text-xs text-slate-500">Email support</p>
                  <a
                    href={`mailto:${supportEmail}`}
                    className="font-semibold text-slate-900 underline"
                  >
                    {supportEmail}
                  </a>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <MessageCircle className="h-4 w-4 text-green-600" />
                  <span>Fastest response</span>
                </div>
                <div className="mt-3">
                  <WhatsAppButton
                    label="Contact on WhatsApp"
                    className="w-full"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <ContactForm />
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
