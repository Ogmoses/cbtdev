import type { Metadata } from "next";
import type { ReactNode } from "react";

// Anything opened from the owner console installs as the "CBTDEV Owner Console" app, which starts at /owner.
export const metadata: Metadata = {
  title: "Owner Console",
  manifest: "/pwa/owner/manifest.webmanifest",
  icons: { apple: "/pwa/icon/180" },
};

export default function OwnerLayout({ children }: { children: ReactNode }) {
  return children;
}
