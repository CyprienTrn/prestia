import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cx } from "@/components/espace/EspaceUI";
import { estCouleur } from "@/lib/studio";

/** Contrôles compacts du Studio : curseur, couleur, groupe repliable. */

export function Curseur({
  libelle,
  valeur,
  min,
  max,
  pas = 1,
  unite = "",
  onChange,
  format,
}: {
  libelle: string;
  valeur: number;
  min: number;
  max: number;
  pas?: number;
  unite?: string;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  const id = useId();
  return (
    <div className="grid gap-1">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-small font-semibold text-ink">
          {libelle}
        </label>
        <span className="text-small tabular-nums text-ink-muted">{format ? format(valeur) : `${Math.round(valeur * 100) / 100}${unite}`}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={pas}
        value={valeur}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-6 w-full cursor-pointer accent-prune"
      />
    </div>
  );
}

export function Couleur({ libelle, valeur, onChange, palette }: { libelle: string; valeur: string; onChange: (c: string) => void; palette: string[] }) {
  const id = useId();
  const [saisie, setSaisie] = useState(valeur);
  useEffect(() => setSaisie(valeur), [valeur]);
  const nuancier = [...new Set(palette.map((c) => c.toUpperCase()))];
  return (
    <fieldset className="grid gap-2">
      <legend className="text-small font-semibold text-ink">{libelle}</legend>
      <div role="radiogroup" aria-label={libelle} className="flex flex-wrap items-center gap-1.5">
        {nuancier.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={valeur.toUpperCase() === c}
            aria-label={c}
            onClick={() => onChange(c)}
            className={cx("size-7 rounded-full border border-line", valeur.toUpperCase() === c && "ring-2 ring-ink ring-offset-2")}
            style={{ backgroundColor: c }}
          />
        ))}
        <label className="relative flex size-7 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-ink-muted" title="Couleur sur mesure">
          <span className="sr-only">Couleur sur mesure pour {libelle.toLowerCase()}</span>
          <span aria-hidden="true" className="leading-none text-ink-muted">
            +
          </span>
          <input type="color" value={valeur} onChange={(e) => onChange(e.target.value.toUpperCase())} className="absolute inset-0 cursor-pointer opacity-0" />
        </label>
        <input
          id={id}
          aria-label={`Code de la couleur : ${libelle.toLowerCase()}`}
          value={saisie}
          maxLength={7}
          spellCheck={false}
          onChange={(e) => {
            const v = `#${e.target.value.replace(/#/g, "").trim()}`;
            setSaisie(v);
            if (estCouleur(v)) onChange(v.toUpperCase());
          }}
          className="h-8 w-24 rounded-sm border border-line bg-raised px-2 font-mono text-small uppercase text-ink focus:border-prune focus:outline-none"
        />
      </div>
    </fieldset>
  );
}

/** Groupe de réglages, replié ou ouvert. */
export function Groupe({ titre, children, ouvert = true }: { titre: string; children: ReactNode; ouvert?: boolean }) {
  return (
    <details open={ouvert} className="group border-t border-line pt-4 first:border-t-0 first:pt-0">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 pb-3 font-display text-title-2 text-ink marker:hidden">
        {titre}
        <span aria-hidden="true" className="text-body text-ink-muted transition-transform group-open:rotate-180">
          ⌄
        </span>
      </summary>
      <div className="grid gap-4 pb-4">{children}</div>
    </details>
  );
}

/** Choix exclusif compact en pastilles. */
export function Choix<T extends string | number>({
  libelle,
  options,
  valeur,
  onChange,
}: {
  libelle: string;
  options: ReadonlyArray<{ valeur: T; libelle: string }>;
  valeur: T;
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <span id={id} className="text-small font-semibold text-ink">
        {libelle}
      </span>
      <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={String(o.valeur)}
            type="button"
            role="radio"
            aria-checked={o.valeur === valeur}
            onClick={() => onChange(o.valeur)}
            className={cx(
              "h-9 rounded-full border px-3 text-small transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
              o.valeur === valeur ? "border-prune bg-prune-soft font-semibold text-prune" : "border-line bg-raised text-ink hover:border-ink-muted",
            )}
          >
            {o.libelle}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Historique (annuler, rétablir)                                      */
/* ------------------------------------------------------------------ */

const LIMITE = 80;

/**
 * Historique d'une valeur. Les modifications d'une même série (même clé : un déplacement à la souris,
 * un curseur qu'on fait glisser) ne comptent que pour une étape.
 */
export function useHistorique<T>(initial: T) {
  const [etat, setEtat] = useState<{ passe: T[]; present: T; futur: T[] }>({ passe: [], present: initial, futur: [] });
  const derniereCle = useRef<{ cle: string; quand: number } | null>(null);

  const modifier = useCallback((suivant: T, cle?: string) => {
    const maintenant = Date.now();
    const fusion = !!cle && derniereCle.current?.cle === cle && maintenant - derniereCle.current.quand < 1500;
    derniereCle.current = cle ? { cle, quand: maintenant } : null;
    setEtat((e) => (fusion ? { ...e, present: suivant, futur: [] } : { passe: [...e.passe, e.present].slice(-LIMITE), present: suivant, futur: [] }));
  }, []);

  const annuler = useCallback(() => {
    derniereCle.current = null;
    setEtat((e) => (e.passe.length ? { passe: e.passe.slice(0, -1), present: e.passe[e.passe.length - 1], futur: [e.present, ...e.futur] } : e));
  }, []);

  const refaire = useCallback(() => {
    derniereCle.current = null;
    setEtat((e) => (e.futur.length ? { passe: [...e.passe, e.present], present: e.futur[0], futur: e.futur.slice(1) } : e));
  }, []);

  /** Repart d'une nouvelle valeur (nouveau modèle) ; l'ancienne reste récupérable avec « Annuler ». */
  const remplacer = useCallback((suivant: T) => {
    derniereCle.current = null;
    setEtat((e) => ({ passe: [...e.passe, e.present].slice(-LIMITE), present: suivant, futur: [] }));
  }, []);

  return { present: etat.present, modifier, annuler, refaire, remplacer, peutAnnuler: etat.passe.length > 0, peutRefaire: etat.futur.length > 0 };
}
