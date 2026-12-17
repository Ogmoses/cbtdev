"use client";

import { useEffect, useState } from "react";
import { School, X } from "lucide-react";
import { useSchoolProfile } from "@/lib/useSchoolProfile";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "pwa-install-dismissed-at";
const DISMISS_DAYS = 14;

/**
 * A one-tap "install this as an app" card for desktop browsers that support it (Chrome, Edge).
 * Hidden on small screens, once installed, and for 14 days after someone says "Not now".
 */
export default function InstallBanner() {
  const school = useSchoolProfile();
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    let dismissedAt = 0;
    try {
      dismissedAt = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
    } catch {
      // storage unavailable: just show it
    }
    const recentlyDismissed = Date.now() - dismissedAt < DISMISS_DAYS * 86_400_000;
    if (standalone || recentlyDismissed) return;

    const onPrompt = (e: Event) => {
      e.preventDefault(); // keep the browser's own mini prompt away; we show ours
      if (window.matchMedia("(min-width: 1024px)").matches) setPrompt(e as InstallPromptEvent);
    };
    const onInstalled = () => setPrompt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!prompt) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
    setPrompt(null);
  };
  const install = async () => {
    await prompt.prompt();
    await prompt.userChoice;
    setPrompt(null);
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 hidden w-[340px] rounded-2xl border border-black/5 bg-white p-4 shadow-card-hover dark:border-white/10 dark:bg-[#1A1C20] lg:block" role="dialog" aria-label="Install app">
      <button onClick={dismiss} aria-label="Not now" className="absolute right-3 top-3 rounded-md p-1 text-ink/40 hover:bg-black/5 dark:text-white/40 dark:hover:bg-white/10">
        <X size={15} />
      </button>
      <div className="flex items-start gap-3 pr-5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-crimson-600 text-on-crimson">
          {school.logoUrl && !logoFailed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={school.logoUrl} alt="" onError={() => setLogoFailed(true)} className="h-full w-full object-cover" />
          ) : (
            <School size={22} />
          )}
        </span>
        <div className="min-w-0">
          <p className="font-display text-[14.5px] font-semibold leading-snug text-ink dark:text-white">Install {school.name} on this computer</p>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink/60 dark:text-white/60">Open it like an app, straight from your desktop or taskbar.</p>
        </div>
      </div>
      <div className="mt-3.5 flex gap-2">
        <button onClick={install} className="flex-1 rounded-lg bg-crimson-600 px-4 py-2.5 text-[13px] font-semibold text-on-crimson hover:bg-crimson-700">Install</button>
        <button onClick={dismiss} className="rounded-lg px-4 py-2.5 text-[13px] font-medium text-ink/60 hover:bg-black/5 dark:text-white/60 dark:hover:bg-white/10">Not now</button>
      </div>
    </div>
  );
}
