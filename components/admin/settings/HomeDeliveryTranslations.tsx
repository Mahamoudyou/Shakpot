"use client";

import { HOME_DELIVERY_LIMITS as L, HomeDelivery } from "@/lib/homeDelivery";
import type { SiteLanguage } from "@/lib/siteSettings";
import { FieldTranslations, withFieldTranslation } from "@/lib/translations";
import { TranslationRow } from "./TranslationFields";

/** Bloc Livraison de l'accueil : traduction de chaque texte affiché (textes vides = masqués, donc absents ici). */
export function HomeDeliveryTranslations({
  draft,
  displayed,
  language,
  disabled,
  onChange,
}: {
  draft: HomeDelivery;
  /** Le même bloc sans traduction saisie, tel qu'un visiteur de cette langue le verrait. */
  displayed: HomeDelivery;
  language: SiteLanguage;
  disabled: boolean;
  onChange: (next: HomeDelivery) => void;
}) {
  const row = (
    key: string,
    label: string,
    original: string,
    fallback: string,
    translations: FieldTranslations | undefined,
    field: string,
    max: number,
    apply: (next: FieldTranslations) => HomeDelivery,
    multiline = false
  ) =>
    original.trim() ? (
      <TranslationRow
        key={key}
        id={`home-delivery-tr-${key}`}
        label={label}
        original={original}
        fallback={fallback}
        value={translations?.[language]?.[field] ?? ""}
        language={language}
        max={max}
        multiline={multiline}
        disabled={disabled}
        onChange={(value) => onChange(apply(withFieldTranslation(translations, language, field, value)))}
      />
    ) : null;
  const block = (translations: FieldTranslations): HomeDelivery => ({ ...draft, translations });
  const tr = draft.translations;

  return (
    <div className="space-y-5">
      {row("badge", "Badge (au-dessus du titre)", draft.badge, displayed.badge, tr, "badge", L.badge, block)}
      {row("title", "Titre principal", draft.title, displayed.title, tr, "title", L.title, block)}
      {row("text", "Texte descriptif", draft.text, displayed.text, tr, "text", L.text, block, true)}
      {row("time", "Indication de délai", draft.timeNote, displayed.timeNote, tr, "time_note", L.timeNote, block)}
      {row("area", "Zone desservie", draft.areaNote, displayed.areaNote, tr, "area_note", L.areaNote, block)}
      {row("footnote", "Mention sous les boutons", draft.footnote, displayed.footnote, tr, "footnote", L.footnote, block)}

      {draft.calls.map((c, i) =>
        row(`call-${c.id}`, `Bouton d'appel ${i + 1}`, c.label, displayed.calls[i]?.label ?? c.label, c.translations, "label", L.label, (t) => ({
          ...draft,
          calls: draft.calls.map((x) => (x.id === c.id ? { ...x, translations: t } : x)),
        }))
      )}
      {draft.whatsapps.flatMap((w, i) => {
        const apply = (t: FieldTranslations): HomeDelivery => ({
          ...draft,
          whatsapps: draft.whatsapps.map((x) => (x.id === w.id ? { ...x, translations: t } : x)),
        });
        const shown = displayed.whatsapps[i] ?? w;
        return [
          row(`wa-label-${w.id}`, `WhatsApp ${i + 1} : petit texte`, w.label, shown.label, w.translations, "label", L.label, apply),
          row(`wa-name-${w.id}`, `WhatsApp ${i + 1} : texte du bouton`, w.name, shown.name, w.translations, "name", L.label, apply),
          row(`wa-msg-${w.id}`, `WhatsApp ${i + 1} : message pré-rempli`, w.message, shown.message, w.translations, "message", L.message, apply, true),
        ];
      })}
      {draft.links.map((l, i) =>
        row(`link-${l.id}`, `Bouton ${i + 1}`, l.label, displayed.links[i]?.label ?? l.label, l.translations, "label", L.label, (t) => ({
          ...draft,
          links: draft.links.map((x) => (x.id === l.id ? { ...x, translations: t } : x)),
        }))
      )}
      <p className="text-xs text-muted">
        L&apos;image, les numéros et les liens sont communs à toutes les langues : ils se modifient dans le texte
        d&apos;origine.
      </p>
    </div>
  );
}
