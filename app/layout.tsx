import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import { CartProvider } from "@/lib/context/CartContext";
import { RestaurantProvider } from "@/lib/context/RestaurantContext";
import { SiteSettingsProvider } from "@/lib/context/SiteSettingsContext";
import { DeliveryProvider } from "@/lib/context/DeliveryContext";
import { AppShell } from "@/components/layout/AppShell";
import { fetchSiteSettings } from "@/lib/siteSettings.server";
import { fetchDeliveryData } from "@/lib/delivery.server";
import {
  DEFAULT_SITE_SETTINGS,
  appIconVersion,
  faviconSource,
  siteDescription,
  siteTitle,
} from "@/lib/siteSettings";
import { appIconPath } from "@/lib/seo";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

/**
 * Métadonnées issues de Paramètres → SEO (valeurs par défaut : nom, description, logo et image de
 * couverture de Paramètres → Général). Générées côté serveur : présentes dans le HTML lu par les
 * moteurs de recherche et les réseaux sociaux. Le manifeste de l'application installée est dans
 * app/manifest.ts, les icônes générées dans app/app-icon/[file]/route.tsx.
 */
export async function generateMetadata(): Promise<Metadata> {
  const settings = (await fetchSiteSettings()) ?? DEFAULT_SITE_SETTINGS;
  const title = siteTitle(settings);
  const description = siteDescription(settings) || undefined;
  const shareImage = [settings.ogImageUrl, settings.coverUrl].find((url) => url?.startsWith("https://"));
  const images = shareImage ? [shareImage] : undefined;
  const handle = settings.twitterHandle ? `@${settings.twitterHandle}` : undefined;
  const favicon = faviconSource(settings);
  const iconVersion = appIconVersion(settings);
  return {
    title,
    description,
    keywords: settings.seoKeywords.length > 0 ? settings.seoKeywords : undefined,
    applicationName: title,
    openGraph: {
      type: "website",
      title,
      description,
      images,
      siteName: settings.name,
      locale: settings.language === "en" ? "en_US" : "fr_FR",
    },
    twitter: { card: settings.twitterCard, title, description, images, site: handle, creator: handle },
    icons: {
      icon: favicon ? [{ url: favicon }] : [{ url: appIconPath("192", iconVersion), type: "image/png" }],
      apple: [{ url: appIconPath("180", iconVersion), sizes: "180x180", type: "image/png" }],
    },
    appleWebApp: { capable: true, title },
    verification: settings.googleSiteVerification ? { google: settings.googleSiteVerification } : undefined,
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [settings, delivery] = await Promise.all([fetchSiteSettings(), fetchDeliveryData()]);

  return (
    <html lang={settings?.language ?? DEFAULT_SITE_SETTINGS.language} className="scroll-smooth" suppressHydrationWarning>
      <body className={`${inter.variable} min-h-screen flex flex-col`}>
        <ThemeProvider
          attribute="class"
          defaultTheme={settings?.displayMode ?? DEFAULT_SITE_SETTINGS.displayMode}
          enableSystem={false}
          disableTransitionOnChange
        >
          <SiteSettingsProvider initialSettings={settings}>
            <DeliveryProvider initialData={delivery}>
              <RestaurantProvider>
                <CartProvider>
                  <AppShell>{children}</AppShell>
                </CartProvider>
              </RestaurantProvider>
            </DeliveryProvider>
          </SiteSettingsProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
