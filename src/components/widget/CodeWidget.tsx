import { useEffect, useId, useState } from "react";
import { boutonAlertePlein, boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { formatDate } from "@/lib/affichage";
import { codesWidget, type ConfigWidget } from "@/lib/widget";
import type { SuiviWidget } from "@/lib/widgetService";
import { GroupeWidget } from "./EditeursWidget";

const euros = (centimes: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: centimes % 100 === 0 ? 0 : 2 }).format(centimes / 100).replace(/ | /g, " ");

/** Bloc de code avec son bouton « Copier ». */
export function BlocCode({ libelle, code }: { libelle: string; code: string }) {
  const id = useId();
  const [copie, setCopie] = useState<"ok" | "erreur" | null>(null);
  useEffect(() => {
    if (!copie) return;
    const minuteur = window.setTimeout(() => setCopie(null), 2500);
    return () => window.clearTimeout(minuteur);
  }, [copie]);

  async function copier() {
    try {
      await navigator.clipboard.writeText(code);
      setCopie("ok");
    } catch {
      setCopie("erreur");
    }
  }

  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <span id={id} className="text-small font-semibold text-ink">
          {libelle}
        </span>
        <button type="button" onClick={copier} aria-describedby={id} className={cx(boutonSecondaire, "h-9 px-4 text-small")}>
          {copie === "ok" ? "Copié" : "Copier"}
        </button>
      </div>
      <pre
        aria-labelledby={id}
        tabIndex={0}
        className={cx(
          "whitespace-pre-wrap break-all rounded-md bg-[#2A1A24] p-3 font-mono text-[12.5px] leading-relaxed text-[#F6EEF1]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
        )}
      >
        {code}
      </pre>
      <p aria-live="polite" className="min-h-[1em] text-small text-sauge">
        {copie === "ok" ? "Code copié : collez-le sur votre site." : copie === "erreur" ? "Copie impossible : sélectionnez le code et copiez-le." : ""}
      </p>
    </div>
  );
}

const OU_COLLER: Array<{ site: string; comment: string }> = [
  { site: "WordPress", comment: "ajoutez un bloc « HTML personnalisé » à la page, puis collez le code." },
  { site: "Wix", comment: "ajoutez un élément « Intégrer du code » (HTML), puis collez le code." },
  { site: "Squarespace", comment: "ajoutez un bloc « Code », puis collez le code." },
  { site: "Shopify", comment: "ajoutez une section « HTML personnalisé » (ou « Liquid personnalisé »), puis collez le code." },
  { site: "Site fait main", comment: "collez le code à l'endroit voulu de la page." },
];

export function CodeWidget({
  origine,
  cle,
  config,
  nonEnregistre,
  suivi,
  onNouvelleCle,
  changementCle,
}: {
  origine: string;
  cle: string;
  config: ConfigWidget;
  /** Des réglages ne sont pas encore enregistrés. */
  nonEnregistre: boolean;
  suivi: SuiviWidget;
  onNouvelleCle: () => void;
  changementCle: boolean;
}) {
  const codes = codesWidget(origine, cle, config);
  const [confirmer, setConfirmer] = useState(false);
  const mode = config.integration.mode;

  return (
    <div className="grid gap-8">
      <GroupeWidget
        titre="Votre code"
        description={
          mode === "integre"
            ? "Collez-le là où le parcours de réservation doit apparaître."
            : mode === "bouton"
              ? "Collez-le là où le bouton doit apparaître."
              : "Collez-le une fois, sur chaque page (ou dans le pied de page commun) : le bouton reste dans un coin de l'écran."
        }
      >
        {nonEnregistre && (
          <p role="status" className="rounded-md bg-prune-soft p-3 text-small text-ink">
            Vous avez des modifications non enregistrées : enregistrez-les pour qu'elles s'affichent sur votre site.
          </p>
        )}
        <BlocCode libelle="Code à coller sur votre site" code={codes.principal} />
        <div className="rounded-md bg-surface p-4">
          <p className="text-small font-semibold text-ink">Où le coller</p>
          <ul className="mt-2 grid gap-1.5 text-small text-ink-muted">
            {OU_COLLER.map((o) => (
              <li key={o.site}>
                <span className="font-semibold text-ink">{o.site}</span> : {o.comment}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-small text-ink-muted">
            Les prestations, horaires, couleurs et textes se mettent à jour seuls : inutile de recoller le code après un changement, sauf pour le mode et
            le bouton.
          </p>
        </div>
      </GroupeWidget>

      <GroupeWidget titre="Autres façons de l'ajouter">
        <details className="group rounded-md border border-line">
          <summary className="cursor-pointer px-4 py-3 font-semibold text-ink">Depuis vos propres liens et boutons</summary>
          <div className="grid gap-3 border-t border-line p-4">
            <p className="text-small text-ink-muted">
              Un lien « Réserver » de votre menu ouvre la réservation dans une fenêtre, sans quitter votre site. Gardez votre texte et votre style : seul
              l'attribut <code className="font-mono text-ink">data-prestia-ouvrir</code> compte.
            </p>
            <BlocCode libelle="Lien" code={codes.lien} />
          </div>
        </details>
        <details className="group rounded-md border border-line">
          <summary className="cursor-pointer px-4 py-3 font-semibold text-ink">Sans script (cadre simple)</summary>
          <div className="grid gap-3 border-t border-line p-4">
            <p className="text-small text-ink-muted">
              Pour les sites qui refusent les scripts. La hauteur est fixe : ajustez la valeur 900px si besoin.
            </p>
            <BlocCode libelle="Cadre" code={codes.iframe} />
          </div>
        </details>
        <details className="group rounded-md border border-line">
          <summary className="cursor-pointer px-4 py-3 font-semibold text-ink">Lien direct</summary>
          <div className="grid gap-3 border-t border-line p-4">
            <p className="text-small text-ink-muted">Pour Instagram, Google, un e-mail ou un QR code : le widget en pleine page.</p>
            <BlocCode libelle="Adresse" code={codes.direct} />
          </div>
        </details>
        <details className="group rounded-md border border-line">
          <summary className="cursor-pointer px-4 py-3 font-semibold text-ink">Suivre les réservations dans vos statistiques</summary>
          <div className="grid gap-3 border-t border-line p-4">
            <p className="text-small text-ink-muted">
              Après chaque réservation, le widget prévient votre site. Pour Google Analytics, par exemple :
            </p>
            <BlocCode
              libelle="Script"
              code={`<script>\n  window.addEventListener("prestia:reservation", function (e) {\n    // e.detail : prestation, debut, fin, prixCentimes\n    if (window.gtag) gtag("event", "reservation", { value: e.detail.prixCentimes / 100, currency: "EUR" });\n  });\n</script>`}
            />
          </div>
        </details>
      </GroupeWidget>

      <GroupeWidget titre="Réservations par le widget">
        <dl className="grid grid-cols-2 gap-2">
          <Chiffre libelle="30 derniers jours" valeur={String(suivi.jours30)} />
          <Chiffre libelle="Montant, 30 jours" valeur={euros(suivi.montant30)} />
          <Chiffre libelle="Depuis le début" valeur={String(suivi.total)} />
          <Chiffre libelle="La dernière" valeur={suivi.derniere ? formatDate(suivi.derniere) : "Aucune"} />
        </dl>
        {suivi.sites.length > 0 && (
          <div>
            <p className="text-small font-semibold text-ink">Depuis</p>
            <ul className="mt-1 grid gap-1 text-small text-ink-muted">
              {suivi.sites.map((s) => (
                <li key={s.site} className="flex justify-between gap-3">
                  <span className="truncate">{s.site}</span>
                  <span className="tabular-nums">
                    {s.reservations} réservation{s.reservations > 1 ? "s" : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </GroupeWidget>

      <GroupeWidget titre="Changer de clé" description="Si votre widget apparaît sur un site qui n'est pas le vôtre : l'ancien code cesse aussitôt de fonctionner.">
        {confirmer ? (
          <div className="grid gap-3 rounded-md border border-alerte/40 p-4">
            <p className="text-small text-ink">Le code déjà installé sur votre site cessera de fonctionner : il faudra coller le nouveau.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={cx(boutonAlertePlein, "h-10 text-small")} disabled={changementCle} onClick={onNouvelleCle}>
                {changementCle ? "Changement…" : "Changer de clé"}
              </button>
              <button type="button" className={cx(boutonSecondaire, "h-10 text-small")} onClick={() => setConfirmer(false)}>
                Annuler
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className={cx(boutonSecondaire, "h-10 justify-self-start text-small")} onClick={() => setConfirmer(true)}>
            Changer de clé
          </button>
        )}
      </GroupeWidget>
    </div>
  );
}

function Chiffre({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <div className="rounded-md bg-surface p-3">
      <dt className="text-small text-ink-muted">{libelle}</dt>
      <dd className="font-display text-title-2 tabular-nums text-ink">{valeur}</dd>
    </div>
  );
}
