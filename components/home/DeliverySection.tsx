"use client";

import Image from "next/image";
import { PhoneCall, MessageCircle, Clock, Zap, MapPin } from "lucide-react";
import { whatsappLink } from "@/lib/config";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { digitsOnly, formatPhoneDisplay } from "@/lib/siteSettings";
import { useI18n } from "@/lib/i18n/useI18n";

export function DeliverySection() {
  // Téléphone principal du restaurant (Paramètres → Général)
  const { settings } = useSiteSettings();
  const { t } = useI18n();
  const phoneDigits = digitsOnly(settings.phone);
  const deliveryPhoneNumber = `+${phoneDigits}`;
  const displayPhoneNumber = formatPhoneDisplay(settings.phone);

  const whatsappUrl = whatsappLink(
    phoneDigits,
    t.delivery.whatsappGreeting(settings.name)
  );

  return (
    <section id="livraison" className="py-16 md:py-24 bg-background">
      <div className="container mx-auto px-4">
        
        {/* Grande Bannière de Livraison */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-600 via-primary-600 to-accent-600 text-white shadow-2xl">
          
          {/* Motifs et halos d'ambiance en arrière-plan */}
          <div className="absolute top-0 right-0 -translate-y-12 translate-x-12 w-96 h-96 bg-white/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-1/3 w-80 h-80 bg-black/15 rounded-full blur-2xl pointer-events-none" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center p-8 sm:p-12 lg:p-14">
            
            {/* Colonne Gauche : Illustration 3D du Livreurette */}
            <div className="lg:col-span-4 flex justify-center items-center">
              <div className="relative w-64 sm:w-72 md:w-80 aspect-[4/3] rounded-2xl overflow-hidden shadow-2xl border-4 border-white/20 transform hover:scale-105 transition-transform duration-500 bg-white/10 backdrop-blur-sm">
                <Image
                  src="/images/delivery-scooter.jpg"
                  alt={t.delivery.scooterAlt(settings.name)}
                  fill
                  sizes="(max-width: 768px) 100vw, 320px"
                  className="object-cover"
                />
              </div>
            </div>

            {/* Colonne Centrale : Titre & Avantages */}
            <div className="lg:col-span-5 text-center lg:text-left space-y-4">
              
              {/* Badge d'en-tête */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/20 backdrop-blur-md border border-white/25 text-white shadow-sm text-xs font-bold uppercase tracking-wider">
                <Zap className="w-3.5 h-3.5 text-accent-300 fill-accent-300" />
                <span>{t.delivery.badge}</span>
              </div>

              {/* Titre percutant */}
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black leading-tight tracking-tight drop-shadow-sm">
                {t.delivery.title}
              </h2>

              {/* Texte explicatif */}
              <p className="text-white/90 text-sm sm:text-base md:text-lg leading-relaxed max-w-xl mx-auto lg:mx-0">
                {t.delivery.text}
              </p>

              {/* Puces de réassurance */}
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4 pt-2 text-xs sm:text-sm font-semibold text-white/95">
                <div className="flex items-center gap-1.5 bg-black/20 px-3 py-1.5 rounded-full backdrop-blur-sm">
                  <Clock className="w-4 h-4 text-accent-300" />
                  <span>{t.delivery.inMinutes}</span>
                </div>
                <div className="flex items-center gap-1.5 bg-black/20 px-3 py-1.5 rounded-full backdrop-blur-sm">
                  <MapPin className="w-4 h-4 text-emerald-300" />
                  <span>{t.delivery.allCity}</span>
                </div>
              </div>

            </div>

            {/* Colonne Droite : Boutons d'Action Cliquables (Téléphone & WhatsApp) */}
            <div className="lg:col-span-3 flex flex-col gap-3.5 w-full sm:max-w-xs mx-auto lg:mx-0">
              
              {/* Bouton Appel Direct */}
              {phoneDigits && (
              <a
                href={`tel:${deliveryPhoneNumber}`}
                className="group flex items-center justify-center gap-3 w-full py-4 px-6 rounded-2xl bg-white text-primary-700 hover:bg-primary-50 font-black text-base shadow-xl transition-all transform hover:-translate-y-0.5 active:translate-y-0"
              >
                <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 group-hover:scale-110 transition-transform">
                  <PhoneCall className="w-4 h-4" />
                </div>
                <div className="text-left">
                  <p className="text-[10px] text-muted uppercase font-bold tracking-wider leading-none">{t.delivery.callDriver}</p>
                  <p className="text-sm sm:text-base font-extrabold">{displayPhoneNumber}</p>
                </div>
              </a>
              )}

              {/* Bouton WhatsApp Direct */}
              {phoneDigits && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center justify-center gap-3 w-full py-4 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-base shadow-xl shadow-emerald-950/20 transition-all transform hover:-translate-y-0.5 active:translate-y-0"
              >
                <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-white group-hover:scale-110 transition-transform">
                  <MessageCircle className="w-5 h-5 fill-white" />
                </div>
                <div className="text-left">
                  <p className="text-[10px] text-emerald-100 uppercase font-bold tracking-wider leading-none">{t.delivery.orderVia}</p>
                  <p className="text-sm sm:text-base font-extrabold">WhatsApp</p>
                </div>
              </a>
              )}

              {/* Mention horaires */}
              <p className="text-center text-[11px] text-white/80 font-medium">
                {t.delivery.hours}
              </p>

            </div>

          </div>

        </div>

      </div>
    </section>
  );
}
