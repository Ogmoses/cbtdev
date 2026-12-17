import { NextResponse } from "next/server";

/**
 * Makes ONLY the platform owner's console installable as its own app ("CBTDEV Owner"), opening straight into /owner.
 * It lives under /pwa (not /owner) on purpose: browsers fetch manifests without cookies, and /owner is behind sign-in.
 */
export async function GET() {
  return NextResponse.json(
    {
      id: "/owner",
      name: "CBTDEV Owner Console",
      short_name: "Owner",
      description: "Platform owner console",
      start_url: "/owner?source=pwa",
      scope: "/", // sign-in lives at /login, which must stay inside the app window
      display: "standalone",
      background_color: "#ffffff",
      theme_color: "#FFC400",
      icons: [
        { src: "/pwa/icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/pwa/icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/pwa/icon/maskable", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600, s-maxage=3600" } },
  );
}
