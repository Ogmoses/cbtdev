import { NextResponse } from "next/server";

/** The platform's own manifest, used where no school is known. Schools install through /s/<code>/manifest.webmanifest instead. */
export async function GET() {
  return NextResponse.json(
    {
      id: "/login",
      name: "CBTDEV",
      short_name: "CBTDEV",
      description: "Computer-based testing and school management",
      start_url: "/login?source=pwa",
      scope: "/",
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
