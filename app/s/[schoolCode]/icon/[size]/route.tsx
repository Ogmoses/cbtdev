import { NextResponse } from "next/server";
import { getBrandingByCodeServer } from "@/lib/schoolServer";
import { pwaIconResponse } from "@/lib/pwaIcon";

/** /s/<code>/icon/192 | 512 | maskable : the school's installable app icon (its logo, or initials, on its colour). */
export async function GET(_req: Request, { params }: { params: Promise<{ schoolCode: string; size: string }> }) {
  const { schoolCode, size } = await params;
  const px = size === "180" ? 180 : size === "192" ? 192 : size === "512" || size === "maskable" ? 512 : 0;
  const school = px ? await getBrandingByCodeServer(schoolCode) : null;
  if (!school || school.status !== "active") return new NextResponse("Not found", { status: 404 });
  return pwaIconResponse({ name: school.name, logoUrl: school.logoUrl, color: school.themeColor, size: px, maskable: size === "maskable" });
}
