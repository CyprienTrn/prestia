import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { AccountMenu } from "@/components/AccountMenu";
import { EtatCarte, boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { Panneau } from "@/components/espace/Formulaire";
import { Button } from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/PageLoader";
import { CarteFidelite } from "@/components/fidelite/CarteFidelite";
import { Historique } from "@/components/fidelite/CartesClientes";
import { IconeType } from "@/components/fidelite/RecompensePanneau";
import { BoutonEcrire } from "@/components/messagerie/BoutonEcrire";
import { useAuth } from "@/hooks/useAuth";
import { clesFidelite, useMesCartes } from "@/hooks/useFidelite";
import { useTitle } from "@/hooks/useTitle";
import { formatDate } from "@/lib/affichage";
import {
  activerRecompense,
  couleurTexte,
  formatUnites,
  palierActuel,
  palierSuivant,
  regleCumul,
  type MaCarte,
} from "@/lib/fideliteService";

/** Côté client : ses cartes de fidélité. Route /fidelite. */
export function MesCartesPage() {
  useTitle("Mes cartes de fidélité");
  const { user, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const cartes = useMesCartes();
  const [choisie, setChoisie] = useState<string | null>(null);

  if (loading) return <PageLoader variant="global" />;

  const liste = cartes.data ?? [];
  const carte = liste.find((c) => c.id === choisie) ?? liste[0] ?? null;

  return (
    <div className="min-h-dvh bg-surface">
      <header className="sticky top-0 z-30 border-b border-line bg-raised/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1080px] items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="font-display text-title-2 font-semibold text-ink no-underline">
            Prestia
          </Link>
          {user ? (
            <AccountMenu />
          ) : (
            <Link to="/login" state={{ from: location }} className="text-small font-semibold text-prune no-underline hover:underline">
              Se connecter
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-[1080px] px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <p className="text-label font-semibold uppercase tracking-[0.2em] text-prune">Fidélité</p>
        <h1 className="mt-2 font-display text-title-1 text-ink sm:text-display">Mes cartes</h1>

        {!user ? (
          <div className="mt-10">
            <EtatCarte
              titre="Connectez-vous pour voir vos cartes"
              action={
                <Button type="button" onClick={() => navigate("/login", { state: { from: location } })}>
                  Se connecter
                </Button>
              }
            >
              Vos points et vos récompenses sont rattachés à votre compte.
            </EtatCarte>
          </div>
        ) : cartes.isLoading ? (
          <p className="mt-10 text-ink-muted" role="status">
            Mise à jour de vos cartes…
          </p>
        ) : cartes.isError ? (
          <div className="mt-10">
            <EtatCarte ton="alerte" titre="Vos cartes n'ont pas pu être chargées" action={<Button type="button" onClick={() => cartes.refetch()}>Réessayer</Button>}>
              {cartes.error instanceof Error ? cartes.error.message : "Vérifiez votre connexion."}
            </EtatCarte>
          </div>
        ) : !carte ? (
          <AucuneCarte />
        ) : (
          <>
            {liste.length > 1 && (
              <div className="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Vos cartes">
                {liste.map((c) => {
                  const active = c.id === carte.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setChoisie(c.id)}
                      className={cx(
                        "inline-flex h-11 flex-none items-center gap-2.5 rounded-full border pl-2 pr-4 text-small transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                        active ? "border-ink bg-raised font-semibold text-ink shadow-card" : "border-line bg-raised text-ink hover:border-ink-muted",
                      )}
                    >
                      <span className="h-7 w-11 rounded-[5px]" style={{ backgroundColor: c.programme.couleur }} aria-hidden="true" />
                      {c.pro.nom}
                    </button>
                  );
                })}
              </div>
            )}
            <DetailCarte key={carte.id} carte={carte} />
          </>
        )}
      </main>
    </div>
  );
}

/* ================================================================== */
/* Une carte                                                           */
/* ================================================================== */

function DetailCarte({ carte }: { carte: MaCarte }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const p = carte.programme;
  const [aActiver, setAActiver] = useState<MaCarte["recompenses"][number] | null>(null);
  const [annonce, setAnnonce] = useState<string | null>(null);

  useEffect(() => {
    if (!annonce) return;
    const t = setTimeout(() => setAnnonce(null), 4000);
    return () => clearTimeout(t);
  }, [annonce]);

  const palier = p.paliersActifs ? palierActuel(carte.totalCumule, p.paliers) : null;
  const suivant = p.paliersActifs ? palierSuivant(carte.totalCumule, p.paliers) : null;
  const bonsActifs = carte.bons.filter((b) => b.statut === "actif");
  const bonsPasses = carte.bons.filter((b) => b.statut !== "actif");

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start lg:gap-12">
      {/* Sur mobile, au salon : le bon à présenter d'abord. */}
      {bonsActifs.length > 0 && (
        <section aria-label="Bons à présenter" className="lg:hidden">
          <ul className="space-y-3">
            {bonsActifs.map((b) => (
              <Coupon key={b.id} titre={b.titre} code={b.code} date={b.createdAt} couleur={p.couleur} />
            ))}
          </ul>
        </section>
      )}

      {/* ---------- La carte ---------- */}
      <div className="lg:sticky lg:top-24">
        <CarteFidelite
          apparence={{ nom: p.nom, atelier: carte.pro.nom, couleur: p.couleur, motif: p.motif, mode: p.mode, tamponsCarte: p.tamponsCarte, message: p.message }}
          titulaire={carte.titulaire}
          numero={carte.numero}
          solde={carte.solde}
          palier={palier}
          recompenses={carte.recompenses}
          regle={regleCumul(p)}
        />

        {palier && (
          <div className="mt-5 rounded-md bg-raised p-4 shadow-card">
            <p className="text-small text-ink-muted">Votre statut</p>
            <p className="font-display text-title-2 text-ink">{palier.nom}</p>
            {palier.avantage && <p className="mt-1 text-small text-ink">{palier.avantage}</p>}
            {suivant && (
              <>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-nude">
                  <div className="h-full rounded-full bg-prune" style={{ width: `${Math.min(100, ((carte.totalCumule - palier.seuil) / (suivant.seuil - palier.seuil)) * 100)}%` }} />
                </div>
                <p className="mt-1.5 text-small text-ink-muted">
                  Encore {formatUnites(suivant.seuil - carte.totalCumule, p.mode)} pour devenir {suivant.nom}
                  {suivant.avantage ? ` : ${suivant.avantage.charAt(0).toLowerCase()}${suivant.avantage.slice(1)}` : ""}.
                </p>
              </>
            )}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          {carte.pro.slug && (
            <Button type="button" onClick={() => navigate(`/pros/${carte.pro.slug}`)}>
              Prendre rendez-vous
            </Button>
          )}
          <BoutonEcrire proId={carte.pro.id} nom={carte.pro.nom} variante="barre" />
        </div>
      </div>

      {/* ---------- Récompenses, bons, historique ---------- */}
      <div className="min-w-0 space-y-8">
        {annonce && (
          <p role="status" className="rounded-md bg-ink px-4 py-3 text-small text-raised">
            {annonce}
          </p>
        )}

        {bonsActifs.length > 0 && (
          <section aria-labelledby="titre-bons" className="hidden lg:block">
            <h2 id="titre-bons" className="font-display text-title-2 text-ink">
              À présenter à votre rendez-vous
            </h2>
            <ul className="mt-4 space-y-3">
              {bonsActifs.map((b) => (
                <Coupon key={b.id} titre={b.titre} code={b.code} date={b.createdAt} couleur={p.couleur} />
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="titre-recompenses">
          <h2 id="titre-recompenses" className="font-display text-title-2 text-ink">
            Vos récompenses
          </h2>
          <p className="mt-1 text-small text-ink-muted">
            {regleCumul(p)}
            {p.expirationMois ? ` · le solde expire après ${p.expirationMois} mois sans visite` : ""}.
          </p>
          {carte.recompenses.length === 0 ? (
            <p className="mt-4 rounded-md bg-raised p-4 text-small text-ink-muted">{carte.pro.nom} n'a pas encore ajouté de récompense.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {carte.recompenses.map((r) => {
                const disponible = carte.solde >= r.seuil;
                const progression = Math.min(1, carte.solde / r.seuil);
                return (
                  <li
                    key={r.id}
                    className={cx(
                      "flex items-center gap-4 rounded-md border p-3 sm:p-4",
                      disponible ? "border-prune/30 bg-prune-soft/40" : "border-line bg-raised",
                    )}
                  >
                    {/* Capsule qui se remplit comme un vernis */}
                    <span aria-hidden="true" className="relative flex h-14 w-11 flex-none items-center justify-center overflow-hidden rounded-b-[10px] rounded-t-full bg-nude">
                      <span className="absolute inset-x-0 bottom-0 bg-prune transition-[height] duration-700" style={{ height: `${progression * 100}%` }} />
                      <span className={cx("relative", progression > 0.55 ? "text-on-prune" : "text-ink-muted")}>
                        <IconeType type={r.type} taille={18} />
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink">{r.titre}</span>
                      <span className="text-small text-ink-muted">
                        {disponible ? `Disponible · ${formatUnites(r.seuil, p.mode)}` : `Encore ${formatUnites(r.seuil - carte.solde, p.mode)} (sur ${formatUnites(r.seuil, p.mode)})`}
                      </span>
                    </span>
                    {disponible && (
                      <button type="button" className={cx(boutonSecondaire, "h-10 border-prune/40 text-small text-prune")} onClick={() => setAActiver(r)}>
                        Utiliser
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <details className="group rounded-md border border-line bg-raised">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-semibold text-ink">
              Historique de la carte
              <span className="text-small font-normal text-ink-muted">Ouverte le {formatDate(carte.createdAt)}</span>
            </summary>
            <div className="border-t border-line px-4 pb-3">
              <Historique mouvements={carte.mouvements} mode={p.mode} />
              {bonsPasses.length > 0 && (
                <p className="mt-3 text-small text-ink-muted">
                  {bonsPasses.filter((b) => b.statut === "utilise").length} récompense(s) déjà utilisée(s).
                </p>
              )}
            </div>
          </details>
        </section>
      </div>

      {aActiver && (
        <PanneauActivation
          carte={carte}
          recompense={aActiver}
          onFermer={() => setAActiver(null)}
          onActivee={async () => {
            await queryClient.invalidateQueries({ queryKey: clesFidelite.mesCartes });
            setAActiver(null);
            setAnnonce("Votre bon est prêt : présentez son code lors de votre prochain rendez-vous.");
          }}
        />
      )}
    </div>
  );
}

function PanneauActivation({
  carte,
  recompense,
  onFermer,
  onActivee,
}: {
  carte: MaCarte;
  recompense: MaCarte["recompenses"][number];
  onFermer: () => void;
  onActivee: () => Promise<void>;
}) {
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function confirmer(event: FormEvent) {
    event.preventDefault();
    setEnvoi(true);
    setErreur(null);
    try {
      await activerRecompense(carte.id, recompense.id);
      await onActivee();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Le bon n'a pas pu être créé.");
      setEnvoi(false);
    }
  }

  const reste = carte.solde - recompense.seuil;
  return (
    <Panneau
      titre="Utiliser cette récompense ?"
      onFermer={onFermer}
      onSubmit={confirmer}
      pied={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-h-[18px] text-small text-alerte" role="alert">
            {erreur}
          </p>
          <div className="ml-auto flex gap-2">
            <button type="button" className={boutonSecondaire} onClick={onFermer}>
              Plus tard
            </button>
            <Button type="submit" disabled={envoi}>
              {envoi ? "Création du bon…" : "Obtenir mon bon"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="rounded-lg p-5 text-center" style={{ backgroundColor: carte.programme.couleur, color: couleurTexte(carte.programme.couleur) }}>
        <IconeType type={recompense.type} taille={28} />
        <p className="mt-2 font-display text-title-2">{recompense.titre}</p>
        <p className="mt-1 text-small opacity-85">chez {carte.pro.nom}</p>
      </div>
      <ul className="mt-5 space-y-2 text-ink">
        <li>
          {formatUnites(recompense.seuil, carte.programme.mode)} seront déduits de votre carte (il vous en restera {formatUnites(reste, carte.programme.mode)}).
        </li>
        <li>Vous recevez un bon avec un code, à présenter lors de votre prochain rendez-vous.</li>
        <li>Changement d'avis ? {carte.pro.nom} peut annuler le bon et vous rendre vos points.</li>
      </ul>
    </Panneau>
  );
}

/** Bon à présenter, en forme de ticket détachable. */
function Coupon({ titre, code, date, couleur }: { titre: string; code: string; date: string; couleur: string }) {
  return (
    <li className="relative flex overflow-hidden rounded-md bg-raised shadow-card">
      <span aria-hidden="true" className="w-2.5 flex-none" style={{ backgroundColor: couleur }} />
      <div className="min-w-0 flex-1 px-4 py-4">
        <p className="font-semibold text-ink">{titre}</p>
        <p className="mt-0.5 text-small text-ink-muted">Activé le {formatDate(date)}</p>
      </div>
      <div className="relative flex-none border-l-2 border-dashed border-line px-5 py-3 text-center">
        <span aria-hidden="true" className="absolute -left-[9px] -top-2 size-4 rounded-full bg-surface" />
        <span aria-hidden="true" className="absolute -bottom-2 -left-[9px] size-4 rounded-full bg-surface" />
        <p className="text-label uppercase tracking-[0.14em] text-ink-muted">Code</p>
        <p className="font-mono text-title-2 tracking-[0.18em] text-ink">{code}</p>
      </div>
    </li>
  );
}

function AucuneCarte() {
  return (
    <div className="mt-10 overflow-hidden rounded-lg bg-nude px-6 pt-10 text-center">
      <div aria-hidden="true" className="relative mx-auto h-28 w-56">
        {["#E07A63", "#47735C", "#7A2E4D"].map((c, i) => (
          <span
            key={c}
            className="absolute left-1/2 top-0 h-24 w-40 -translate-x-1/2 rounded-[12px] shadow-card"
            style={{ backgroundColor: c, transform: `translateX(-50%) translateY(${i * 10}px) rotate(${(i - 1) * 7}deg)` }}
          />
        ))}
      </div>
      <p className="mt-6 font-display text-title-2 text-ink">Pas encore de carte</p>
      <p className="mx-auto mt-1 max-w-md text-small text-ink-muted">
        Votre carte s'ouvre toute seule après votre premier rendez-vous chez un professionnel qui propose un programme de fidélité. Réservez avec la même adresse e-mail que votre compte.
      </p>
      <Link to="/" className="mt-5 inline-flex h-11 items-center rounded-full bg-raised px-5 font-semibold text-ink no-underline shadow-card hover:bg-surface">
        Trouver un professionnel
      </Link>
      <div className="h-10" />
    </div>
  );
}
