import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { BoutonGestion } from "@/components/abonnement/BoutonGestion";
import { Prix } from "@/components/abonnement/Prix";
import { Badge, EtatCarte, IconeCoche, cx } from "@/components/espace/EspaceUI";
import { PageLoader } from "@/components/ui/PageLoader";
import { useTitle } from "@/hooks/useTitle";
import {
  ACCROCHES,
  GRILLE_DE_BASE,
  GROUPES_FONCTIONNALITES,
  MENTION_PRIX,
  PERIODES,
  QUESTIONS_ABONNEMENT,
  joursRestants,
  offresEnCours,
  type GrilleTarifs,
  type Periode,
  type PrixAffiche,
} from "@/lib/abonnement";
import { formatDate } from "@/lib/affichage";
import { dureeOffre, euros, prochainPrelevement } from "@/lib/paiement";
import { CLE_ABONNEMENT_STRIPE, CLE_OFFRES, monAbonnementStripe, offresAbonnement, type AbonnementStripe } from "@/lib/paiementService";
import { FORMULES, type Formule } from "@/lib/pageSignature";
import { CLE_FORMULE, maFormule, type MaFormule } from "@/lib/pageSignatureService";

/** Adresse de la page de paiement, formule et facturation déjà choisies. */
export const lienPaiement = (formule: Formule, periode: Periode) => `/espace/abonnement/paiement?formule=${formule}&periode=${periode}`;

/**
 * Page Abonnement : où en est le pro, l'offre du moment, puis un seul tableau
 * qui met côte à côte les formules, leurs prix et ce qu'elles contiennent.
 */
export function AbonnementPage() {
  useTitle("Abonnement");
  const formule = useQuery({ queryKey: CLE_FORMULE, queryFn: maFormule });
  const offres = useQuery({ queryKey: CLE_OFFRES, queryFn: offresAbonnement, staleTime: 60_000 });
  const stripe = useQuery({ queryKey: CLE_ABONNEMENT_STRIPE, queryFn: monAbonnementStripe, retry: false });

  if (formule.isLoading) return <PageLoader variant="global" pleinEcran={false} />;
  if (formule.error || !formule.data) {
    return (
      <main className="px-4 py-16 sm:px-6">
        <EtatCarte ton="alerte" titre="Votre abonnement n'a pas pu être chargé">
          {formule.error instanceof Error ? formule.error.message : "Réessayez dans un instant."}
        </EtatCarte>
      </main>
    );
  }
  return <Contenu actuelle={formule.data} grille={offres.data ?? GRILLE_DE_BASE} abonnement={stripe.data ?? null} />;
}

function Contenu({ actuelle, grille, abonnement }: { actuelle: MaFormule; grille: GrilleTarifs; abonnement: AbonnementStripe | null }) {
  const [periode, setPeriode] = useState<Periode>(actuelle.commande?.periode ?? (abonnement?.actif ? abonnement.periode : null) ?? "mensuel");
  const offres = offresEnCours(grille);

  return (
    <main className="mx-auto max-w-[1120px] px-4 py-8 sm:px-6 lg:py-10">
      <h1 className="font-display text-title-1 text-ink">Abonnement</h1>
      <p className="mt-1 text-ink-muted">Votre formule, les offres du moment, et tout ce que contient chaque formule.</p>

      <EtatAbonnement actuelle={actuelle} abonnement={abonnement} />

      {offres.length > 0 && (
        <section aria-label="Offres du moment" className="mt-6 grid gap-3">
          {offres.map((o) => (
            <BandeauOffre key={`${o.formule}-${o.periode}`} formule={o.formule} periode={o.periode} prix={o.prix} />
          ))}
        </section>
      )}

      <section aria-labelledby="titre-formules" className="mt-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="titre-formules" className="font-display text-title-2 text-ink">
              Choisir votre formule
            </h2>
            <p className="mt-1 text-small text-ink-muted">Changez de formule quand vous voulez. {MENTION_PRIX}</p>
          </div>
          <div role="radiogroup" aria-label="Facturation" className="inline-flex rounded-full bg-nude p-1">
            {PERIODES.map((p) => (
              <button
                key={p.valeur}
                type="button"
                role="radio"
                aria-checked={periode === p.valeur}
                onClick={() => setPeriode(p.valeur)}
                className={cx(
                  "inline-flex h-10 items-center gap-2 rounded-full px-5 text-small transition-colors",
                  periode === p.valeur ? "bg-raised font-semibold text-ink shadow-card" : "text-ink-muted hover:text-ink",
                )}
              >
                {p.libelle}
                {p.valeur === "annuel" && <span className="rounded-full bg-prune-soft px-2 py-0.5 text-label text-prune">2 mois offerts</span>}
              </button>
            ))}
          </div>
        </div>

        {/* En-têtes des formules : prix et action */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_280px_280px] lg:gap-0">
          <div className="hidden pr-8 lg:flex lg:flex-col lg:justify-between lg:pb-6 lg:pt-6">
            <div>
              <p className="font-display text-title-2 text-ink">Deux formules, un même outil.</p>
              <p className="mt-2 max-w-sm text-small text-ink-muted">Essentiel couvre toute la gestion de votre activité. Signature ajoute une page publique qui vous ressemble.</p>
            </div>
            <p className="text-small font-semibold text-ink-muted">
              Le détail, thème par thème <span aria-hidden="true">↓</span>
            </p>
          </div>
          <TeteFormule formule="essentiel" periode={periode} prix={grille.essentiel[periode]} actuelle={actuelle} abonnement={abonnement} />
          <TeteFormule formule="signature" periode={periode} prix={grille.signature[periode]} actuelle={actuelle} abonnement={abonnement} misEnAvant />
        </div>

        {/* Tableau de ce que contient chaque formule */}
        <table className="mt-6 w-full table-fixed border-separate border-spacing-0 text-left text-small lg:mt-0">
          <caption className="sr-only">Ce que contient chaque formule</caption>
          <colgroup>
            <col />
            <col className="w-[92px] sm:w-[128px] lg:w-[280px]" />
            <col className="w-[92px] sm:w-[128px] lg:w-[280px]" />
          </colgroup>
          <thead className="lg:sr-only">
            <tr>
              <th scope="col" className="sr-only">
                Fonctionnalité
              </th>
              <th scope="col" className="px-1 pb-2 text-center text-small font-semibold text-ink-muted">
                Essentiel
              </th>
              <th scope="col" className="px-1 pb-2 text-center text-small font-semibold text-prune">
                Signature
              </th>
            </tr>
          </thead>
          {GROUPES_FONCTIONNALITES.map((groupe) => (
            <tbody key={groupe.titre}>
              <tr>
                <th scope="colgroup" colSpan={3} className="pb-2 pt-8 text-left font-display text-title-2 font-semibold text-ink">
                  {groupe.titre}
                </th>
              </tr>
              {groupe.lignes.map((ligne) => (
                <tr key={ligne.libelle} className="group">
                  <th scope="row" className="border-t border-line py-3.5 pr-3 align-top font-normal text-ink">
                    <span className="block font-semibold">{ligne.libelle}</span>
                    {ligne.detail && <span className="mt-0.5 block text-ink-muted">{ligne.detail}</span>}
                  </th>
                  <td className="border-t border-line px-1.5 py-3.5 text-center align-top">
                    <Valeur valeur={ligne.essentiel} />
                  </td>
                  <td className="border-t border-line bg-prune-soft/40 px-1.5 py-3.5 text-center align-top">
                    <Valeur valeur={ligne.signature} />
                  </td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </section>

      <section aria-labelledby="titre-questions" className="mt-16 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-10">
        <div>
          <h2 id="titre-questions" className="font-display text-title-2 text-ink">
            Questions fréquentes
          </h2>
          <p className="mt-1 text-small text-ink-muted">Une autre question ? Écrivez-nous depuis votre compte.</p>
        </div>
        <div className="divide-y divide-line rounded-lg border border-line bg-raised">
          {QUESTIONS_ABONNEMENT.map((q) => (
            <details key={q.question} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold text-ink marker:hidden">
                {q.question}
                <span aria-hidden="true" className="text-title-2 leading-none text-prune transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="px-5 pb-5 text-ink-muted">{q.reponse}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}

/* ================================================================== */
/* Où en est le pro                                                    */
/* ================================================================== */

function EtatAbonnement({ actuelle, abonnement }: { actuelle: MaFormule; abonnement: AbonnementStripe | null }) {
  const signature = actuelle.formule === "signature";
  const commande = actuelle.commande;
  const enLigne = abonnement?.actif ? abonnement : null;
  const prochain = enLigne ? prochainPrelevement(enLigne, formatDate) : null;
  return (
    <section aria-label="Votre abonnement" className="mt-6 grid overflow-hidden rounded-lg border border-line bg-raised sm:grid-cols-3">
      <Case titre="Votre formule">
        <span className="flex items-center gap-2">
          <span className="font-display text-title-2 text-ink">{FORMULES[actuelle.formule].nom}</span>
          {signature && <Badge ton="prune">Page personnalisée</Badge>}
        </span>
      </Case>
      {enLigne ? (
        <Case titre={enLigne.arretPrevu ? "Fin de l'abonnement" : "Prochain prélèvement"}>
          <span className="block text-ink">{prochain ?? "Renouvellement automatique"}</span>
          {enLigne.paiementEnEchec && (
            <span role="alert" className="mt-1 block text-alerte">
              Le dernier prélèvement n'est pas passé : vérifiez votre carte.
            </span>
          )}
          <span className="mt-1.5 block">
            <BoutonGestion libelle={enLigne.paiementEnEchec ? "Mettre à jour ma carte" : "Gérer mon abonnement"} />
          </span>
        </Case>
      ) : (
        <Case titre="Échéance">
          <span className="block text-ink">{actuelle.jusqua ? `Jusqu'au ${formatDate(actuelle.jusqua)}` : "Sans échéance"}</span>
          {abonnement?.gerable && (
            <span className="mt-1.5 block">
              <BoutonGestion libelle="Mes factures" />
            </span>
          )}
        </Case>
      )}
      <Case titre={commande ? "Commande en cours" : signature ? "Votre page" : "Pour aller plus loin"}>
        {commande ? (
          <span className="text-ink">
            {FORMULES[commande.formule].nom}, {commande.periode === "annuel" ? "à l'année" : "au mois"}, {euros(commande.totalCentimes)} : en attente de paiement depuis le{" "}
            {formatDate(commande.createdAt)}.{" "}
            <Link to={lienPaiement(commande.formule, commande.periode)} className="font-semibold text-prune underline-offset-2 hover:underline">
              Voir ou modifier ma commande
            </Link>
          </span>
        ) : signature ? (
          <Link to="/espace/personnaliser" className="font-semibold text-prune underline-offset-2 hover:underline">
            Personnaliser ma page
          </Link>
        ) : (
          <span className="text-ink-muted">Signature rend votre page publique unique. Essayez-la dans « Personnaliser ma page ».</span>
        )}
      </Case>
    </section>
  );
}

function Case({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div className="border-line px-5 py-4 [&:not(:first-child)]:border-t sm:[&:not(:first-child)]:border-l sm:[&:not(:first-child)]:border-t-0">
      <p className="text-label uppercase tracking-[0.12em] text-ink-muted">{titre}</p>
      <div className="mt-1.5 text-small">{children}</div>
    </div>
  );
}

/* ================================================================== */
/* Offre du moment                                                     */
/* ================================================================== */

function BandeauOffre({ formule, periode, prix }: { formule: Formule; periode: Periode; prix: PrixAffiche & { offre: NonNullable<PrixAffiche["offre"]> } }) {
  const jours = joursRestants(prix.offre.fin);
  const unite = periode === "annuel" ? "par an" : "par mois";
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg bg-ink px-5 py-4 text-raised sm:px-6">
      <div className="min-w-0 flex-1">
        <p className="text-label uppercase tracking-[0.16em] text-corail">{prix.offre.libelle}</p>
        <p className="mt-1">
          <span className="font-semibold">{FORMULES[formule].nom}</span> à <span className="font-semibold">{euros(prix.prixCentimes)}</span> au lieu de{" "}
          <s className="decoration-corail decoration-2">{euros(prix.baseCentimes)}</s> {unite}, {dureeOffre(prix.offre, periode)}.
        </p>
        <p className="mt-0.5 text-small text-raised/75">
          Jusqu'au {formatDate(prix.offre.fin)}
          {jours <= 14 && ` · ${jours === 0 ? "dernier jour" : `plus que ${jours} jour${jours > 1 ? "s" : ""}`}`}
        </p>
      </div>
      <Link
        to={lienPaiement(formule, periode)}
        className="inline-flex h-11 flex-none items-center justify-center rounded-full border border-raised/30 px-5 text-small font-semibold text-raised no-underline hover:bg-raised/10"
      >
        En profiter
      </Link>
    </div>
  );
}

/* ================================================================== */
/* En-tête d'une formule : prix et action                              */
/* ================================================================== */

function TeteFormule({
  formule,
  periode,
  prix,
  actuelle,
  abonnement,
  misEnAvant,
}: {
  formule: Formule;
  periode: Periode;
  prix: PrixAffiche;
  actuelle: MaFormule;
  abonnement: AbonnementStripe | null;
  misEnAvant?: boolean;
}) {
  const nom = FORMULES[formule].nom;
  const estActuelle = actuelle.formule === formule;
  const signature = actuelle.formule === "signature";
  const mensuel = periode === "annuel" ? Math.round(prix.prixCentimes / 12) : null;
  // Abonnement Stripe en cours sur cette formule : on le gère, ou on change de facturation.
  const enLigne = abonnement?.actif && abonnement.formule === formule ? abonnement : null;
  const memeFacturation = enLigne?.periode === periode;
  const classeAction = formule === "signature"
    ? "inline-flex h-12 w-full items-center justify-center rounded-full bg-prune px-6 font-semibold text-on-prune no-underline hover:bg-prune-hover"
    : "inline-flex h-12 w-full items-center justify-center rounded-full border border-line font-semibold text-ink no-underline transition-colors hover:bg-nude";

  let action: ReactNode;
  if (enLigne && memeFacturation) {
    action = (
      <BoutonGestion
        style={formule === "signature" ? "plein" : "borde"}
        libelle={enLigne.arretPrevu ? "Reprendre mon abonnement" : "Gérer mon abonnement"}
      />
    );
  } else if (enLigne && !enLigne.arretPrevu) {
    action = (
      <Link to={lienPaiement(formule, periode)} className={classeAction}>
        {periode === "annuel" ? "Passer à l'année" : "Passer au mois"}
      </Link>
    );
  } else if (formule === "signature") {
    action =
      signature ? (
        <Link to={lienPaiement("signature", periode)} className="inline-flex h-12 w-full items-center justify-center rounded-full bg-prune px-6 font-semibold text-on-prune no-underline hover:bg-prune-hover">
          Prolonger Signature
        </Link>
      ) : actuelle.commande?.formule === "signature" ? (
        <Link to={lienPaiement("signature", actuelle.commande.periode)} className="inline-flex h-12 w-full items-center justify-center rounded-full bg-prune px-6 font-semibold text-on-prune no-underline">
          Reprendre ma commande
        </Link>
      ) : (
        <Link to={lienPaiement("signature", periode)} className="inline-flex h-12 w-full items-center justify-center rounded-full bg-prune px-6 font-semibold text-on-prune no-underline hover:bg-prune-hover">
          Passer à Signature
        </Link>
      );
  } else {
    action = (
      <Link to={lienPaiement("essentiel", periode)} className="inline-flex h-12 w-full items-center justify-center rounded-full border border-line font-semibold text-ink no-underline transition-colors hover:bg-nude">
        {estActuelle ? (actuelle.jusqua ? "Prolonger Essentiel" : "Souscrire à Essentiel") : "Choisir Essentiel"}
      </Link>
    );
  }

  return (
    <article
      aria-label={`Formule ${nom}`}
      className={cx(
        "flex flex-col rounded-lg p-6 lg:rounded-b-none",
        misEnAvant ? "bg-ink text-raised shadow-card" : "border border-line bg-raised text-ink lg:border-b-0",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-title-1">{nom}</h3>
        {estActuelle ? <Badge ton={misEnAvant ? "corail" : "prune"}>Votre formule</Badge> : misEnAvant && <Badge ton="corail">Recommandée</Badge>}
      </div>
      <p className={cx("mt-1 min-h-[36px] text-small", misEnAvant ? "text-raised/80" : "text-ink-muted")}>{ACCROCHES[formule]}</p>
      <Prix className="mt-5" prix={prix} unite={periode === "annuel" ? "par an" : "par mois"} clair={misEnAvant} />
      <p className={cx("mt-2 min-h-[36px] text-small", misEnAvant ? "text-raised/80" : "text-ink-muted")}>
        {prix.offre ? (
          <>
            <span className={cx("font-semibold", misEnAvant ? "text-corail" : "text-prune")}>{prix.offre.libelle}</span> · {dureeOffre(prix.offre, periode)}, jusqu'au{" "}
            {formatDate(prix.offre.fin)}.
          </>
        ) : mensuel ? (
          `Soit ${euros(mensuel)} par mois.`
        ) : (
          "Sans engagement."
        )}
      </p>
      <div className="mt-5">{action}</div>
    </article>
  );
}

function Valeur({ valeur }: { valeur: boolean | string }) {
  if (typeof valeur === "string") return <span className="block text-[13px] leading-snug text-ink-muted hyphens-auto sm:text-small">{valeur}</span>;
  return valeur ? (
    <span className="inline-flex text-prune">
      <IconeCoche taille={18} />
      <span className="sr-only">Inclus</span>
    </span>
  ) : (
    <span className="text-ink-muted">
      <span aria-hidden="true">—</span>
      <span className="sr-only">Non inclus</span>
    </span>
  );
}
