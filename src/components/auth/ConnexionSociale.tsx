import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useLocation } from "react-router";
import { cx } from "@/components/espace/EspaceUI";
import {
  FOURNISSEURS,
  ORDRE_FOURNISSEURS,
  cheminDepuisEtat,
  libelleBouton,
  libelleOuverture,
  type Fournisseur,
  type RoleSaisi,
} from "@/lib/connexionSociale";
import { CLE_FOURNISSEURS, ErreurConnexionSociale, fournisseursActifs, lancerConnexion } from "@/lib/connexionSocialeService";

type Props = {
  /**
   * Profil déjà choisi sur la page d'inscription : il est appliqué au retour, sans redemander.
   * Sur la page de connexion, ne rien passer : un nouveau compte choisira son profil au retour.
   */
  role?: RoleSaisi;
  /**
   * Nom déjà saisi sur la page d'inscription. Apple ne transmet pas le nom : s'il est connu ici,
   * il n'est pas redemandé au retour.
   */
  nom?: string;
  /** Place du séparateur « ou avec votre e-mail » : sous les boutons (par défaut) ou au-dessus. */
  separateur?: "apres" | "avant" | "aucun";
  className?: string;
};

/**
 * Boutons « Continuer avec Google » (et les fournisseurs ajoutés plus tard).
 * N'affiche que les fournisseurs activés dans Supabase. Une page demandée avant la connexion
 * (state.from) est rouverte au retour.
 */
export function ConnexionSociale({ role, nom, separateur = "apres", className }: Props) {
  const location = useLocation();
  const { data: actifs = [] } = useQuery({
    queryKey: CLE_FOURNISSEURS,
    queryFn: fournisseursActifs,
    staleTime: 30 * 60_000,
    placeholderData: ORDRE_FOURNISSEURS,
  });
  const [enCours, setEnCours] = useState<Fournisseur | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  if (actifs.length === 0) return null;

  async function continuer(fournisseur: Fournisseur) {
    setErreur(null);
    setEnCours(fournisseur);
    try {
      await lancerConnexion(fournisseur, { role, nom, suite: cheminDepuisEtat(location.state) });
      // Le navigateur part chez le fournisseur : l'état « en cours » reste affiché jusque-là.
    } catch (e) {
      setEnCours(null);
      setErreur(e instanceof ErreurConnexionSociale ? e.message : "La connexion n'a pas pu démarrer. Réessayez dans un instant.");
    }
  }

  const ligne = <Separateur />;

  return (
    <div className={cx("space-y-4", className)}>
      {separateur === "avant" && ligne}
      <div className="space-y-2.5">
        {actifs.map((f) => (
          <BoutonFournisseur key={f} fournisseur={f} enCours={enCours === f} desactive={!!enCours} onClick={() => continuer(f)} />
        ))}
        {erreur && (
          <p role="alert" className="text-small text-alerte">
            {erreur}
          </p>
        )}
      </div>
      {separateur === "apres" && ligne}
    </div>
  );
}

function Separateur() {
  return (
    <div className="flex items-center gap-4 text-xs text-ink-muted" aria-hidden="true">
      <span className="h-px flex-1 bg-line" />
      <span>ou avec votre e-mail</span>
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

export function BoutonFournisseur({
  fournisseur,
  enCours = false,
  desactive = false,
  libelle,
  onClick,
}: {
  fournisseur: Fournisseur;
  enCours?: boolean;
  desactive?: boolean;
  libelle?: string;
  onClick: () => void;
}) {
  const [logoVisible, setLogoVisible] = useState(true);
  const { logo, apparence } = FOURNISSEURS[fournisseur];
  // Apple impose un bouton blanc à titre et contour noirs, et un logo à la hauteur du bouton (sa marge est incluse dans le fichier).
  const appleStyle = apparence === "noir-sur-blanc";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={desactive}
      aria-busy={enCours || undefined}
      data-fournisseur={fournisseur}
      className={cx(
        "relative flex h-12 w-full items-center justify-center overflow-hidden rounded-full border font-semibold",
        "transition-colors disabled:cursor-not-allowed disabled:opacity-60",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2",
        appleStyle
          ? cx("border-black bg-white text-black hover:bg-neutral-50", logoVisible ? "pr-6" : "px-6")
          : "gap-3 border-line bg-raised px-5 text-ink hover:border-ink-muted hover:bg-nude/60",
      )}
    >
      {logoVisible &&
        (appleStyle ? (
          <img src={logo} alt="" height={48} className="h-12 w-auto flex-none" onError={() => setLogoVisible(false)} />
        ) : (
          <img src={logo} alt="" width={20} height={20} className="size-5 flex-none" onError={() => setLogoVisible(false)} />
        ))}
      <span>{enCours ? libelleOuverture(fournisseur) : (libelle ?? libelleBouton(fournisseur))}</span>
    </button>
  );
}
