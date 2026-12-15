"use client";

import { ExternalLink, Home, Link2, MessageCircle, PhoneCall, Plus, X } from "lucide-react";
import { generateUUID } from "@/lib/uuid";
import { validatePhone, examplePhone } from "@/lib/phoneValidation";
import type { PhoneCountry } from "@/lib/phoneCountries";
import {
  DELIVERY_LINK_FORMAT,
  HOME_DELIVERY_LIMITS as L,
  HomeDelivery,
} from "@/lib/homeDelivery";
import { ImageField } from "./ImageField";

const inputClass =
  "w-full px-3 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600 transition-shadow disabled:opacity-60 disabled:cursor-not-allowed";
const errorInput = "border-red-500 focus:border-red-500 focus:ring-red-500/30";
const labelClass = "block text-sm font-bold text-foreground mb-1.5";
const smallLabel = "block text-xs font-semibold text-muted mb-1";
const addButtonClass =
  "inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-emerald-700/40 text-emerald-800 dark:text-emerald-400 text-sm font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed";
const removeButtonClass =
  "p-2 rounded-lg text-emerald-800 dark:text-emerald-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 transition-colors disabled:cursor-not-allowed shrink-0";

const collapse = (v: string) => v.replace(/\s+/g, " ").trim();

/**
 * Contrôle du formulaire avant enregistrement (le serveur refait les mêmes vérifications).
 * Renvoie les erreurs par champ (clé = nom du champ ou identifiant de ligne) et la version nettoyée.
 */
export function validateHomeDelivery(
  d: HomeDelivery,
  countryIso: string
): { errors: Record<string, string>; clean: HomeDelivery } {
  const errors: Record<string, string> = {};
  const tooLong = (key: keyof typeof L, value: string, field: string) => {
    if (value.length > L[key]) errors[field] = `${L[key]} caractères maximum.`;
  };

  const clean: HomeDelivery = {
    badge: collapse(d.badge),
    title: collapse(d.title),
    text: d.text.trim(),
    timeNote: collapse(d.timeNote),
    areaNote: collapse(d.areaNote),
    footnote: collapse(d.footnote),
    imageUrl: d.imageUrl,
    calls: [],
    whatsapps: [],
    links: [],
    translations: d.translations,
  };
  if (!clean.title) errors.title = "Le titre est obligatoire.";
  tooLong("title", clean.title, "title");
  tooLong("badge", clean.badge, "badge");
  tooLong("text", clean.text, "text");
  tooLong("timeNote", clean.timeNote, "timeNote");
  tooLong("areaNote", clean.areaNote, "areaNote");
  tooLong("footnote", clean.footnote, "footnote");

  const phone = (id: string, value: string): string => {
    const check = validatePhone(countryIso, value);
    if (!check.ok) errors[id] = check.error;
    else if (!check.e164) errors[id] = "Numéro obligatoire.";
    return check.ok ? check.e164 : "";
  };

  for (const c of d.calls) {
    if (!c.number.trim() && !c.label.trim()) continue; // ligne vide ignorée
    const label = collapse(c.label);
    if (label.length > L.label) errors[`${c.id}-label`] = `${L.label} caractères maximum.`;
    clean.calls.push({ id: c.id, label, number: phone(c.id, c.number), translations: c.translations });
  }
  for (const w of d.whatsapps) {
    if (!w.number.trim() && !w.label.trim() && !w.name.trim() && !w.message.trim()) continue;
    const label = collapse(w.label);
    const name = collapse(w.name);
    const message = w.message.trim();
    if (label.length > L.label) errors[`${w.id}-label`] = `${L.label} caractères maximum.`;
    if (name.length > L.label) errors[`${w.id}-name`] = `${L.label} caractères maximum.`;
    if (message.length > L.message) errors[`${w.id}-message`] = `${L.message} caractères maximum.`;
    clean.whatsapps.push({ id: w.id, label, name, number: phone(w.id, w.number), message, translations: w.translations });
  }
  for (const l of d.links) {
    if (!l.label.trim() && !l.url.trim()) continue;
    const label = collapse(l.label);
    const url = l.url.trim();
    if (!label) errors[`${l.id}-label`] = "Texte du bouton obligatoire.";
    else if (label.length > L.label) errors[`${l.id}-label`] = `${L.label} caractères maximum.`;
    if (!DELIVERY_LINK_FORMAT.test(url) || url.length > L.url) {
      errors[l.id] = "Lien invalide : commencez par https://, / (page du site), # (section) ou mailto:.";
    }
    clean.links.push({ id: l.id, label, url, translations: l.translations });
  }
  if (clean.calls.length > L.calls) errors._calls = `Maximum ${L.calls} numéros d'appel.`;
  if (clean.whatsapps.length > L.whatsapps) errors._whatsapps = `Maximum ${L.whatsapps} contacts WhatsApp.`;
  if (clean.links.length > L.links) errors._links = `Maximum ${L.links} boutons de lien.`;
  return { errors, clean };
}

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-xs text-red-600 dark:text-red-400 font-semibold mt-1">{message}</p> : null;
}

/**
 * Paramètres → Apparence → Modern → Personnaliser → « Livraison » : textes, image, numéros d'appel,
 * contacts WhatsApp et boutons de lien. Enregistré avec le bouton « Enregistrer les modifications ».
 */
export function HomeDeliveryPanel({
  draft,
  isConfigured,
  phoneCountry,
  disabled,
  errors,
  onChange,
}: {
  draft: HomeDelivery;
  /** false = le site affiche encore le contenu d'origine (jamais enregistré). */
  isConfigured: boolean;
  phoneCountry: PhoneCountry;
  disabled: boolean;
  errors: Record<string, string>;
  onChange: (next: HomeDelivery) => void;
}) {
  const set = (patch: Partial<HomeDelivery>) => onChange({ ...draft, ...patch });
  const textField = (
    key: "badge" | "title" | "timeNote" | "areaNote" | "footnote",
    label: string,
    placeholder: string,
    hint?: string
  ) => (
    <div>
      <label htmlFor={`home-delivery-${key}`} className={labelClass}>{label}</label>
      <input
        id={`home-delivery-${key}`}
        type="text"
        maxLength={L[key] + 20}
        placeholder={placeholder}
        className={`${inputClass} ${errors[key] ? errorInput : ""}`}
        value={draft[key]}
        disabled={disabled}
        onChange={(e) => set({ [key]: e.target.value })}
      />
      {hint && !errors[key] && <p className="text-xs text-muted mt-1">{hint}</p>}
      <FieldError message={errors[key]} />
    </div>
  );
  const phonePlaceholder = examplePhone(phoneCountry.iso);

  return (
    <section className="space-y-6" aria-labelledby="home-delivery-title">
      <div className="space-y-1">
        <h2 id="home-delivery-title" className="flex items-center gap-3 text-lg font-bold text-foreground">
          <Home className="w-5 h-5 text-emerald-700 dark:text-emerald-500" />
          <span>Bloc Livraison de la page d&apos;accueil</span>
        </h2>
        <p className="text-xs text-muted">
          Personnalisez le bloc « Livraison » affiché sur la page d&apos;accueil (image, textes, boutons d&apos;appel et
          WhatsApp). Laissez un champ facultatif vide pour ne pas l&apos;afficher.{" "}
          <a
            href="/#livraison"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
          >
            Voir sur le site <ExternalLink className="w-3 h-3" />
          </a>
        </p>
        {!isConfigured && (
          <p className="text-xs font-semibold text-sky-800 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/30 border border-sky-500/30 rounded-xl p-3 mt-2">
            Le site affiche actuellement le contenu d&apos;origine (avec le téléphone principal de l&apos;onglet Général).
            Dès que vous enregistrez ce bloc, seules vos informations ci-dessous sont affichées.
          </p>
        )}
      </div>

      {/* Image */}
      <ImageField
        label="Image du bloc"
        hint="Sans image choisie, l'illustration d'origine (livreur en scooter) est affichée. Format paysage conseillé (4:3)."
        value={draft.imageUrl}
        folder="delivery"
        disabled={disabled}
        onChange={(url) => set({ imageUrl: url })}
      />

      {/* Textes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {textField("badge", "Badge (au-dessus du titre)", "Ex : Livraison Express")}
        {textField("title", "Titre principal *", "Ex : Faites-vous livrer en un éclair !")}
      </div>
      <div>
        <label htmlFor="home-delivery-text" className={labelClass}>Texte descriptif</label>
        <textarea
          id="home-delivery-text"
          rows={3}
          maxLength={L.text + 50}
          placeholder="Ex : Vos plats préférés livrés chez vous, encore chauds."
          className={`${inputClass} resize-y ${errors.text ? errorInput : ""}`}
          value={draft.text}
          disabled={disabled}
          onChange={(e) => set({ text: e.target.value })}
        />
        <p className="text-xs text-muted mt-1 text-right">{draft.text.trim().length} / {L.text}</p>
        <FieldError message={errors.text} />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {textField("timeNote", "Indication de délai", "Ex : Livraison en 30 minutes", "Laissez vide pour n'afficher aucun délai.")}
        {textField("areaNote", "Zone desservie", "Ex : Tout Djibouti-Ville")}
        {textField("footnote", "Mention sous les boutons", "Ex : Disponible 7j/7 de 10:00 à 23:00")}
      </div>

      {/* Numéros d'appel */}
      <div className="space-y-3">
        <p className={`${labelClass} flex items-center gap-2`}>
          <PhoneCall className="w-4 h-4 text-muted" /> Boutons d&apos;appel (livreurs)
        </p>
        {draft.calls.length === 0 && <p className="text-xs text-muted">Aucun bouton d&apos;appel affiché.</p>}
        {draft.calls.map((c, i) => (
          <div key={c.id}>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <input
                type="text"
                aria-label={`Texte du bouton d'appel ${i + 1}`}
                maxLength={L.label + 10}
                placeholder="Texte (ex : Appeler le livreur)"
                className={`${inputClass} sm:w-2/5 sm:shrink-0 ${errors[`${c.id}-label`] ? errorInput : ""}`}
                value={c.label}
                disabled={disabled}
                onChange={(e) => set({ calls: draft.calls.map((x) => (x.id === c.id ? { ...x, label: e.target.value } : x)) })}
              />
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <input
                  type="tel"
                  inputMode="tel"
                  aria-label={`Numéro d'appel ${i + 1}`}
                  aria-invalid={errors[c.id] ? true : undefined}
                  maxLength={24}
                  placeholder={phonePlaceholder}
                  className={`${inputClass} flex-1 min-w-0 ${errors[c.id] ? errorInput : ""}`}
                  value={c.number}
                  disabled={disabled}
                  onChange={(e) => set({ calls: draft.calls.map((x) => (x.id === c.id ? { ...x, number: e.target.value } : x)) })}
                />
                <button
                  type="button"
                  onClick={() => set({ calls: draft.calls.filter((x) => x.id !== c.id) })}
                  disabled={disabled}
                  className={removeButtonClass}
                  aria-label={`Supprimer le bouton d'appel ${i + 1}`}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <FieldError message={errors[c.id] || errors[`${c.id}-label`]} />
          </div>
        ))}
        <button
          type="button"
          onClick={() =>
            set({ calls: [...draft.calls, { id: generateUUID(), label: "Appeler le livreur", number: "" }] })
          }
          disabled={disabled || draft.calls.length >= L.calls}
          className={addButtonClass}
        >
          <Plus className="w-4 h-4" /> Ajouter un numéro d&apos;appel
        </button>
        <FieldError message={errors._calls} />
      </div>

      {/* Contacts WhatsApp */}
      <div className="space-y-3">
        <p className={`${labelClass} flex items-center gap-2`}>
          <MessageCircle className="w-4 h-4 text-muted" /> Contacts WhatsApp
        </p>
        {draft.whatsapps.length === 0 && <p className="text-xs text-muted">Aucun bouton WhatsApp affiché.</p>}
        {draft.whatsapps.map((w, i) => {
          const update = (patch: Partial<typeof w>) =>
            set({ whatsapps: draft.whatsapps.map((x) => (x.id === w.id ? { ...x, ...patch } : x)) });
          return (
            <div key={w.id} className="rounded-2xl border border-border p-4 space-y-3 bg-surface">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-foreground">WhatsApp {i + 1}</p>
                <button
                  type="button"
                  onClick={() => set({ whatsapps: draft.whatsapps.filter((x) => x.id !== w.id) })}
                  disabled={disabled}
                  className={removeButtonClass}
                  aria-label={`Supprimer le contact WhatsApp ${i + 1}`}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={smallLabel} htmlFor={`${w.id}-label`}>Petit texte</label>
                  <input
                    id={`${w.id}-label`}
                    type="text"
                    maxLength={L.label + 10}
                    placeholder="Ex : Commander via"
                    className={`${inputClass} ${errors[`${w.id}-label`] ? errorInput : ""}`}
                    value={w.label}
                    disabled={disabled}
                    onChange={(e) => update({ label: e.target.value })}
                  />
                  <FieldError message={errors[`${w.id}-label`]} />
                </div>
                <div>
                  <label className={smallLabel} htmlFor={`${w.id}-name`}>Texte du bouton</label>
                  <input
                    id={`${w.id}-name`}
                    type="text"
                    maxLength={L.label + 10}
                    placeholder="Ex : WhatsApp"
                    className={`${inputClass} ${errors[`${w.id}-name`] ? errorInput : ""}`}
                    value={w.name}
                    disabled={disabled}
                    onChange={(e) => update({ name: e.target.value })}
                  />
                  <FieldError message={errors[`${w.id}-name`]} />
                </div>
                <div>
                  <label className={smallLabel} htmlFor={`${w.id}-number`}>Numéro WhatsApp *</label>
                  <input
                    id={`${w.id}-number`}
                    type="tel"
                    inputMode="tel"
                    maxLength={24}
                    aria-invalid={errors[w.id] ? true : undefined}
                    placeholder={phonePlaceholder}
                    className={`${inputClass} ${errors[w.id] ? errorInput : ""}`}
                    value={w.number}
                    disabled={disabled}
                    onChange={(e) => update({ number: e.target.value })}
                  />
                  <FieldError message={errors[w.id]} />
                </div>
              </div>
              <div>
                <label className={smallLabel} htmlFor={`${w.id}-message`}>Message pré-rempli (facultatif)</label>
                <textarea
                  id={`${w.id}-message`}
                  rows={2}
                  maxLength={L.message + 50}
                  placeholder="Ex : Bonjour ! Je souhaite passer une commande en livraison."
                  className={`${inputClass} resize-y ${errors[`${w.id}-message`] ? errorInput : ""}`}
                  value={w.message}
                  disabled={disabled}
                  onChange={(e) => update({ message: e.target.value })}
                />
                <FieldError message={errors[`${w.id}-message`]} />
              </div>
            </div>
          );
        })}
        <button
          type="button"
          onClick={() =>
            set({
              whatsapps: [
                ...draft.whatsapps,
                { id: generateUUID(), label: "Commander via", name: "WhatsApp", number: "", message: "" },
              ],
            })
          }
          disabled={disabled || draft.whatsapps.length >= L.whatsapps}
          className={addButtonClass}
        >
          <Plus className="w-4 h-4" /> Ajouter un contact WhatsApp
        </button>
        <FieldError message={errors._whatsapps} />
      </div>

      {/* Autres boutons (liens) */}
      <div className="space-y-3">
        <p className={`${labelClass} flex items-center gap-2`}>
          <Link2 className="w-4 h-4 text-muted" /> Autres boutons (liens)
        </p>
        {draft.links.length === 0 && (
          <p className="text-xs text-muted">
            Facultatif : par exemple « Voir le menu » vers #menu, ou un lien vers une autre page.
          </p>
        )}
        {draft.links.map((l, i) => (
          <div key={l.id}>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <input
                type="text"
                aria-label={`Texte du bouton ${i + 1}`}
                maxLength={L.label + 10}
                placeholder="Texte (ex : Voir le menu)"
                className={`${inputClass} sm:w-2/5 sm:shrink-0 ${errors[`${l.id}-label`] ? errorInput : ""}`}
                value={l.label}
                disabled={disabled}
                onChange={(e) => set({ links: draft.links.map((x) => (x.id === l.id ? { ...x, label: e.target.value } : x)) })}
              />
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <input
                  type="text"
                  inputMode="url"
                  aria-label={`Lien du bouton ${i + 1}`}
                  maxLength={L.url}
                  placeholder="https://…  ou  #menu"
                  className={`${inputClass} flex-1 min-w-0 ${errors[l.id] ? errorInput : ""}`}
                  value={l.url}
                  disabled={disabled}
                  onChange={(e) => set({ links: draft.links.map((x) => (x.id === l.id ? { ...x, url: e.target.value } : x)) })}
                />
                <button
                  type="button"
                  onClick={() => set({ links: draft.links.filter((x) => x.id !== l.id) })}
                  disabled={disabled}
                  className={removeButtonClass}
                  aria-label={`Supprimer le bouton ${i + 1}`}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <FieldError message={errors[`${l.id}-label`] || errors[l.id]} />
          </div>
        ))}
        <button
          type="button"
          onClick={() => set({ links: [...draft.links, { id: generateUUID(), label: "", url: "" }] })}
          disabled={disabled || draft.links.length >= L.links}
          className={addButtonClass}
        >
          <Plus className="w-4 h-4" /> Ajouter un bouton
        </button>
        <FieldError message={errors._links} />
      </div>

      <p className="text-xs text-muted">
        Numéros de {phoneCountry.name.fr} (+{phoneCountry.dial}), pays défini dans l&apos;onglet Général. Sur le site, un
        bouton d&apos;appel compose le numéro ; un bouton WhatsApp ouvre la discussion avec le numéro indiqué.
      </p>
    </section>
  );
}
