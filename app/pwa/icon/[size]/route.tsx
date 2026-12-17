import { NextResponse } from "next/server";
import { pwaIconResponse } from "@/lib/pwaIcon";

/** The platform's own installable icon, used where no school is known (e.g. the generic /login page). */
export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  const px = size === "180" ? 180 : size === "192" ? 192 : size === "512" || size === "maskable" ? 512 : 0;
  if (!px) return new NextResponse("Not found", { status: 404 });
  return pwaIconResponse({ name: "CBTDEV", logoUrl: null, color: "#FFC400", size: px, maskable: size === "maskable" });
}
