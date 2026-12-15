"use client";

import Image from "next/image";
import { PhoneCall, MessageCircle, Clock, Zap, MapPin, ArrowRight } from "lucide-react";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { formatPhoneDisplay } from "@/lib/siteSettings";
import { getDictionary } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/useI18n";
import {
  DEFAULT_DELIVERY_IMAGE,
  homeDeliveryDefaults,
  isExternalLink,
  localizeHomeDelivery,
  resolveHomeDelivery,
  whatsappHref,
} from "@/lib/homeDelivery";

export function DeliverySection() {
  // Contenu configuré dans Paramètres → Apparence (sinon textes d'origine + téléphone principal),
  // affiché dans la langue du visiteur
  const { settings } = useSiteSettings();
  const { t, language } = useI18n();
  const visitorTexts = homeDeliveryDefaults(t, settings.name);
  const block = settings.homeDelivery
    ? localizeHomeDelivery(
        settings.homeDelivery,
        language,
        homeDeliveryDefaults(getDictionary(settings.language), settings.name),
        visitorTexts
      )
    : resolveHomeDelivery(null, visitorTexts, settings.phone);
  const imageSrc = block.imageUrl || DEFAULT_DELIVERY_IMAGE;
  const hasButtons = block.calls.length + block.whatsapps.length + block.links.length > 0;

  return (
    <section id="livraison" className="py-16 md:py-24 bg-background">
      <div className="container mx-auto px-4">

        {/* Grande Bannière de Livraison */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-600 via-primary-600 to-accent-600 text-white shadow-2xl">

          {/* Motifs et halos d'ambiance en arrière-plan */}
          <div className="absolute top-0 right-0 -translate-y-12 translate-x-12 w-96 h-96 bg-white/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-1/3 w-80 h-80 bg-black/15 rounded-full blur-2xl pointer-events-none" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center p-8 sm:p-12 lg:p-14">

            {/* Colonne Gauche : Illustration */}
            <div className="lg:col-span-4 flex justify-center items-center">
              <div className="relative w-64 sm:w-72 md:w-80 aspect-[4/3] rounded-2xl overflow-hidden shadow-2xl border-4 border-white/20 transform hover:scale-105 transition-transform duration-500 bg-white/10 backdrop-blur-sm">
                <Image
                  src={imageSrc}
                  alt={t.delivery.scooterAlt(settings.name)}
                  fill
                  sizes="(max-width: 768px) 100vw, 320px"
                  className="object-cover"
                  unoptimized={imageSrc !== DEFAULT_DELIVERY_IMAGE}
                />
              </div>
            </div>

            {/* Colonne Centrale : Titre & Avantages */}
            <div className={`${hasButtons ? "lg:col-span-5" : "lg:col-span-8"} text-center lg:text-left space-y-4 min-w-0`}>

              {/* Badge d'en-tête */}
              {block.badge && (
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/20 backdrop-blur-md border border-white/25 text-white shadow-sm text-xs font-bold uppercase tracking-wider max-w-full">
                  <Zap className="w-3.5 h-3.5 shrink-0 text-accent-300 fill-accent-300" />
                  <span className="break-words">{block.badge}</span>
                </div>
              )}

              {/* Titre percutant */}
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black leading-tight tracking-tight drop-shadow-sm break-words">
                {block.title}
              </h2>

              {/* Texte explicatif */}
              {block.text && (
                <p className="text-white/90 text-sm sm:text-base md:text-lg leading-relaxed max-w-xl mx-auto lg:mx-0 whitespace-pre-line break-words">
                  {block.text}
                </p>
              )}

              {/* Puces de réassurance */}
              {(block.timeNote || block.areaNote) && (
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4 pt-2 text-xs sm:text-sm font-semibold text-white/95">
                  {block.timeNote && (
                    <div className="flex items-center gap-1.5 bg-black/20 px-3 py-1.5 rounded-full backdrop-blur-sm">
                      <Clock className="w-4 h-4 text-accent-300" />
                      <span>{block.timeNote}</span>
                    </div>
                  )}
                  {block.areaNote && (
                    <div className="flex items-center gap-1.5 bg-black/20 px-3 py-1.5 rounded-full backdrop-blur-sm">
                      <MapPin className="w-4 h-4 text-emerald-300" />
                      <span>{block.areaNote}</span>
                    </div>
                  )}
                </div>
              )}

            </div>

            {/* Colonne Droite : Boutons d'Action Cliquables (Téléphone, WhatsApp, liens) */}
            {(hasButtons || block.footnote) && (
            <div className={`${hasButtons ? "lg:col-span-3" : "lg:col-span-12"} flex flex-col gap-3.5 w-full sm:max-w-xs mx-auto lg:mx-0`}>

              {/* Boutons Appel Direct */}
              {block.calls.map((call) => (
                <a
                  key={call.id}
                  href={`tel:${call.number}`}
                  className="group flex items-center justify-center gap-3 w-full py-4 px-6 rounded-2xl bg-white text-primary-700 hover:bg-primary-50 font-black text-base shadow-xl transition-all transform hover:-translate-y-0.5 active:translate-y-0"
                >
                  <div className="w-8 h-8 shrink-0 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 group-hover:scale-110 transition-transform">
                    <PhoneCall className="w-4 h-4" />
                  </div>
                  <div className="text-left min-w-0">
                    {call.label && (
                      <p className="text-[10px] text-muted uppercase font-bold tracking-wider leading-none truncate">{call.label}</p>
                    )}
                    <p className="text-sm sm:text-base font-extrabold whitespace-nowrap">{formatPhoneDisplay(call.number)}</p>
                  </div>
                </a>
              ))}

              {/* Boutons WhatsApp Direct */}
              {block.whatsapps.map((wa) => (
                <a
                  key={wa.id}
                  href={whatsappHref(wa.number, wa.message)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-center gap-3 w-full py-4 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-base shadow-xl shadow-emerald-950/20 transition-all transform hover:-translate-y-0.5 active:translate-y-0"
                >
                  <div className="w-8 h-8 shrink-0 rounded-full bg-white/20 flex items-center justify-center text-white group-hover:scale-110 transition-transform">
                    <MessageCircle className="w-5 h-5 fill-white" />
                  </div>
                  <div className="text-left min-w-0">
                    {wa.label && (
                      <p className="text-[10px] text-emerald-100 uppercase font-bold tracking-wider leading-none truncate">{wa.label}</p>
                    )}
                    <p className="text-sm sm:text-base font-extrabold truncate">
                      {wa.name || formatPhoneDisplay(wa.number)}
                    </p>
                  </div>
                </a>
              ))}

              {/* Autres boutons (liens) */}
              {block.links.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  {...(isExternalLink(link.url) ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="group flex items-center justify-center gap-2 w-full py-3.5 px-6 rounded-2xl border-2 border-white/70 bg-white/10 hover:bg-white/20 text-white font-extrabold text-sm sm:text-base shadow-lg backdrop-blur-sm transition-all transform hover:-translate-y-0.5 active:translate-y-0"
                >
                  <span className="truncate">{link.label}</span>
                  <ArrowRight className="w-4 h-4 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </a>
              ))}

              {/* Mention (horaires, conditions…) */}
              {block.footnote && (
                <p className="text-center text-[11px] text-white/80 font-medium break-words">
                  {block.footnote}
                </p>
              )}

            </div>
            )}

          </div>

        </div>

      </div>
    </section>
  );
}
