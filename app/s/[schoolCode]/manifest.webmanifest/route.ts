import { NextResponse } from "next/server";
import { getBrandingByCodeServer } from "@/lib/schoolServer";

/** /s/<code>/manifest.webmanifest : makes each school installable as its own app, with its own name, colour and icon. */
export async function GET(_req: Request, { params }: { params: Promise<{ schoolCode: string }> }) {
  const { schoolCode } = await params;
  const school = await getBrandingByCodeServer(schoolCode);
  if (!school || school.status !== "active") return new NextResponse("Not found", { status: 404 });

  const base = `/s/${school.code}`;
  const acronym = school.name.trim().split(/\s+/).map((w) => w[0]).join("").toUpperCase().slice(0, 12);
  const manifest = {
    id: base, // one installed app per school, even if someone installs several
    name: `${school.name} CBT`,
    short_name: school.name.length <= 14 ? school.name : acronym || school.name.slice(0, 12),
    description: `${school.name}: computer-based tests and results`,
    start_url: `${base}?source=pwa`,
    scope: "/", // after sign-in the app moves to /student, /teacher or /admin, which must stay inside the app window
    display: "standalone",
    background_color: "#ffffff",
    theme_color: school.themeColor,
    icons: [
      { src: `${base}/icon/192`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${base}/icon/512`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${base}/icon/maskable`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return NextResponse.json(manifest, { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=300, s-maxage=300" } });
}
