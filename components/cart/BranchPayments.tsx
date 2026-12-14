"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, CreditCard, Info, QrCode } from "lucide-react";
import { PaymentMethod, copyText } from "@/lib/payments";
import { useI18n } from "@/lib/i18n/useI18n";

/** Grille des méthodes de paiement de LA branche du panier (configurées dans Administration → Paiements). */
export function BranchPaymentGrid({
  methods,
  selectedId,
  onSelect,
}: {
  methods: PaymentMethod[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5 pt-1">
      {methods.map((method) => {
        const isSelected = selectedId === method.id;
        return (
          <button
            key={method.id}
            type="button"
            onClick={() => onSelect(method.id)}
            aria-pressed={isSelected}
            className={`p-3 rounded-2xl border-2 text-left transition-all flex items-center gap-2.5 min-h-[72px] relative cursor-pointer group ${
              isSelected
                ? "border-primary-600 bg-primary-50/80 dark:bg-primary-950/50 shadow-md ring-2 ring-primary-500/20"
                : "border-border bg-surface hover:bg-surface-hover hover:border-primary-500/40"
            }`}
          >
            <span className="w-10 h-10 shrink-0 rounded-xl bg-white border border-border flex items-center justify-center overflow-hidden">
              {method.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={method.logoUrl} alt="" className="w-full h-full object-contain p-0.5" loading="lazy" />
              ) : (
                <CreditCard className="w-5 h-5 text-muted" />
              )}
            </span>
            <span
              className={`font-black text-sm leading-tight break-words min-w-0 flex-1 ${
                isSelected ? "text-primary-600" : "text-foreground"
              }`}
            >
              {method.name}
            </span>
            <span
              className={`absolute top-2 right-2 w-4 h-4 rounded-full flex items-center justify-center border transition-colors ${
                isSelected
                  ? "bg-primary-600 border-primary-600 text-on-primary"
                  : "border-border bg-surface group-hover:border-primary-400"
              }`}
            >
              {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Conteneur qui défile (le panier) autour d'un élément ; à défaut, la page. */
function findScrollParent(el: HTMLElement): HTMLElement | null {
  let node = el.parentElement;
  while (node) {
    const { overflowY } = window.getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) return node;
    node = node.parentElement;
  }
  return null;
}

/**
 * V5.14 : amène la carte d'informations de paiement entièrement à l'écran (QR code, code marchand,
 * bouton Copier, consignes), sans défilement inutile : rien ne bouge si elle est déjà visible.
 * Si elle est plus haute que l'écran, son haut est aligné en haut (le QR et le code restent visibles).
 */
function scrollCardIntoView(card: HTMLElement) {
  const margin = 16;
  const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const container = findScrollParent(card);
  const rect = card.getBoundingClientRect();
  // Position réelle, même pendant l'animation d'apparition (zoom autour du centre)
  const height = card.offsetHeight;
  const center = rect.top + rect.height / 2;
  const top = center - height / 2;
  const bottom = top + height;

  const viewTop = container ? container.getBoundingClientRect().top : 0;
  const viewBottom = container
    ? container.getBoundingClientRect().top + container.clientHeight
    : window.innerHeight;
  const viewHeight = viewBottom - viewTop;

  let delta = 0;
  if (height + margin * 2 > viewHeight) {
    delta = top - (viewTop + margin); // trop haute : on aligne son haut
  } else if (bottom > viewBottom - margin) {
    delta = bottom - (viewBottom - margin); // dépasse en bas : juste assez pour tout voir
  } else if (top < viewTop + margin) {
    delta = top - (viewTop + margin); // cachée en haut
  }
  if (Math.abs(delta) < 2) return;

  const behavior: ScrollBehavior = smooth ? "smooth" : "auto";
  if (container) container.scrollBy({ top: delta, behavior });
  else window.scrollBy({ top: delta, behavior });
}

/** Carte affichée quand le client choisit une méthode : QR code, code marchand copiable, consignes. */
export function PaymentMethodCard({
  method,
  scrollSignal = 0,
}: {
  method: PaymentMethod;
  /** Incrémenté à chaque choix d'une méthode par le client : la carte vient alors se placer à l'écran. */
  scrollSignal?: number;
}) {
  const { t } = useI18n();
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // Défilement automatique après le choix de la méthode (attend la mise en page, puis l'image du QR)
  useEffect(() => {
    if (!scrollSignal) return;
    const card = cardRef.current;
    if (!card) return;
    let cancelled = false;
    const run = () => {
      if (!cancelled && cardRef.current) scrollCardIntoView(cardRef.current);
    };
    const frame = requestAnimationFrame(() => requestAnimationFrame(run));
    // Les images (QR, logo) peuvent changer la hauteur une fois chargées : nouveau réglage, une seule fois
    const pending = Array.from(card.querySelectorAll("img")).filter((img) => !img.complete);
    const started = Date.now();
    const onLoad = () => {
      if (Date.now() - started < 2500) run();
    };
    pending.forEach((img) => img.addEventListener("load", onLoad, { once: true }));
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      pending.forEach((img) => img.removeEventListener("load", onLoad));
    };
  }, [scrollSignal]);

  const handleCopy = async () => {
    const ok = await copyText(method.merchantCode);
    setCopyState(ok ? "copied" : "failed");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopyState("idle"), ok ? 2000 : 4000);
  };

  const isCash = method.type === "cash_on_delivery";

  return (
    <div
      ref={cardRef}
      className="rounded-2xl border-2 border-primary-500/40 bg-surface p-4 space-y-4 animate-in fade-in zoom-in-95 duration-200"
    >
      <div className="flex items-center gap-3">
        {method.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={method.logoUrl}
            alt=""
            className="w-11 h-11 rounded-xl object-contain bg-white border border-border p-0.5 shrink-0"
          />
        )}
        <p className="font-black text-base text-foreground leading-tight min-w-0 break-words">{method.name}</p>
      </div>

      {method.qrCodeUrl && (
        <div className="flex flex-col items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={method.qrCodeUrl}
            alt={t.cart.qrAlt(method.name)}
            className="w-48 h-48 sm:w-56 sm:h-56 object-contain rounded-xl bg-white border border-border p-2"
          />
          <p className="text-[11px] text-muted flex items-center gap-1 text-center">
            <QrCode className="w-3.5 h-3.5 shrink-0" />
            {t.cart.scanQr}
          </p>
        </div>
      )}

      {method.merchantCode && (
        <div className="space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">{t.cart.merchantCode}</p>
          <button
            type="button"
            onClick={() => void handleCopy()}
            title={t.cart.copyCode}
            aria-label={`${t.cart.copyCode} : ${method.merchantCode}`}
            className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border-2 border-dashed transition-colors cursor-pointer ${
              copyState === "copied"
                ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40"
                : "border-primary-500/50 bg-primary-50/50 dark:bg-primary-950/30 hover:bg-primary-50 dark:hover:bg-primary-950/50"
            }`}
          >
            <span className="font-mono font-black text-lg sm:text-xl tracking-wider text-foreground break-all text-left select-all">
              {method.merchantCode}
            </span>
            <span
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
                copyState === "copied" ? "bg-emerald-600 text-white" : "bg-primary-600 text-on-primary"
              }`}
            >
              {copyState === "copied" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copyState === "copied" ? t.cart.copied : t.cart.copy}
            </span>
          </button>
          <p aria-live="polite" className="text-[11px]">
            {copyState === "copied" && <span className="sr-only">{t.cart.copied}</span>}
            {copyState === "failed" && <span className="text-red-600 dark:text-red-400">{t.cart.copyFailed}</span>}
          </p>
        </div>
      )}

      <p className="text-xs text-foreground flex items-start gap-2 bg-surface-hover/60 rounded-xl p-3">
        <Info className="w-4 h-4 shrink-0 text-primary-600 mt-0.5" />
        <span>{isCash && !method.merchantCode ? t.cart.payOnDelivery : t.cart.payInstruction}</span>
      </p>

      {method.instructions && (
        <div className="text-xs">
          <p className="font-bold text-muted mb-1">{t.cart.restaurantNote}</p>
          <p className="text-foreground whitespace-pre-line break-words">{method.instructions}</p>
        </div>
      )}
    </div>
  );
}
