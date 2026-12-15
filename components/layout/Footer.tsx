"use client";

import Link from "next/link";
import { MapPin, Phone, Mail, Link as LinkIcon, ShoppingBag, ArrowRight } from "lucide-react";
import { useCart } from "@/lib/context/CartContext";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { digitsOnly, formatPhoneDisplay, socialHref, SocialPlatform } from "@/lib/siteSettings";
import { SocialIcon } from "@/components/shared/SocialIcon";
import { useI18n } from "@/lib/i18n/useI18n";
import { useRestaurantStatus } from "@/lib/useRestaurantStatus";
import { toMinutes, zonedNow } from "@/lib/businessHours";
import { useDelivery } from "@/lib/context/DeliveryContext";
import { useHomeContent } from "@/lib/useHomeContent";
import { localized } from "@/lib/translations";
import { isExternalLink } from "@/lib/homeDelivery";
import { BranchHoursList } from "@/components/shared/BranchHoursList";

// Style de chaque icône de réseau social
const SOCIAL_STYLES: Record<SocialPlatform, { label: string; className: string; icon: string }> = {
  whatsapp: {
    label: "WhatsApp",
    className: "text-emerald-500 hover:bg-emerald-500 hover:text-white",
    icon: "w-5 h-5",
  },
  tiktok: {
    label: "TikTok",
    className: "text-neutral-300 hover:bg-black hover:text-white hover:border-neutral-700",
    icon: "w-4 h-4",
  },
  instagram: {
    label: "Instagram",
    className:
      "text-rose-400 hover:bg-gradient-to-tr hover:from-amber-500 hover:via-rose-500 hover:to-purple-600 hover:text-white",
    icon: "w-4 h-4",
  },
  facebook: {
    label: "Facebook",
    className: "text-blue-500 hover:bg-blue-600 hover:text-white",
    icon: "w-4 h-4",
  },
};

export function Footer() {
  const currentYear = new Date().getFullYear();
  const { items, totalItemsCount, subtotal, setIsCartOpen } = useCart();
  const { settings } = useSiteSettings();
  const { t, price, language } = useI18n();
  const { text, termsUrl } = useHomeContent();
  const { activeBranches, branchHoursEnabled } = useDelivery();
  const showBranchHours = branchHoursEnabled && activeBranches.length > 0;
  const description = localized(settings.description, settings.descriptionTranslations, language);
  const tagline = text("footer_tagline");
  const hoursTitle = text("footer_hours_title");
  const cartTitle = text("footer_cart_title");
  const cartText = text(totalItemsCount > 0 ? "footer_cart_ready" : "footer_cart_empty");
  const terms = text("footer_terms");
  const activeSocials = settings.socialLinks.filter((link) => link.isActive && link.value);
  const nameWords = settings.name.split(/\s+/).filter(Boolean);
  const status = useRestaurantStatus();
  // Numéros de Paramètres → Entreprise ; à défaut, le téléphone principal de Paramètres → Général
  const phones =
    settings.phones.length > 0
      ? settings.phones
      : settings.phone
        ? [{ id: "main", label: "", number: settings.phone }]
        : [];
  // Jour courant dans le fuseau du restaurant (mis en évidence), connu seulement côté navigateur
  const todayIndex = status ? zonedNow(new Date(), settings.timezone).weekday : -1;

  return (
    <footer className="bg-neutral-950 text-neutral-300 border-t border-neutral-800 pt-16 pb-12">
      <div className="container mx-auto px-4 max-w-6xl">

        {/* Grille principale en 2 colonnes épurées */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 lg:gap-16 mb-16 items-start">

          {/* Colonne Gauche : Identité, Coordonnées & Réseaux */}
          <div className="md:col-span-7 space-y-6">

            {/* Logo (Paramètres → Général) ou badge aux initiales du restaurant */}
            <div className="flex items-center gap-3.5">
              {settings.logoUrl ? (
                <div className="w-14 h-14 rounded-2xl bg-white border-2 border-white/20 shadow-lg overflow-hidden flex items-center justify-center p-1 shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={settings.logoUrl} alt={`Logo ${settings.name}`} className="w-full h-full object-contain" />
                </div>
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary-600 to-primary-700 border-2 border-white/20 shadow-lg shadow-primary-600/30 flex items-center justify-center text-on-primary font-black text-xs text-center leading-tight tracking-wider uppercase rotate-[-3deg] hover:rotate-0 transition-transform shrink-0">
                  {nameWords.length > 1 ? (
                    <>
                      {nameWords[0]}
                      <br />
                      {nameWords.slice(1).join(" ")}
                    </>
                  ) : (
                    settings.name
                  )}
                </div>
              )}
              <div>
                <h3 className="text-2xl font-black text-white tracking-tight">
                  {settings.name}
                </h3>
                {tagline && (
                <p className="text-xs text-primary-500 font-bold uppercase tracking-wider">
                  {tagline}
                </p>
                )}
              </div>
            </div>

            {description && (
              <p className="text-sm text-neutral-400 leading-relaxed max-w-md">{description}</p>
            )}

            {/* Informations de contact */}
            <div className="space-y-3.5 text-sm text-neutral-400">
              {/* Adresses (Paramètres → Entreprise) */}
              {settings.addresses.map((address, i) => (
                <div key={`${i}-${address}`} className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-primary-500 flex-shrink-0 mt-0.5" />
                  <span>{address}</span>
                </div>
              ))}

              {/* Téléphones cliquables (Paramètres → Entreprise) */}
              {phones.length > 0 && (
                <div className="flex items-start gap-3">
                  <Phone className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {phones.map((p) => (
                      <a
                        key={p.id}
                        href={`tel:+${digitsOnly(p.number)}`}
                        className="hover:text-white hover:underline transition-colors font-medium"
                      >
                        {p.label && <span className="font-semibold text-neutral-300">{p.label} : </span>}
                        {formatPhoneDisplay(p.number)}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Email cliquable */}
              {settings.email && (
                <div className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-accent-500 flex-shrink-0" />
                  <a
                    href={`mailto:${settings.email}`}
                    className="hover:text-white hover:underline transition-colors font-medium break-all"
                  >
                    {settings.email}
                  </a>
                </div>
              )}
            </div>

            {/* Réseaux sociaux actifs (Paramètres → Général → Réseaux Sociaux) */}
            {activeSocials.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {activeSocials.map((link) => {
                  const style = SOCIAL_STYLES[link.platform];
                  return (
                    <a
                      key={link.id}
                      href={socialHref(link)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`w-10 h-10 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center transition-all duration-300 shadow-sm hover:scale-105 ${style.className}`}
                      aria-label={style.label}
                      title={style.label}
                    >
                      <SocialIcon platform={link.platform} className={style.icon} />
                    </a>
                  );
                })}
              </div>
            )}

          </div>

          {/* Colonne Droite : Horaires d'ouverture (Paramètres → Entreprise) */}
          {(settings.hoursEnabled || showBranchHours) && (
            <div className="md:col-span-5 bg-neutral-900/60 p-6 sm:p-7 rounded-2xl border border-neutral-800/80 backdrop-blur-sm">
              <h4 className="text-lg font-bold text-white mb-5 flex items-center justify-between">
                <span>{hoursTitle}</span>
                {status && (
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${status.open ? "bg-emerald-500 animate-pulse" : "bg-rose-500"}`}
                    title={status.open ? t.footer.openNow : t.footer.closedNow}
                  />
                )}
              </h4>

              {showBranchHours ? (
                <BranchHoursList tone="dark" />
              ) : (
              <div className="space-y-2.5 text-sm">
                {settings.openingHours.map((d, i) => (
                  <div
                    key={i}
                    className={`flex justify-between py-1 ${i < 6 ? "border-b border-neutral-800/60" : ""} ${
                      i === todayIndex ? "text-primary-400 font-semibold" : "text-neutral-300"
                    }`}
                  >
                    <span className={i === todayIndex ? "" : "font-medium"}>{t.footer.days[i]}</span>
                    <span className={`font-mono ${i === todayIndex ? "" : "text-neutral-400"}`}>
                      {d.closed
                        ? t.footer.dayClosed
                        : toMinutes(d.open) === toMinutes(d.close)
                          ? t.footer.open24
                          : `${d.open} - ${d.close}`}
                    </span>
                  </div>
                ))}
              </div>
              )}
            </div>
          )}
        </div>

        {/* Section Panier en bas de page */}
        <div id="panier" className="mb-12 p-6 sm:p-7 rounded-3xl bg-neutral-900/90 border border-neutral-800 shadow-2xl backdrop-blur-md">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-neutral-800">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-primary-600/20 border border-primary-500/30 text-primary-400 flex items-center justify-center font-bold">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-lg font-bold text-white flex items-center gap-2">
                  {cartTitle && <span>{cartTitle}</span>}
                  <span className="text-xs bg-primary-600 text-on-primary font-bold px-2 py-0.5 rounded-full">
                    {t.common.items(totalItemsCount)}
                  </span>
                </h4>
                <p className="text-xs text-neutral-400">
                  {cartText}
                </p>
              </div>
            </div>

            {items.length > 0 && (
              <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-end pt-2 md:pt-0">
                <div className="text-left md:text-right">
                  <p className="text-xs text-neutral-400">{t.footer.estimatedTotal}</p>
                  <p className="text-xl font-black text-primary-400">
                    {price(subtotal)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCartOpen(true)}
                  className="py-3 px-6 rounded-2xl bg-primary-600 hover:bg-primary-700 text-on-primary font-bold text-sm shadow-xl shadow-primary-600/30 transition-all transform hover:-translate-y-0.5 flex items-center gap-2"
                >
                  <span>{text("footer_checkout")}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Aperçu détaillé des articles sélectionnés */}
          {items.length > 0 ? (
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {items.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => setIsCartOpen(true)}
                  className="w-full text-left bg-neutral-950/70 border border-neutral-800 hover:border-primary-500/40 rounded-2xl p-3.5 flex items-start gap-3 cursor-pointer touch-manipulation select-none transition-all group"
                >
                  <div className="w-12 h-12 rounded-xl bg-neutral-900 border border-neutral-800 overflow-hidden relative shrink-0 pointer-events-none">
                    {item.product.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.product.image_url}
                        alt={item.product.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xl">🍔</div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 text-xs">
                    <p className="font-bold text-white truncate group-hover:text-primary-400 transition-colors">
                      {item.product.name}
                    </p>
                    <p className="text-primary-400 font-bold mt-0.5">
                      {item.quantity} × {price(item.unitPrice)}
                    </p>
                    {item.selectedOptions.length > 0 && (
                      <p className="text-neutral-400 text-[11px] truncate mt-1">
                        {item.selectedOptions
                          .map((o) => `${o.name}${o.quantity > 1 ? ` (x${o.quantity})` : ""}`)
                          .join(", ")}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="mt-4 flex items-center justify-between text-xs text-neutral-400 bg-neutral-950/50 p-3.5 rounded-2xl border border-neutral-800/60">
              <span>{text("footer_no_products")}</span>
              <a
                href="#menu"
                className="text-primary-400 hover:text-primary-300 font-bold transition-colors"
              >
                {text("footer_discover")}
              </a>
            </div>
          )}
        </div>

        {/* Pied de page inférieur (Centré, net, minimaliste) */}
        <div className="pt-8 border-t border-neutral-800/80 flex flex-col items-center justify-center gap-3 text-center">
          {terms && (
          <div className="flex items-center gap-4 text-xs text-neutral-400">
            <Link
              href={termsUrl ?? "#"}
              {...(termsUrl && isExternalLink(termsUrl) ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
            >
              <LinkIcon className="w-3.5 h-3.5 text-primary-500" />
              <span>{terms}</span>
            </Link>
          </div>
          )}

          <p className="text-xs text-neutral-500">
            {text("footer_rights")} © {currentYear} — <strong className="text-neutral-400 font-medium">{settings.name}</strong>
          </p>
        </div>

      </div>
    </footer>
  );
}
