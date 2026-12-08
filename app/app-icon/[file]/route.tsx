import { ImageResponse } from "next/og";
import { fetchSiteSettings } from "@/lib/siteSettings.server";
import { DEFAULT_SITE_SETTINGS, appIconSource, appIconVersion, siteTitle } from "@/lib/siteSettings";
import { APP_ICON_VARIANTS, AppIconVariant } from "@/lib/seo";

const FILE_PATTERN = /^(48|180|192|512|maskable)-([a-z0-9]{1,16})\.png$/;
const MAX_SOURCE_BYTES = 5 * 1024 * 1024;
const SUPPORTED_TYPES: Record<string, string> = {
  "image/png": "image/png",
  "image/jpeg": "image/jpeg",
  "image/jpg": "image/jpeg",
  "image/svg+xml": "image/svg+xml",
};

/** Télécharge l'image source et la convertit en data URL (null si indisponible ou format non pris en charge). */
async function loadSource(src: string, requestUrl: string): Promise<string | null> {
  try {
    const url = new URL(src, requestUrl);
    if (url.protocol !== "https:" && url.origin !== new URL(requestUrl).origin) return null;
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const type = SUPPORTED_TYPES[(response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase()];
    if (!type) return null;
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_SOURCE_BYTES) return null;
    return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
  } catch {
    return null;
  }
}

/**
 * Icônes de l'application installée (manifeste + apple-touch-icon), générées en PNG à partir du
 * favicon configuré dans Paramètres → SEO (ou du logo). Sans image : initiale du restaurant sur sa
 * couleur primaire. L'adresse contient une version : une nouvelle image = une nouvelle adresse.
 */
export async function GET(request: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const match = FILE_PATTERN.exec(file);
  if (!match) return new Response("Not found", { status: 404 });

  const { size, maskable } = APP_ICON_VARIANTS[match[1] as AppIconVariant];
  const settings = (await fetchSiteSettings()) ?? DEFAULT_SITE_SETTINGS;
  const source = appIconSource(settings);
  const image = source ? await loadSource(source, request.url) : null;

  // Zone de sécurité des icônes « maskable » (Android découpe un cercle / une forme) : 80 % au centre
  const padding = Math.round(size * (maskable ? 0.14 : 0.06));
  const inner = size - padding * 2;
  const initial = (siteTitle(settings).trim().charAt(0) || "R").toUpperCase();

  const element = image ? (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#ffffff" }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={image} width={inner} height={inner} style={{ objectFit: "contain" }} />
    </div>
  ) : (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: settings.primaryColor,
        color: "#ffffff",
        fontSize: Math.round(inner * 0.6),
        fontWeight: 700,
      }}
    >
      {initial}
    </div>
  );

  // Version à jour → cache long (l'adresse change à chaque modification) ; sinon cache court.
  // Image configurée mais momentanément illisible → cache court pour réessayer rapidement.
  const isCurrent = match[2] === appIconVersion(settings);
  const cacheControl =
    isCurrent && (image || !source) ? "public, max-age=31536000, immutable" : "public, max-age=300";

  return new ImageResponse(element, { width: size, height: size, headers: { "Cache-Control": cacheControl } });
}
