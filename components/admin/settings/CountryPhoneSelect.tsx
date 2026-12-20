"use client";

import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { ChevronDown, Search, Check } from "lucide-react";
// Drapeaux SVG (les drapeaux emoji ne s'affichent pas sous Windows) : seuls ceux-ci sont inclus
import {
  DJ, US, CA, GB, ET, SO,
  DE, AT, BE, BG, CY, HR, ES, EE, FI, FR, GR, IE, IT, LV, LT, LU, MT, NL, PT, SK, SI,
  BJ, BF, CI, GW, ML, NE, SN, TG,
  CM, CF, CG, GA, GQ, TD,
} from "country-flag-icons/react/3x2";
import { PHONE_COUNTRIES, getPhoneCountry } from "@/lib/phoneCountries";

const FLAGS: Record<string, ComponentType<{ title?: string; className?: string }>> = {
  DJ, US, CA, GB, ET, SO,
  DE, AT, BE, BG, CY, HR, ES, EE, FI, FR, GR, IE, IT, LV, LT, LU, MT, NL, PT, SK, SI,
  BJ, BF, CI, GW, ML, NE, SN, TG,
  CM, CF, CG, GA, GQ, TD,
};

export function CountryFlag({ iso, className = "w-6 h-4" }: { iso: string; className?: string }) {
  const Flag = FLAGS[iso];
  return Flag ? (
    <Flag className={`${className} rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.08)] shrink-0`} />
  ) : (
    <span className={`${className} inline-block bg-surface-hover rounded-[2px] shrink-0`} />
  );
}

/** Normalise pour la recherche (accents et majuscules ignorés). */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

interface CountryPhoneSelectProps {
  value: string;
  disabled?: boolean;
  onChange: (iso: string) => void;
  /** Langue des noms de pays (français par défaut : administration) */
  names?: "fr" | "en";
  labels?: { country: string; search: string; none: string };
}

const ADMIN_LABELS = {
  country: "Pays du téléphone",
  search: "Rechercher un pays ou un indicatif",
  none: "Aucun pays trouvé.",
};

/** Sélecteur de pays du téléphone : drapeau + nom + indicatif, avec recherche. */
export function CountryPhoneSelect({ value, disabled, onChange, names = "fr", labels = ADMIN_LABELS }: CountryPhoneSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const selected = getPhoneCountry(value);

  const results = useMemo(() => {
    const q = normalize(query.trim().replace(/^\+/, ""));
    if (!q) return PHONE_COUNTRIES;
    return PHONE_COUNTRIES.filter(
      (c) =>
        normalize(c.name.fr).includes(q) ||
        normalize(c.name.en).includes(q) ||
        c.iso.toLowerCase() === q ||
        c.dial.startsWith(q)
    );
  }, [query]);

  // Fermeture au clic extérieur
  useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    searchRef.current?.focus();
    return () => document.removeEventListener("mousedown", handleClick);
  }, [isOpen]);

  const choose = (iso: string) => {
    onChange(iso);
    setIsOpen(false);
    setQuery("");
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`${labels.country} : ${selected.name[names]} (+${selected.dial})`}
        title={`${selected.name[names]} (+${selected.dial})`}
        onClick={() => setIsOpen((open) => !open)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setIsOpen(false);
        }}
        className="h-full min-h-[42px] inline-flex items-center gap-2 px-3 rounded-xl border border-border bg-surface text-foreground text-sm hover:bg-surface-hover focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600 transition-shadow disabled:opacity-60 disabled:cursor-not-allowed"
      >
        <CountryFlag iso={selected.iso} />
        <span className="font-semibold tabular-nums">+{selected.dial}</span>
        <ChevronDown className={`w-4 h-4 text-muted transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {isOpen && (
        <div
          className="absolute left-0 top-full mt-2 z-30 w-[min(20rem,calc(100vw-3rem))] rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          onKeyDown={(e) => {
            if (e.key === "Escape") setIsOpen(false);
          }}
        >
          <div className="p-2 border-b border-border">
            <div className="relative">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && results.length > 0) {
                    e.preventDefault();
                    choose(results[0].iso);
                  }
                }}
                placeholder={labels.search}
                aria-label={labels.search}
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              />
            </div>
          </div>

          <ul role="listbox" aria-label={labels.country} className="max-h-72 overflow-y-auto overscroll-contain py-1">
            {results.length === 0 && (
              <li className="px-4 py-3 text-sm text-muted">{labels.none}</li>
            )}
            {results.map((country) => {
              const isSelected = country.iso === selected.iso;
              return (
                <li key={country.iso} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onClick={() => choose(country.iso)}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-surface-hover focus:bg-surface-hover focus:outline-none ${
                      isSelected ? "text-emerald-700 dark:text-emerald-500 font-semibold" : "text-foreground"
                    }`}
                  >
                    <CountryFlag iso={country.iso} />
                    <span className="flex-1 truncate">{country.name[names]}</span>
                    <span className="text-muted tabular-nums">+{country.dial}</span>
                    {isSelected && <Check className="w-4 h-4 shrink-0" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
