import { MessageCircle } from "lucide-react";
import { buildWhatsAppUrl } from "@/lib/config";

interface WhatsAppButtonProps {
  label?: string;
  message?: string;
  variant?: "inline" | "floating";
  className?: string;
}

export function WhatsAppButton({
  label = "Chat on WhatsApp",
  message,
  variant = "inline",
  className = "",
}: WhatsAppButtonProps) {
  const href = buildWhatsAppUrl(message);

  if (variant === "floating") {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={label}
        className={`fixed right-4 bottom-4 z-50 inline-flex items-center gap-2 rounded-full bg-green-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-green-600/25 transition hover:bg-green-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600 sm:right-6 sm:bottom-6 ${className}`}
      >
        <MessageCircle className="h-5 w-5" aria-hidden="true" />
        <span className="hidden sm:inline">{label}</span>
      </a>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-green-200 bg-green-50 px-5 py-3 text-sm font-semibold text-green-800 transition hover:border-green-300 hover:bg-green-100 ${className}`}
    >
      <MessageCircle className="h-4 w-4 text-green-700" aria-hidden="true" />
      <span>{label}</span>
    </a>
  );
}
