"use client";

import { useState } from "react";
import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";
import { Settings, Menu, X } from "lucide-react";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { useI18n } from "@/lib/i18n/useI18n";

export function Header() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { settings } = useSiteSettings();
  const { t } = useI18n();

  const navLinks = [
    { name: t.header.home, href: "/" },
    { name: t.header.menu, href: "#menu" },
    { name: t.header.delivery, href: "#livraison" },
  ];

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-background/80 backdrop-blur-md">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        
        {/* Logo et nom du restaurant (Paramètres → Général) */}
        <Link href="/" className="flex items-center gap-2.5 min-w-0">
          {settings.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={settings.logoUrl}
              alt={t.header.logoAlt(settings.name)}
              className="h-10 w-10 object-contain shrink-0"
            />
          )}
          <span className="text-xl sm:text-2xl font-bold text-primary-600 tracking-tighter truncate">
            {settings.name}
          </span>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center space-x-8">
          {navLinks.map((link) => (
            <Link
              key={link.name}
              href={link.href}
              className="text-sm font-medium text-muted hover:text-foreground transition-colors"
            >
              {link.name}
            </Link>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex items-center space-x-2">
          <ThemeToggle />
          
          {/* Bouton Paramètres / Admin */}
          <Link
            href="/admin/login"
            className="p-2 rounded-full hover:bg-surface-hover transition-colors text-muted hover:text-foreground"
            aria-label={t.header.admin}
          >
            <Settings className="w-5 h-5" />
          </Link>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center p-2 text-muted hover:text-foreground touch-manipulation select-none cursor-pointer"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label={t.header.openMenu}
          >
            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation */}
      {isMobileMenuOpen && (
        <div className="md:hidden border-t border-border bg-background">
          <nav className="flex flex-col py-4 px-4 space-y-4">
            {navLinks.map((link) => (
              <Link
                key={link.name}
                href={link.href}
                className="text-base font-medium text-foreground hover:text-primary-600 transition-colors"
                onClick={() => setIsMobileMenuOpen(false)}
              >
                {link.name}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
