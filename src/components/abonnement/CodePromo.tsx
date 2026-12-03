import { useId, useState } from "react";
import { Icone, boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import type { Periode } from "@/lib/abonnement";
import { MOTIFS_CODE, euros, libelleRemise, normaliserCode, type CodeEvalue } from "@/lib/paiement";

const IconeEtiquette = () => (
  <Icone taille={18}>
    <path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z" />
    <circle cx="7.5" cy="7.5" r="1" />
  </Icone>
);

/**
 * Saisie d'un code promo dans le récapitulatif. Le code est évalué par la base (aperçu de la commande) :
 * ce composant affiche seulement le résultat.
 */
export function CodePromo({
  applique,
  evaluation,
  verification,
  erreur,
  periode,
  onAppliquer,
  onRetirer,
}: {
  /** Code envoyé pour évaluation (null : aucun). */
  applique: string | null;
  evaluation: CodeEvalue | null;
  verification: boolean;
  /** Erreur de l'aperçu (trop d'essais…). */
  erreur: string | null;
  periode: Periode;
  onAppliquer: (code: string) => void;
  onRetirer: () => void;
}) {
  const id = useId();
  const [ouvert, setOuvert] = useState(!!applique);
  const [saisie, setSaisie] = useState(applique ?? "");

  if (evaluation?.valide && applique) {
    return (
      <div className="flex items-start gap-3 rounded-md bg-prune-soft px-3 py-2.5 text-prune">
        <span className="mt-0.5 flex-none">
          <IconeEtiquette />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            {evaluation.code}
            {evaluation.libelle && <span className="font-normal"> · {evaluation.libelle}</span>}
          </p>
          <p className="text-small">{libelleRemise(evaluation, periode)}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSaisie("");
            onRetirer();
          }}
          className="flex-none text-small font-semibold underline-offset-2 hover:underline"
        >
          Retirer
        </button>
      </div>
    );
  }

  if (!ouvert) {
    return (
      <button type="button" onClick={() => setOuvert(true)} className="inline-flex items-center gap-2 text-small font-semibold text-prune underline-offset-2 hover:underline">
        <IconeEtiquette />
        J'ai un code promo
      </button>
    );
  }

  const message = erreur ?? (evaluation && !evaluation.valide && applique ? MOTIFS_CODE[evaluation.motif] : null);

  function appliquer() {
    const code = normaliserCode(saisie);
    if (code) onAppliquer(code);
  }

  return (
    <div>
      <label htmlFor={id} className="text-small font-semibold text-ink">
        Code promo
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id={id}
          value={saisie}
          onChange={(e) => setSaisie(normaliserCode(e.target.value))}
          // Entrée applique le code, sans valider la commande.
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              appliquer();
            }
          }}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="EX. LANCEMENT"
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? `${id}-erreur` : undefined}
          className={cx(
            "h-11 min-w-0 flex-1 rounded-md border bg-raised px-3 font-mono uppercase tracking-wider text-ink placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-prune",
            message ? "border-alerte" : "border-line",
          )}
        />
        <button type="button" onClick={appliquer} className={cx(boutonSecondaire, "flex-none")} disabled={!saisie || verification}>
          {verification ? "Vérification…" : "Appliquer"}
        </button>
      </div>
      {message && (
        <p id={`${id}-erreur`} role="alert" className="mt-1.5 text-small text-alerte">
          {message}
        </p>
      )}
    </div>
  );
}

/** Ligne de remise du récapitulatif. */
export const montantRemise = (centimes: number) => `−${euros(centimes)}`;
