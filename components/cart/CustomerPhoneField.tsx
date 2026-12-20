"use client";

import dynamic from "next/dynamic";
import { AlertCircle, Phone } from "lucide-react";
import { useI18n } from "@/lib/i18n/useI18n";
import { getPhoneCountry } from "@/lib/phoneCountries";

// Drapeaux et liste des pays chargés seulement quand le formulaire s'affiche
const CountryPhoneSelect = dynamic(
  () => import("@/components/admin/settings/CountryPhoneSelect").then((m) => m.CountryPhoneSelect),
  { ssr: false, loading: () => <span className="w-28 min-h-[42px] shrink-0 rounded-xl border border-border bg-surface" /> }
);

interface CustomerPhoneFieldProps {
  id: string;
  country: string;
  value: string;
  /** Exemple de numéro du pays choisi (vide tant qu'il n'est pas chargé) */
  example: string;
  error?: string;
  onCountryChange: (iso: string) => void;
  onChange: (value: string) => void;
}

/** Téléphone du client : pays (celui du restaurant par défaut) + numéro mobile. */
export function CustomerPhoneField({ id, country, value, example, error, onCountryChange, onChange }: CustomerPhoneFieldProps) {
  const { t, language } = useI18n();
  const selected = getPhoneCountry(country);
  const names = language === "fr" ? "fr" : "en";

  return (
    <div>
      <label htmlFor={id} className="text-xs font-semibold text-foreground flex items-center gap-1.5 mb-1.5">
        <Phone className="w-3.5 h-3.5 text-muted" />
        <span>{t.cart.phone}</span>
        <span
          className="inline-block w-2 h-2 rounded-full bg-red-500 shrink-0"
          title={t.common.requiredField}
          aria-label={t.common.required}
        />
      </label>
      <div className="flex gap-2 items-stretch">
        <CountryPhoneSelect
          value={selected.iso}
          onChange={onCountryChange}
          names={names}
          labels={{
            country: t.cart.phoneCountry,
            search: t.cart.phoneCountrySearch,
            none: t.cart.phoneCountryNone,
          }}
        />
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          placeholder={example ? `${t.cart.eg} ${example}` : ""}
          maxLength={24}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => onChange(e.target.value)}
          className={`flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 ${
            error ? "border-red-500 ring-1 ring-red-500" : "border-border"
          }`}
        />
      </div>
      {error && (
        <p id={`${id}-error`} className="text-[11px] text-red-500 mt-1 flex items-center gap-1">
          <AlertCircle className="w-3 h-3 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
