"use client";

import { useRef, useState } from "react";
import { SETTINGS_SECTIONS, SettingsSectionId, SettingsSectionProps } from "./settingsSections";

/** Page Administration → Paramètres : onglets horizontaux + section active. */
export function SettingsTab(props: SettingsSectionProps) {
  const [activeId, setActiveId] = useState<SettingsSectionId>("general");
  // Sections déjà ouvertes : gardées montées (masquées) pour ne pas perdre une saisie en cours
  const [visited, setVisited] = useState<SettingsSectionId[]>(["general"]);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const select = (id: SettingsSectionId) => {
    setActiveId(id);
    setVisited((prev) => (prev.includes(id) ? prev : [...prev, id]));
    tabRefs.current[id]?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  };

  // Navigation au clavier (flèches gauche/droite, Début, Fin)
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const index = SETTINGS_SECTIONS.findIndex((s) => s.id === activeId);
    let next = -1;
    if (e.key === "ArrowRight") next = (index + 1) % SETTINGS_SECTIONS.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + SETTINGS_SECTIONS.length) % SETTINGS_SECTIONS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = SETTINGS_SECTIONS.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const id = SETTINGS_SECTIONS[next].id;
    select(id);
    tabRefs.current[id]?.focus();
  };

  return (
    <div className="bg-surface rounded-2xl border border-border shadow-xs p-4 sm:p-6 lg:p-8 animate-in fade-in duration-200">
      {/* Onglets horizontaux (défilement horizontal sur mobile) */}
      <div
        role="tablist"
        aria-label="Sections des paramètres"
        onKeyDown={handleKeyDown}
        className="flex items-end gap-1 sm:gap-2 overflow-x-auto no-scrollbar border-b border-border -mx-4 px-4 sm:mx-0 sm:px-0"
      >
        {SETTINGS_SECTIONS.map((section) => {
          const isActive = section.id === activeId;
          return (
            <button
              key={section.id}
              ref={(el) => {
                tabRefs.current[section.id] = el;
              }}
              type="button"
              role="tab"
              id={`settings-tab-${section.id}`}
              aria-selected={isActive}
              aria-controls={`settings-panel-${section.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => select(section.id)}
              className={`relative shrink-0 whitespace-nowrap px-3 sm:px-4 py-3 text-sm sm:text-[15px] transition-colors ${
                isActive
                  ? "text-emerald-700 dark:text-emerald-500 font-semibold"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {section.label}
              <span
                className={`absolute left-0 right-0 -bottom-px h-0.5 rounded-full transition-colors ${
                  isActive ? "bg-emerald-700 dark:bg-emerald-500" : "bg-transparent"
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Contenu des sections */}
      {SETTINGS_SECTIONS.map((section) => {
        if (!visited.includes(section.id)) return null;
        const Section = section.component;
        return (
          <div
            key={section.id}
            role="tabpanel"
            id={`settings-panel-${section.id}`}
            aria-labelledby={`settings-tab-${section.id}`}
            hidden={section.id !== activeId}
            className="pt-6 sm:pt-8"
          >
            {Section && <Section {...props} />}
          </div>
        );
      })}
    </div>
  );
}
