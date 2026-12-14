import type { NextConfig } from "next";

// Les images uploadées depuis l'administration sont servies par Supabase Storage :
// leur domaine doit être autorisé pour le composant next/image.
const supabaseHost = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL
      ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
      : null;
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  devIndicators: false,
  allowedDevOrigins: ["192.168.1.115", "localhost", "127.0.0.1"],
  // /favicon.ico (demandé directement par certains navigateurs et services) : icône du restaurant
  // générée depuis Paramètres → SEO → Favicon, au lieu de l'icône par défaut de l'hébergeur.
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/app-icon/48-current.png" }];
  },
  // V5.14 : service worker des notifications de commandes, toujours relu (jamais une ancienne version)
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: supabaseHost ?? "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
};

export default nextConfig;
