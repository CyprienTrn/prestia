import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CodePromo, montantRemise } from "@/components/abonnement/CodePromo";
import { Prix } from "@/components/abonnement/Prix";
import { BoutonGestion } from "@/components/abonnement/BoutonGestion";
import { ZonePaiement } from "@/components/abonnement/ZonePaiement";
import { Badge, EtatCarte, IconeCoche, boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { Champ } from "@/components/espace/Formulaire";
import { Button } from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/PageLoader";
import { useTitle } from "@/hooks/useTitle";
import { ACCROCHES, GRILLE_DE_BASE, type Periode, type PrixAffiche } from "@/lib/abonnement";
import { formatDate } from "@/lib/affichage";
import { dureeOffre, euros, libelleValidation, suiteDuPaiement, type Commande } from "@/lib/paiement";
import {
  CLE_ABONNEMENT_STRIPE,
  CLE_OFFRES,
  PaiementIndisponible,
  annulerCommande,
  apercuCommande,
  cleApercu,
  creerCommande,
  monAbonnementStripe,
  offresAbonnement,
  payerEnLigne,
} from "@/lib/paiementService";
import { FORMULES, type Formule } from "@/lib/pageSignature";
import { CLE_FORMULE, maFormule, type MaFormule } from "@/lib/pageSignatureService";

const libelleFacturation = (p: Periode) => (p === "annuel" ? "Facturation annuelle" : "Facturation mensuelle");
const facturationCourte = (p: Periode) => (p === "annuel" ? "à l'année" : "au mois");

/** Même règle que la base : formule déjà payée pour plus de 2 jours, le premier prélèvement attend sa fin. */
const DELAI_DIFFERE_MS = 2 * 86_400_000;

/** Page de paiement de l'abonnement (route /espace/abonnement/paiement?formule=…&periode=…). */
export function PaiementPage() {
  useTitle("Paiement de l'abonnement");
  const formule = useQuery({ queryKey: CLE_FORMULE, queryFn: maFormule });
  if (formule.isLoading) return <PageLoader variant="global" pleinEcran={false} />;
  if (formule.error || !formule.data) {
    return (
      <main className="px-4 py-16 sm:px-6">
        <EtatCarte ton="alerte" titre="La page de paiement n'a pas pu s'ouvrir">
          {formule.error instanceof Error ? formule.error.message : "Réessayez dans un instant."}
        </EtatCarte>
      </main>
    );
  }
  return <Paiement actuelle={formule.data} />;
}

function Paiement({ actuelle }: { actuelle: MaFormule }) {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const formule: Formule = params.get("formule") === "essentiel" ? "essentiel" : "signature";
  const periode: Periode = params.get("periode") === "annuel" ? "annuel" : "mensuel";
  const [code, setCode] = useState<string | null>(null);
  const [nomFacture, setNomFacture] = useState("");
  const [accord, setAccord] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [resultat, setResultat] = useState<Commande | null>(null);
  const [redirection, setRedirection] = useState(false);

  const offres = useQuery({ queryKey: CLE_OFFRES, queryFn: offresAbonnement, staleTime: 60_000 });
  const stripe = useQuery({ queryKey: CLE_ABONNEMENT_STRIPE, queryFn: monAbonnementStripe, retry: false });
  const enCours = stripe.data?.actif ? stripe.data : null;
  const grille = offres.data ?? GRILLE_DE_BASE;
  const apercu = useQuery({
    queryKey: cleApercu(formule, periode, code),
    queryFn: () => apercuCommande(formule, periode, code),
    placeholderData: (precedent) => precedent,
    retry: false,
  });
  const a = apercu.data;
  const codeValide = a?.code?.valide ? a.code.code : null;

  const choisir = (modif: { formule?: Formule; periode?: Periode }) => {
    const suivant = new URLSearchParams(params);
    if (modif.formule) suivant.set("formule", modif.formule);
    if (modif.periode) suivant.set("periode", modif.periode);
    setParams(suivant, { replace: true });
    setErreur(null);
  };

  async function valider(event: FormEvent) {
    event.preventDefault();
    if (!a || !accord) return;
    setEnvoi(true);
    setErreur(null);
    let commande: Commande;
    try {
      commande = await creerCommande({ formule, periode, code: codeValide, nomFacture });
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "La commande n'a pas pu être enregistrée.");
      setEnvoi(false);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: CLE_FORMULE });
    try {
      setRedirection(true);
      await payerEnLigne(commande.id);
      // Le navigateur part chez Stripe : la page reste en attente jusque-là.
    } catch (e) {
      setRedirection(false);
      setEnvoi(false);
      if (e instanceof PaiementIndisponible) setResultat(commande);
      else setErreur(e instanceof Error ? e.message : "La page de paiement n'a pas pu s'ouvrir.");
    }
  }

  if (resultat) return <Resultat commande={resultat} onAnnulee={() => setResultat(null)} />;

  const memeFormuleActive = actuelle.formule === formule && actuelle.jusqua && new Date(actuelle.jusqua) > new Date();
  // Abonnement Stripe déjà en cours pour ce choix exact : rien à payer de plus.
  const dejaAbonne = !!enCours && enCours.formule === formule && enCours.periode === periode && !enCours.arretPrevu;
  // Formule déjà payée : le premier prélèvement attend la fin de la période en cours.
  const differe = memeFormuleActive && new Date(actuelle.jusqua!).getTime() - Date.now() > DELAI_DIFFERE_MS ? actuelle.jusqua! : null;
  const remplace = enCours && !dejaAbonne && (enCours.formule !== formule || enCours.periode !== periode) ? enCours : null;
  const aujourdhui = differe ? 0 : (a?.totalCentimes ?? null);
  const interrompu = params.get("interrompu") === "1";

  return (
    <main className="mx-auto max-w-[1080px] px-4 py-8 sm:px-6 lg:py-10">
      <Link to="/espace/abonnement" className="inline-flex items-center gap-1 text-small font-semibold text-ink-muted no-underline hover:text-ink">
        <span aria-hidden="true">‹</span> Formules et prix
      </Link>
      <h1 className="mt-2 font-display text-title-1 text-ink">Votre abonnement</h1>
      <p className="mt-1 text-ink-muted">Choisissez votre formule, votre facturation, et réglez en toute sécurité.</p>

      {interrompu && (
        <p role="status" className="mt-6 rounded-lg border border-line bg-nude px-5 py-4 text-small text-ink">
          <span className="font-semibold">Paiement interrompu.</span> Rien n'a été prélevé. Votre choix est gardé ci-dessous : reprenez quand vous voulez.
        </p>
      )}

      {actuelle.commande && !interrompu && (
        <div role="status" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-raised px-5 py-4">
          <p className="text-small text-ink">
            <span className="font-semibold">Commande en attente de paiement</span> du {formatDate(actuelle.commande.createdAt)} :{" "}
            {FORMULES[actuelle.commande.formule].nom}, {libelleFacturation(actuelle.commande.periode).toLowerCase()}, {euros(actuelle.commande.totalCentimes)}. Une nouvelle commande la remplace.
          </p>
          <BoutonAnnuler commande={actuelle.commande} />
        </div>
      )}

      {dejaAbonne && (
        <div role="status" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-raised px-5 py-4">
          <p className="text-small text-ink">
            <span className="font-semibold">
              Votre abonnement {FORMULES[formule].nom} {facturationCourte(periode)} est déjà en cours.
            </span>{" "}
            Il se renouvelle tout seul : rien à payer de plus.
          </p>
          <BoutonGestion />
        </div>
      )}

      <form onSubmit={valider} className="mt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-10">
        <div className="grid gap-10">
          <Etape numero={1} titre="Formule">
            <div role="radiogroup" aria-label="Formule" className="grid gap-3 sm:grid-cols-2">
              {(["essentiel", "signature"] as Formule[]).map((f) => (
                <CarteChoix
                  key={f}
                  actif={formule === f}
                  onChoisir={() => choisir({ formule: f })}
                  titre={FORMULES[f].nom}
                  badge={grille[f][periode].offre?.libelle ?? (actuelle.formule === f ? "Votre formule" : f === "signature" ? "Recommandée" : undefined)}
                  prix={grille[f][periode]}
                  unite={periode === "annuel" ? "par an" : "par mois"}
                  texte={ACCROCHES[f]}
                />
              ))}
            </div>
            {differe && !dejaAbonne && (
              <p className="mt-3 text-small text-ink-muted">
                Votre formule {FORMULES[formule].nom} est déjà réglée jusqu'au {formatDate(differe)} : le premier prélèvement aura lieu à cette date.
              </p>
            )}
            {remplace && !differe && (
              <p className="mt-3 text-small text-ink-muted">
                Votre abonnement {FORMULES[remplace.formule ?? "essentiel"].nom} {facturationCourte(remplace.periode ?? "mensuel")} s'arrête au paiement :
                le temps non utilisé est déduit de vos prochains prélèvements.
              </p>
            )}
          </Etape>

          <Etape numero={2} titre="Facturation">
            <div role="radiogroup" aria-label="Facturation" className="grid gap-3 sm:grid-cols-2">
              <CarteChoix
                actif={periode === "mensuel"}
                onChoisir={() => choisir({ periode: "mensuel" })}
                titre="Mensuelle"
                prix={grille[formule].mensuel}
                unite="par mois"
                texte={grille[formule].mensuel.offre ? `${grille[formule].mensuel.offre.libelle}, ${dureeOffre(grille[formule].mensuel.offre, "mensuel")}.` : "Sans engagement."}
              />
              <CarteChoix
                actif={periode === "annuel"}
                onChoisir={() => choisir({ periode: "annuel" })}
                titre="Annuelle"
                badge="2 mois offerts"
                prix={grille[formule].annuel}
                unite="par an"
                texte={
                  grille[formule].annuel.offre
                    ? `${grille[formule].annuel.offre.libelle}, ${dureeOffre(grille[formule].annuel.offre, "annuel")}.`
                    : `Soit ${euros(Math.round(grille[formule].annuel.prixCentimes / 12))} par mois.`
                }
              />
            </div>
          </Etape>

          <Etape numero={3} titre="Paiement">
            <ZonePaiement gratuit={aujourdhui === 0} premierPrelevement={differe ? formatDate(differe) : null} />
            <div className="mt-4">
              <Champ
                libelle="Nom pour la facture"
                facultatif
                value={nomFacture}
                maxLength={120}
                placeholder="Votre nom, ou celui de votre entreprise"
                onChange={(e) => setNomFacture(e.target.value)}
              />
            </div>
          </Etape>
        </div>

        <aside aria-label="Récapitulatif" className="mt-10 lg:sticky lg:top-6 lg:mt-0">
          <div className="rounded-lg border border-line bg-raised shadow-card">
            <div className="p-6">
              <p className="text-label uppercase tracking-[0.14em] text-ink-muted">Récapitulatif</p>
              <dl className="mt-4 grid gap-2.5">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-ink">
                    <span className="font-semibold">{FORMULES[formule].nom}</span>
                    <span className="block text-small text-ink-muted">{libelleFacturation(periode)}</span>
                  </dt>
                  <dd className="text-right tabular-nums text-ink">
                    {a && a.prixBaseCentimes > a.prixCentimes && (
                      <s className="mr-2 text-ink-muted decoration-prune/60">
                        <span className="sr-only">au lieu de </span>
                        {euros(a.prixBaseCentimes)}
                      </s>
                    )}
                    {a ? euros(a.prixCentimes) : "…"}
                  </dd>
                </div>
                {a?.offre && (
                  <p className="-mt-1 text-small text-prune">
                    <span className="font-semibold">{a.offre.libelle}</span> · {dureeOffre(a.offre, periode)}, jusqu'au {formatDate(a.offre.fin)}
                  </p>
                )}
                {a && a.remiseCentimes > 0 && (
                  <div className="flex items-baseline justify-between gap-4 text-prune">
                    <dt>Remise</dt>
                    <dd className="font-semibold tabular-nums">{montantRemise(a.remiseCentimes)}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="border-t border-line px-6 py-4">
              <CodePromo
                applique={code}
                evaluation={a?.code ?? null}
                verification={apercu.isFetching && !!code}
                erreur={apercu.error instanceof Error && code ? apercu.error.message : null}
                periode={periode}
                onAppliquer={setCode}
                onRetirer={() => setCode(null)}
              />
            </div>

            <div className="border-t border-line p-6">
              <div className="flex items-baseline justify-between gap-4">
                <p className="font-semibold text-ink">À régler aujourd'hui</p>
                <p className="font-display text-[34px] leading-none text-ink tabular-nums" aria-live="polite">
                  {aujourdhui !== null ? euros(aujourdhui) : "…"}
                </p>
              </div>
              {a && differe && (
                <p className="mt-2 text-small text-ink-muted">
                  Premier prélèvement de {euros(a.totalCentimes)} le {formatDate(differe)}. {suiteDuPaiement(a)}
                </p>
              )}
              {a && !differe && <p className="mt-2 text-small text-ink-muted">{suiteDuPaiement(a)}</p>}

              <label className="mt-5 flex cursor-pointer items-start gap-3 text-small text-ink">
                <input type="checkbox" checked={accord} onChange={(e) => setAccord(e.target.checked)} className="mt-0.5 size-4 flex-none accent-[#7A2E4D]" />
                <span>
                  J'ai compris que mon abonnement se renouvelle {periode === "annuel" ? "chaque année" : "chaque mois"} au prix indiqué, jusqu'à ce que je l'arrête.
                </span>
              </label>

              <div className="mt-5 [&>button]:h-12 [&>button]:w-full">
                <Button type="submit" disabled={!a || !accord || envoi || apercu.isFetching || dejaAbonne}>
                  {redirection ? "Ouverture du paiement…" : envoi ? "Validation…" : a && aujourdhui !== null ? libelleValidation(aujourdhui) : "Calcul du montant…"}
                </Button>
              </div>
              <p role="alert" className="mt-2 min-h-[18px] text-small text-alerte">
                {erreur ?? (apercu.error instanceof Error && !code ? apercu.error.message : null)}
              </p>
            </div>
          </div>
        </aside>
      </form>
    </main>
  );
}

function Etape({ numero, titre, children }: { numero: number; titre: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`etape-${numero}`}>
      <h2 id={`etape-${numero}`} className="mb-4 flex items-center gap-3 font-display text-title-2 text-ink">
        <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-ink font-sans text-small font-semibold text-raised">
          {numero}
        </span>
        {titre}
      </h2>
      {children}
    </section>
  );
}

function CarteChoix({
  actif,
  onChoisir,
  titre,
  badge,
  prix,
  unite,
  texte,
}: {
  actif: boolean;
  onChoisir: () => void;
  titre: string;
  badge?: string;
  prix: PrixAffiche;
  unite: string;
  texte: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={actif}
      onClick={onChoisir}
      className={cx(
        "relative flex flex-col rounded-lg border-2 bg-raised p-5 text-left transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2",
        actif ? "border-prune" : "border-line hover:border-ink-muted",
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={cx("flex size-5 flex-none items-center justify-center rounded-full border-2", actif ? "border-prune bg-prune text-on-prune" : "border-line")}
          >
            {actif && <IconeCoche taille={12} />}
          </span>
          <span className="font-semibold text-ink">{titre}</span>
        </span>
      </span>
      {badge && (
        <span className="absolute -top-3 right-4 whitespace-nowrap">
          <Badge ton="prune">{badge}</Badge>
        </span>
      )}
      <Prix className="mt-3 text-ink" prix={prix} unite={unite} taille="moyen" />
      <span className="mt-2 text-small text-ink-muted">{texte}</span>
    </button>
  );
}

function BoutonAnnuler({ commande, onAnnulee }: { commande: Commande; onAnnulee?: () => void }) {
  const queryClient = useQueryClient();
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <span className="flex flex-col items-end">
      <button
        type="button"
        disabled={envoi}
        className={cx(boutonSecondaire, "h-10 text-small")}
        onClick={async () => {
          setEnvoi(true);
          setErreur(null);
          try {
            await annulerCommande(commande.id);
            await queryClient.invalidateQueries({ queryKey: CLE_FORMULE });
            onAnnulee?.();
          } catch (e) {
            setErreur(e instanceof Error ? e.message : "L'annulation n'a pas abouti.");
          } finally {
            setEnvoi(false);
          }
        }}
      >
        {envoi ? "Annulation…" : "Annuler la commande"}
      </button>
      {erreur && (
        <span role="alert" className="mt-1 text-small text-alerte">
          {erreur}
        </span>
      )}
    </span>
  );
}

/** Après validation : formule active (commande gratuite) ou commande en attente de paiement. */
function Resultat({ commande, onAnnulee }: { commande: Commande; onAnnulee: () => void }) {
  const nom = FORMULES[commande.formule].nom;
  const active = commande.statut === "payee";
  return (
    <main className="mx-auto max-w-xl px-4 py-12 sm:px-6">
      <div className="rounded-lg border border-line bg-raised p-6 text-center shadow-card sm:p-10">
        <span aria-hidden="true" className="mx-auto flex size-14 items-center justify-center rounded-full bg-prune text-on-prune">
          <IconeCoche taille={28} />
        </span>
        <h1 className="mt-5 font-display text-title-1 text-ink">{active ? `Votre formule ${nom} est active` : "Commande enregistrée"}</h1>
        <p className="mt-2 text-ink-muted">
          {active
            ? `Elle court jusqu'au ${commande.jusqua ? formatDate(commande.jusqua) : "terme de la période"}.`
            : "Le paiement en ligne n'est pas encore ouvert : nous vous envoyons un lien de paiement sécurisé par e-mail. Votre formule est activée dès réception du paiement."}
        </p>

        <dl className="mx-auto mt-6 grid max-w-sm gap-2 rounded-md bg-surface p-4 text-left text-small">
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Formule</dt>
            <dd className="font-semibold text-ink">{nom}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Facturation</dt>
            <dd className="text-ink">{commande.periode === "annuel" ? "Annuelle" : "Mensuelle"}</dd>
          </div>
          {commande.codePromo && (
            <div className="flex justify-between gap-4">
              <dt className="text-ink-muted">Code promo</dt>
              <dd className="font-mono text-prune">{commande.codePromo}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4 border-t border-line pt-2">
            <dt className="text-ink-muted">{active ? "Réglé" : "À régler"}</dt>
            <dd className="font-semibold tabular-nums text-ink">{euros(commande.totalCentimes)}</dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-col items-center gap-3">
          {active && commande.formule === "signature" ? (
            <Link to="/espace/personnaliser" className="inline-flex h-12 items-center justify-center rounded-full bg-prune px-6 font-semibold text-on-prune no-underline">
              Personnaliser ma page
            </Link>
          ) : (
            <Link to="/espace/agenda" className="inline-flex h-12 items-center justify-center rounded-full bg-prune px-6 font-semibold text-on-prune no-underline">
              Retour à mon agenda
            </Link>
          )}
          {!active && <BoutonAnnuler commande={commande} onAnnulee={onAnnulee} />}
          <Link to="/espace/abonnement" className="text-small font-semibold text-ink-muted no-underline hover:text-ink hover:underline">
            Voir les formules
          </Link>
        </div>
      </div>
    </main>
  );
}
