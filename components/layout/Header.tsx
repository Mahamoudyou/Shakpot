"use client";

import { useState } from "react";
import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { Settings, Menu, X } from "lucide-react";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { useI18n } from "@/lib/i18n/useI18n";
import { useHomeContent } from "@/lib/useHomeContent";

export function Header() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { settings } = useSiteSettings();
  const { t } = useI18n();
  const { text } = useHomeContent();

  // Libellés modifiables dans Paramètres → Apparence → Personnaliser (vide = lien masqué)
  const navLinks = [
    { name: text("nav_home"), href: "/" },
    { name: text("nav_menu"), href: "#menu" },
    { name: text("nav_delivery"), href: "#livraison" },
  ].filter((link) => link.name);

  const isClassic = settings.headerStyle === "classic";

  // Logo et nom du restaurant (Paramètres → Général)
  const brand = (
    <Link href="/" className={`flex items-center gap-2.5 min-w-0 ${isClassic ? "justify-center" : ""}`}>
      {settings.logoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={settings.logoUrl}
          alt={t.header.logoAlt(settings.name)}
          className="h-10 w-10 object-contain shrink-0"
        />
      )}
      <span
        className={`font-bold text-primary-600 dark:text-primary-400 truncate ${
          isClassic ? "text-xl sm:text-3xl tracking-tight uppercase" : "text-xl sm:text-2xl tracking-tighter"
        }`}
      >
        {settings.name}
      </span>
    </Link>
  );

  const mobileToggle = (
    <button
      type="button"
      className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center p-2 text-muted hover:text-foreground touch-manipulation select-none cursor-pointer"
      onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
      aria-label={t.header.openMenu}
      aria-expanded={isMobileMenuOpen}
    >
      {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
    </button>
  );

  const actions = (
    <>
      <LanguageSwitcher />
      <ThemeToggle />
      {/* Bouton Paramètres / Admin */}
      <Link
        href="/admin/login"
        className="p-2 rounded-full hover:bg-surface-hover transition-colors text-muted hover:text-foreground"
        aria-label={t.header.admin}
      >
        <Settings className="w-5 h-5" />
      </Link>
    </>
  );

  const mobileNav = isMobileMenuOpen && (
    <div className="md:hidden border-t border-border bg-background">
      <nav className="flex flex-col py-4 px-4 space-y-4">
        {navLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="text-base font-medium text-foreground hover:text-primary-600 transition-colors"
            onClick={() => setIsMobileMenuOpen(false)}
          >
            {link.name}
          </Link>
        ))}
      </nav>
    </div>
  );

  // En-tête classique (Paramètres → Apparence) : nom centré, barre de navigation simple en dessous
  if (isClassic) {
    return (
      <header className="sticky top-0 z-50 w-full border-b border-border bg-background shadow-sm" data-header-style="classic">
        <div className="container mx-auto px-4 h-16 grid grid-cols-[auto_1fr_auto] items-center gap-2">
          <div className="flex items-center min-w-[44px]">{mobileToggle}</div>
          {brand}
          <div className="flex items-center space-x-1">{actions}</div>
        </div>
        <nav className="hidden md:block bg-primary-600">
          <ul className="container mx-auto px-4 flex items-center justify-center divide-x divide-on-primary/25">
            {navLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="block px-8 py-2.5 text-sm font-semibold uppercase tracking-wider text-on-primary/90 hover:text-on-primary hover:bg-black/10 transition-colors"
                >
                  {link.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {mobileNav}
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-background/80 backdrop-blur-md" data-header-style="modern">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        {brand}

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center space-x-8">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-muted hover:text-foreground transition-colors"
            >
              {link.name}
            </Link>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex items-center space-x-2">
          {actions}
          {mobileToggle}
        </div>
      </div>

      {mobileNav}
    </header>
  );
}
