import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import { CartProvider } from "@/lib/context/CartContext";
import { RestaurantProvider } from "@/lib/context/RestaurantContext";
import { SiteSettingsProvider } from "@/lib/context/SiteSettingsContext";
import { AppShell } from "@/components/layout/AppShell";
import { fetchSiteSettings } from "@/lib/siteSettings.server";
import { DEFAULT_SITE_SETTINGS } from "@/lib/siteSettings";
import { getDictionary } from "@/lib/i18n";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Titre, description et image de partage issus de Paramètres → Général
export async function generateMetadata(): Promise<Metadata> {
  const settings = (await fetchSiteSettings()) ?? DEFAULT_SITE_SETTINGS;
  const title = getDictionary(settings.language).meta.title(settings.name);
  const description = settings.description || undefined;
  const images = settings.coverUrl?.startsWith("https://") ? [settings.coverUrl] : undefined;
  return {
    title,
    description,
    openGraph: { title, description, images, siteName: settings.name },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const settings = await fetchSiteSettings();

  return (
    <html lang={settings?.language ?? DEFAULT_SITE_SETTINGS.language} className="scroll-smooth" suppressHydrationWarning>
      <body className={`${inter.variable} min-h-screen flex flex-col`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <SiteSettingsProvider initialSettings={settings}>
            <RestaurantProvider>
              <CartProvider>
                <AppShell>{children}</AppShell>
              </CartProvider>
            </RestaurantProvider>
          </SiteSettingsProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
