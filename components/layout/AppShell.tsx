"use client";

import { usePathname } from "next/navigation";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { BottomCartBar } from "@/components/cart/BottomCartBar";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { ClosedOverlay } from "@/components/layout/ClosedOverlay";
import { useRestaurantStatus } from "@/lib/useRestaurantStatus";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin");
  const isAdminLogin = pathname === "/admin/login";
  const status = useRestaurantStatus();
  const isClosed = status !== null && !status.open;

  // Sur les pages d'administration, masquer entièrement le premier header public, le footer public et le panier.
  // translate="no" : l'administration (en français) ne doit jamais être traduite automatiquement par le navigateur.
  if (isAdmin) {
    if (isAdminLogin) {
      return (
        <main translate="no" className="notranslate flex-1 flex flex-col min-h-screen">
          {children}
        </main>
      );
    }
    return (
      <div translate="no" className="notranslate contents">
        {children}
      </div>
    );
  }

  // Sur toutes les pages publiques (accueil, menu, etc.), afficher la structure normale.
  // Restaurant fermé (Paramètres → Entreprise) : site visible en arrière-plan mais inutilisable.
  return (
    <>
      <div inert={isClosed} aria-hidden={isClosed || undefined} className="contents">
        <Header />
        {children}
        <Footer />
        <BottomCartBar />
        <CartDrawer />
      </div>
      <ClosedOverlay />
    </>
  );
}
