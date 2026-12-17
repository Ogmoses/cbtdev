"use client";

import { useEffect } from "react";

/** Registers the tiny service worker that lets browsers install the app (it caches nothing; see public/sw.js). */
export default function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Installing is a convenience: if registration fails the site simply works as a normal website.
    });
  }, []);
  return null;
}
