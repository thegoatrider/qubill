"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download, ExternalLink, Laptop, Smartphone } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface PwaInstallPromptProps {
  appName: string;
  billingAppUrl: string;
  sourcePage?: string;
  currentVersion?: string;
}

function detectPlatform(): string {
  if (typeof navigator === "undefined") return "web";
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("android")) return "android";
  if (ua.includes("iphone") || ua.includes("ipad") || ua.includes("ipod")) {
    return "ios";
  }
  if (ua.includes("mac os") || ua.includes("macintosh")) return "macos";
  if (ua.includes("windows")) return "windows";
  if (ua.includes("linux")) return "linux";
  return "web";
}

function trackDownloadEvent(payload: {
  eventType: "pwa_install" | "app_launch" | "installer_download";
  sourcePage: string;
  appVersion: string;
}) {
  try {
    void fetch("/api/downloads/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        eventType: payload.eventType,
        platform: detectPlatform(),
        appVersion: payload.appVersion,
        sourcePage: payload.sourcePage,
      }),
    });
  } catch {
    // Non-blocking telemetry
  }
}

export function PwaInstallPrompt({
  appName,
  billingAppUrl,
  sourcePage = "/download",
  currentVersion = "1.0.0",
}: PwaInstallPromptProps) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    function onBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    }

    function onAppInstalled() {
      setInstalled(true);
      setDeferredPrompt(null);
      trackDownloadEvent({
        eventType: "pwa_install",
        sourcePage,
        appVersion: currentVersion,
      });
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, [sourcePage, currentVersion]);

  async function handleInstallPortal() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setInstalled(true);
      trackDownloadEvent({
        eventType: "pwa_install",
        sourcePage,
        appVersion: currentVersion,
      });
    }
    setDeferredPrompt(null);
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
              Installable Web App (PWA)
            </span>
            <h2 className="mt-2 text-lg font-bold text-slate-900">
              Launch {appName} Restaurant Billing
            </h2>
            <p className="mt-1 text-sm text-slate-700">
              Sign in with the exact same email and password you use on this
              portal. No APK downloads or manual desktop patches required.
            </p>
          </div>

          <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
            <a
              href={billingAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackDownloadEvent({
                  eventType: "app_launch",
                  sourcePage,
                  appVersion: currentVersion,
                })
              }
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
            >
              <span>Open Billing App</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>

            {deferredPrompt ? (
              <button
                type="button"
                onClick={handleInstallPortal}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Install Portal Shortcut</span>
              </button>
            ) : null}
          </div>
        </div>

        {installed ? (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>Installed to your home screen / applications.</span>
          </p>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <Smartphone className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="mt-3 text-sm font-bold text-slate-900">
            Android Tablets & Phones (Chrome)
          </h3>
          <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-slate-600">
            <li>Open the Billing App URL in Google Chrome.</li>
            <li>Tap the menu icon (⋮) in the top-right corner.</li>
            <li>Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
            <li>Launch full-screen directly from your counter home screen.</li>
          </ol>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <Smartphone className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="mt-3 text-sm font-bold text-slate-900">
            iPad & iPhone (Safari)
          </h3>
          <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-slate-600">
            <li>Open the Billing App URL in Safari.</li>
            <li>Tap the <strong>Share</strong> button in the browser bar.</li>
            <li>Scroll and tap <strong>Add to Home Screen</strong>.</li>
            <li>Tap <strong>Add</strong> for dedicated full-screen POS mode.</li>
          </ol>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <Laptop className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="mt-3 text-sm font-bold text-slate-900">
            Windows & macOS Counter PC (Chrome / Edge)
          </h3>
          <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-slate-600">
            <li>Open the Billing App URL in Chrome or Microsoft Edge.</li>
            <li>Click the <strong>Install</strong> icon in the right side of the address bar.</li>
            <li>Pin the installed app to your taskbar or dock for one-click startup.</li>
            <li>Pair your USB/Bluetooth thermal printer normally via browser print.</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
