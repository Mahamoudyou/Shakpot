import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import { CartProvider } from "@/lib/context/CartContext";
import { RestaurantProvider } from "@/lib/context/RestaurantContext";
import { AppShell } from "@/components/layout/AppShell";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "NAAN STOP — Fast-Food & Commande en ligne à Djibouti",
  description: "Découvrez NAAN STOP, votre fast-food à Djibouti. Commandez en ligne vos plats préférés et faites-vous livrer rapidement.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className="scroll-smooth" suppressHydrationWarning>
      <body className={`${inter.variable} min-h-screen flex flex-col`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <RestaurantProvider>
            <CartProvider>
              <AppShell>{children}</AppShell>
            </CartProvider>
          </RestaurantProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
