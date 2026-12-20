"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, ShoppingBag, X } from "lucide-react";
import { useCart } from "@/lib/context/CartContext";
import { useRestaurantData } from "@/lib/context/RestaurantContext";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { useI18n, useMustChooseLanguage, useSiteLanguage } from "@/lib/i18n/useI18n";
import { useIsClient } from "@/lib/i18n/visitorLanguage";
import {
  InstallGuide,
  InstallMoment,
  canShowPromo,
  clearOrderRequest,
  installGuide,
  isAppInstalled,
  markPromoShown,
  promptInstall,
  useInstallState,
} from "@/lib/installPrompt";
import { appIconPath } from "@/lib/seo";
import { appIconVersion } from "@/lib/siteSettings";

/** Visiteur déjà venu : le site s'affiche d'abord, puis l'invitation. */
const RETURN_VISIT_DELAY = 1500;

/**
 * Invitation à installer l'application du restaurant (V5.17), sur le site public uniquement :
 * - première visite : dès que la langue est choisie ; visites suivantes : de plus en plus rarement ;
 * - après une commande envoyée, quand le client referme son panier ;
 * - jamais si l'application est déjà installée.
 * Nom, logo, couleurs, image et plats sont ceux du restaurant ; textes dans la langue du visiteur.
 */
export function InstallPromo() {
  const isClient = useIsClient();
  const { isAdminPage } = useSiteLanguage();
  const mustChooseLanguage = useMustChooseLanguage();
  const { installed, orderRequested } = useInstallState();
  const { isCartOpen } = useCart();
  const [moment, setMoment] = useState<InstallMoment | null>(null);
  const languageJustChosen = useRef(false);

  useEffect(() => {
    if (mustChooseLanguage) languageJustChosen.current = true;
  }, [mustChooseLanguage]);

  const ready = isClient && !isAdminPage && !mustChooseLanguage && !isCartOpen && moment === null;

  useEffect(() => {
    if (!ready) return;
    const next: InstallMoment = orderRequested ? "order" : "visit";
    if (!canShowPromo(next)) {
      clearOrderRequest();
      return;
    }
    let cancelled = false;
    const delay = next === "order" || languageJustChosen.current ? 0 : RETURN_VISIT_DELAY;
    const timer = setTimeout(async () => {
      const alreadyInstalled = await isAppInstalled();
      if (cancelled) return;
      clearOrderRequest();
      if (alreadyInstalled) return;
      markPromoShown(next);
      setMoment(next);
    }, delay);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ready, orderRequested]);

  if (moment === null || installed || isAdminPage) return null;
  return <InstallDialog moment={moment} onClose={() => setMoment(null)} />;
}

function InstallDialog({ moment, onClose }: { moment: InstallMoment; onClose: () => void }) {
  const { settings } = useSiteSettings();
  const { t } = useI18n();
  const { canPrompt } = useInstallState();
  const [guide, setGuide] = useState<InstallGuide | null>(null);
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const mainButton = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Page immobile derrière la fenêtre, Échap = « Plus tard », tabulation gardée dans la fenêtre
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    mainButton.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
      if (e.key !== "Tab" || !dialogRef.current) return;
      const buttons = Array.from(dialogRef.current.querySelectorAll<HTMLElement>("button"));
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (e.shiftKey ? document.activeElement === first : document.activeElement === last) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const handleInstall = async () => {
    const outcome = await promptInstall();
    if (outcome === "unavailable") setGuide(installGuide());
    else onClose();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  // Instructions affichées puis installation directe devenue possible : retour au bouton principal
  const activeGuide = canPrompt ? null : guide;

  return (
    <div className="fixed inset-0 z-[350] flex items-center justify-center p-3 sm:p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-title"
        aria-describedby={activeGuide ? undefined : "install-text"}
        className="relative w-full max-w-[25rem] max-h-[96dvh] overflow-y-auto overscroll-contain no-scrollbar rounded-[2rem] bg-[#161616] text-white border border-white/10 shadow-2xl animate-in fade-in zoom-in-95 duration-200"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t.common.close}
          className="absolute right-3 top-3 z-20 w-10 h-10 rounded-full bg-black/50 text-white/80 hover:text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <PhonePreview compact={activeGuide !== null} />

        <div className="relative z-10 -mt-12 px-6 pb-5 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={appIconPath("192", appIconVersion(settings))}
            alt={t.header.logoAlt(settings.name)}
            width={88}
            height={88}
            className="mx-auto w-[5.5rem] h-[5.5rem] rounded-3xl bg-white shadow-xl ring-4 ring-[#161616]"
          />
          <h2 id="install-title" className="mt-3 text-2xl sm:text-3xl font-black tracking-tight break-words">
            {settings.name}
          </h2>

          {activeGuide ? (
            <div className="mt-3 text-left">
              <p className="text-sm font-bold text-center text-white/90">{t.install.howTo}</p>
              <ol className="mt-3 space-y-3">
                {t.install.steps[activeGuide].map((step, i) => (
                  <li key={step} className="flex items-start gap-3 text-sm leading-snug text-white/90">
                    <span className="shrink-0 w-6 h-6 rounded-full bg-primary-600 text-on-primary text-xs font-black flex items-center justify-center">
                      {i + 1}
                    </span>
                    <span className="pt-0.5">{step}</span>
                  </li>
                ))}
              </ol>
              {(activeGuide === "inApp" || activeGuide === "unsupported") && (
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full border border-white/25 text-sm font-bold hover:bg-white/10 cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? t.install.copied : t.install.copyLink}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="mt-4 w-full px-6 py-3.5 rounded-full bg-primary-600 hover:bg-primary-700 text-on-primary text-base font-bold transition-colors cursor-pointer"
              >
                {t.install.understood}
              </button>
            </div>
          ) : (
            <>
              <p id="install-text" className="mt-2 text-base leading-snug text-white/85 text-balance">
                {moment === "order" ? t.install.textAfterOrder : t.install.text}
              </p>
              <button
                ref={mainButton}
                type="button"
                onClick={() => void handleInstall()}
                className="mt-5 w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-full bg-primary-600 hover:bg-primary-700 text-on-primary text-base sm:text-lg font-bold shadow-lg transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-white/40 cursor-pointer"
              >
                <Download className="w-5 h-5 shrink-0" />
                {t.install.button}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="mt-1.5 px-6 py-2.5 text-sm font-semibold text-white/60 hover:text-white cursor-pointer"
              >
                {t.install.later}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Aperçu de l'application du restaurant sur un téléphone, avec sa vraie image et ses vrais plats. */
function PhonePreview({ compact }: { compact: boolean }) {
  const { settings } = useSiteSettings();
  const { products } = useRestaurantData();
  const { t, price } = useI18n();
  const dishes = products.filter((p) => p.is_available && p.image_url).slice(0, 4);

  return (
    <div
      role="img"
      aria-label={t.install.preview}
      className={`relative overflow-hidden bg-gradient-to-b from-primary-600/60 to-[#161616] pt-6 transition-[height] duration-200 ${
        compact ? "h-36" : "h-[clamp(11rem,44dvh,23rem)]"
      }`}
    >
      <div aria-hidden className="mx-auto w-52 sm:w-56 rounded-t-[2rem] border-[6px] border-b-0 border-black bg-white text-neutral-900 shadow-2xl overflow-hidden">
        <div className="relative flex items-center gap-2 px-3 pt-5 pb-2">
          <span className="absolute left-1/2 -translate-x-1/2 top-1 w-14 h-3 rounded-full bg-black" />
          {settings.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={settings.logoUrl} alt="" className="w-6 h-6 object-contain shrink-0" />
          )}
          <span className="flex-1 truncate text-left text-xs font-black text-primary-600">{settings.name}</span>
          <ShoppingBag className="w-4 h-4 text-primary-600 shrink-0" />
        </div>
        {settings.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={settings.coverUrl} alt="" className="w-full h-24 object-cover" />
        ) : (
          <div className="w-full h-24 bg-gradient-to-br from-primary-500 to-primary-700" />
        )}
        <div className="grid grid-cols-2 gap-2 p-2 min-h-64">
          {dishes.map((p) => (
            <div key={p.id} className="rounded-xl border border-neutral-200 overflow-hidden text-left h-fit">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.image_url} alt="" className="w-full h-16 object-cover" />
              <p className="px-1.5 pt-1 text-[9px] font-bold leading-tight line-clamp-1">{p.name}</p>
              <p className="px-1.5 pb-1.5 text-[9px] font-black text-primary-600 min-h-4">
                {p.price === null ? "" : price(p.is_promotion && p.promotion_price ? p.promotion_price : p.price)}
              </p>
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#161616] to-transparent" />
    </div>
  );
}
