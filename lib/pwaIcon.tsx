import { ImageResponse } from "next/og";

/**
 * The app icon for an installed school: the school's own logo on a card, over the school's theme colour.
 * With no usable logo it falls back to the school's initials, so every school always gets its own icon.
 * `maskable` leaves extra margin so phones and desktops that crop icons into shapes never cut the logo.
 */
async function usableLogo(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(png|jpe?g|webp|gif)/.test(type)) return null; // SVG logos can't be drawn here: use initials
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > 1_500_000) return null;
    return `data:${type.split(";")[0]};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

export async function pwaIconResponse(opts: { name: string; logoUrl: string | null; color: string; size: number; maskable?: boolean }) {
  const { name, color, size, maskable } = opts;
  const logo = await usableLogo(opts.logoUrl);
  const card = Math.round(size * (maskable ? 0.56 : 0.74));
  const initials = (name.trim().split(/\s+/).map((w) => w[0]).join("").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3)) || "CBT";
  const safeColor = /^#[0-9a-f]{6}$/i.test(color) ? color : "#AB1509";

  return new ImageResponse(
    (
      <div style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center", background: safeColor }}>
        <div style={{ width: card, height: card, display: "flex", alignItems: "center", justifyContent: "center", background: "#ffffff", borderRadius: Math.round(card * 0.22), overflow: "hidden" }}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} width={Math.round(card * 0.84)} height={Math.round(card * 0.84)} style={{ objectFit: "contain" }} alt="" />
          ) : (
            <div style={{ fontSize: Math.round(card * (initials.length > 2 ? 0.34 : 0.42)), fontWeight: 700, color: safeColor, letterSpacing: -1 }}>{initials}</div>
          )}
        </div>
      </div>
    ),
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400" } },
  );
}
