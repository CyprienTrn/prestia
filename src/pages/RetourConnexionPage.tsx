import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/Button";
import { Capsules, IconeAlerte, IconeCoche, cx } from "@/components/espace/EspaceUI";
import { Champ } from "@/components/espace/Formulaire";
import { useAuth } from "@/hooks/useAuth";
import {
  FOURNISSEURS,
  destinationApresConnexion,
  lireErreurRetour,
  lireIntention,
  messageErreur,
  nomSaisi,
  oublierIntention,
  prenomFournisseur,
  type Intention,
  type RoleInscription,
} from "@/lib/connexionSociale";
import {
  CLE_IDENTITES,
  ErreurConnexionSociale,
  choisirMonRole,
  monInscription,
  pageArrivee,
  rafraichirSession,
  sessionDeRetour,
} from "@/lib/connexionSocialeService";

type Etat =
  | { etape: "verification" }
  | { etape: "choix"; prenom: string; userId: string; roleInitial: RoleInscription | null; demanderNom: boolean }
  | { etape: "erreur"; message: string; liaison: boolean };

/**
 * Retour de Google (et des futurs fournisseurs) : /connexion/retour.
 * 1. Le client Supabase échange le code de l'adresse contre une session.
 * 2. Un nouveau compte choisit son profil (pro ou client), sauf s'il l'a déjà fait sur la page d'inscription.
 *    Si le fournisseur ne donne pas le nom (Apple) et qu'il n'a pas été saisi à l'inscription, il est demandé ici.
 * 3. La personne arrive là où elle allait : page demandée, page Compte après une liaison, ou sa page d'arrivée.
 */
export function RetourConnexionPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [etat, setEtat] = useState<Etat>({ etape: "verification" });
  const intentionRef = useRef<Intention | null>(null);
  const demarre = useRef(false);

  async function terminer(userId: string, role: RoleInscription | null, roleChange: boolean) {
    const intention = intentionRef.current;
    oublierIntention();
    if (roleChange) await rafraichirSession();
    // Le profil (rôle, page d'arrivée) et les moyens de connexion sont relus partout.
    await queryClient.invalidateQueries({ queryKey: ["mon-profil"] });
    await queryClient.invalidateQueries({ queryKey: CLE_IDENTITES });

    if (intention?.action === "liaison") {
      navigate("/compte", { replace: true, state: { liaison: intention.fournisseur } });
      return;
    }
    const arrivee = role === "pro" && !intention?.suite ? await pageArrivee(userId).catch(() => null) : null;
    navigate(destinationApresConnexion({ role, pageArrivee: arrivee, suite: intention?.suite }), { replace: true });
  }

  useEffect(() => {
    // Une seule fois, même en mode strict : le code de l'adresse ne s'échange qu'une fois.
    if (demarre.current) return;
    demarre.current = true;
    const intention = lireIntention();
    intentionRef.current = intention;
    const fournisseur = intention?.fournisseur ?? "google";
    const liaison = intention?.action === "liaison";

    (async () => {
      const erreurAdresse = lireErreurRetour(location.search, location.hash);
      if (erreurAdresse) {
        oublierIntention();
        setEtat({ etape: "erreur", liaison, message: messageErreur(erreurAdresse, fournisseur, intention?.action) });
        return;
      }

      const session = await sessionDeRetour();
      if (!session) {
        oublierIntention();
        setEtat({ etape: "erreur", liaison: false, message: messageErreur({}, fournisseur) });
        return;
      }

      try {
        const inscription = await monInscription();
        const meta = session.user.user_metadata as Record<string, unknown> | undefined;
        const nomConnu = !!nomSaisi(meta?.full_name ?? meta?.name) || !!intention?.nom;
        if (!inscription.aChoisir) {
          await terminer(session.user.id, inscription.role, false);
        } else if (intention?.role && nomConnu) {
          const role = await choisirMonRole(intention.role, intention.nom);
          await terminer(session.user.id, role, true);
        } else {
          setEtat({
            etape: "choix",
            userId: session.user.id,
            prenom: prenomFournisseur(meta),
            roleInitial: intention?.role ?? null,
            demanderNom: !nomConnu,
          });
        }
      } catch (e) {
        setEtat({
          etape: "erreur",
          liaison,
          message: e instanceof ErreurConnexionSociale ? e.message : messageErreur({}, fournisseur),
        });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="flex min-h-dvh flex-col bg-surface px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-[480px]">
        <Logo />
      </div>
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col justify-center py-8">
        {etat.etape === "verification" && (
          <div role="status" className="flex flex-col items-center gap-3 text-center">
            <Capsules className="animate-pulse" />
            <p className="text-small text-ink-muted">Connexion en cours…</p>
          </div>
        )}
        {etat.etape === "erreur" && <Erreur message={etat.message} liaison={etat.liaison} />}
        {etat.etape === "choix" && (
          <ChoixProfil
            prenom={etat.prenom}
            fournisseur={FOURNISSEURS[intentionRef.current?.fournisseur ?? "google"].nom}
            roleInitial={etat.roleInitial}
            demanderNom={etat.demanderNom}
            onChoisir={async (role, nom) => {
              const enregistre = await choisirMonRole(role, nom ?? intentionRef.current?.nom);
              await terminer(etat.userId, enregistre, true);
            }}
          />
        )}
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* Choix du profil                                                     */
/* ------------------------------------------------------------------ */

const PROFILS: Array<{ role: RoleInscription; titre: string; texte: string; points: string[] }> = [
  {
    role: "pro",
    titre: "Je suis professionnel",
    texte: "Gérez votre activité et recevez des réservations.",
    points: ["Agenda et réservation en ligne", "Fiches clients et messagerie", "Votre page sur la marketplace"],
  },
  {
    role: "client",
    titre: "Je suis client",
    texte: "Trouvez un professionnel et réservez en quelques instants.",
    points: ["Recherche par ville et prestation", "Vos rendez-vous et rappels", "Vos cartes de fidélité"],
  },
];

function ChoixProfil({
  prenom,
  fournisseur,
  roleInitial,
  demanderNom,
  onChoisir,
}: {
  prenom: string;
  fournisseur: string;
  roleInitial: RoleInscription | null;
  demanderNom: boolean;
  onChoisir: (role: RoleInscription, nom: string | null) => Promise<void>;
}) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [choix, setChoix] = useState<RoleInscription | null>(roleInitial);
  const [nom, setNom] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const nomPropre = nomSaisi(nom);
  const nomTropLong = nom.replace(/\s+/g, " ").trim().length > 80;
  const pret = !!choix && (!demanderNom || !!nomPropre);

  async function valider() {
    if (!choix || !pret) return;
    setErreur(null);
    setEnCours(true);
    try {
      await onChoisir(choix, demanderNom ? nomPropre : null);
    } catch (e) {
      setEnCours(false);
      setErreur(e instanceof ErreurConnexionSociale ? e.message : "Votre choix n'a pas pu être enregistré. Réessayez dans un instant.");
    }
  }

  return (
    <section aria-labelledby="titre-choix">
      <p className="text-label uppercase tracking-[0.14em] text-prune">Dernière étape</p>
      <h1 id="titre-choix" className="mt-2 font-display text-title-1 text-ink">
        {prenom ? `Bienvenue, ${prenom}` : "Bienvenue sur Prestia"}
      </h1>
      <p className="mt-2 text-ink-muted">
        Votre compte {fournisseur} est prêt.{" "}
        {demanderNom && roleInitial
          ? `${fournisseur} ne nous a pas transmis votre nom : indiquez-le pour terminer.`
          : "Dites-nous comment vous utiliserez Prestia : votre espace s'adapte à votre choix."}
      </p>

      <div role="radiogroup" aria-label="Votre profil" className="mt-6 grid gap-3">
        {PROFILS.map((p) => {
          const actif = choix === p.role;
          return (
            <button
              key={p.role}
              type="button"
              role="radio"
              aria-checked={actif}
              aria-labelledby={`profil-${p.role}`}
              aria-describedby={`profil-${p.role}-texte`}
              disabled={enCours}
              onClick={() => setChoix(p.role)}
              className={cx(
                "rounded-lg border-2 bg-raised p-4 text-left transition-colors sm:p-5",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2",
                actif ? "border-prune" : "border-line hover:border-ink-muted",
              )}
            >
              <span className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className={cx(
                    "flex size-5 flex-none items-center justify-center rounded-full border-2",
                    actif ? "border-prune bg-prune text-on-prune" : "border-line",
                  )}
                >
                  {actif && <IconeCoche taille={12} />}
                </span>
                <span id={`profil-${p.role}`} className="font-semibold text-ink">
                  {p.titre}
                </span>
              </span>
              <span id={`profil-${p.role}-texte`} className="mt-1.5 block pl-8 text-small text-ink-muted">
                {p.texte}
              </span>
              <ul className="mt-3 flex flex-wrap gap-1.5 pl-8">
                {p.points.map((point) => (
                  <li key={point} className="rounded-full bg-nude px-2.5 py-0.5 text-label text-ink">
                    {point}
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      {demanderNom && (
        <Champ
          className="mt-5"
          libelle={choix === "pro" ? "Nom ou nom commercial" : "Nom complet"}
          value={nom}
          autoComplete="name"
          placeholder={choix === "pro" ? "Ex : Atelier Lou" : "Ex : Léa Martin"}
          maxLength={120}
          disabled={enCours}
          erreur={nomTropLong ? "80 caractères au plus." : undefined}
          aide={
            nomTropLong
              ? undefined
              : choix === "pro"
                ? `${fournisseur} ne nous a pas transmis votre nom. Il apparaît sur votre page publique et dans vos messages.`
                : `${fournisseur} ne nous a pas transmis votre nom. Il apparaît sur vos rendez-vous et dans vos messages.`
          }
          onChange={(e) => setNom(e.target.value)}
        />
      )}

      <p className="mt-4 text-small text-ink-muted">Ce choix est définitif pour ce compte.</p>
      {erreur && (
        <p role="alert" className="mt-3 text-small text-alerte">
          {erreur}
        </p>
      )}

      <Button type="button" className="mt-5 h-12 w-full rounded-full" disabled={!pret || enCours} onClick={valider}>
        {enCours ? "Préparation de votre compte…" : "Continuer"}
      </Button>

      <p className="mt-5 text-center text-small text-ink-muted">
        Ce n'est pas votre compte ?{" "}
        <button
          type="button"
          className="font-semibold text-prune underline-offset-2 hover:underline"
          onClick={async () => {
            oublierIntention();
            await signOut();
            navigate("/login", { replace: true });
          }}
        >
          Se déconnecter
        </button>
      </p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Erreur                                                              */
/* ------------------------------------------------------------------ */

function Erreur({ message, liaison }: { message: string; liaison: boolean }) {
  return (
    <section aria-labelledby="titre-erreur" className="rounded-lg border border-line bg-raised p-6 text-center sm:p-8">
      <span aria-hidden="true" className="mx-auto flex size-12 items-center justify-center rounded-full bg-nude text-alerte">
        <IconeAlerte taille={22} />
      </span>
      <h1 id="titre-erreur" className="mt-4 font-display text-title-2 text-ink">
        {liaison ? "Liaison interrompue" : "Connexion interrompue"}
      </h1>
      <p role="alert" className="mt-2 text-ink-muted">
        {message}
      </p>
      <div className="mt-6 flex flex-col gap-2">
        <LienAction to={liaison ? "/compte" : "/login"} principal>
          {liaison ? "Revenir à mon compte" : "Revenir à la connexion"}
        </LienAction>
        <LienAction to="/">Aller à l'accueil</LienAction>
      </div>
    </section>
  );
}

function LienAction({ to, principal = false, children }: { to: string; principal?: boolean; children: ReactNode }) {
  return (
    <Link
      to={to}
      replace
      className={cx(
        "inline-flex h-12 items-center justify-center rounded-full px-6 font-semibold no-underline",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2",
        principal ? "bg-prune text-on-prune" : "text-prune hover:bg-nude",
      )}
    >
      {children}
    </Link>
  );
}
