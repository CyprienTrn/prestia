import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useMonProfil } from "@/hooks/useMonProfil";
import { useMonEquipe } from "@/hooks/useMonEquipe";
import { useRolePro } from "@/hooks/useRolePro";
import { initialeCompte, urlAvatar } from "@/lib/compte";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { useNonLus } from "@/hooks/useMessagerie";
import { PastilleNonLus } from "@/components/messagerie/PastilleNonLus";
import { IconeMessage } from "@/components/messagerie/outils";
import { IconeType } from "@/components/fidelite/RecompensePanneau";
import { Icon } from "@/components/ui/Icon";
import { Cloche } from "@/components/notifications/Cloche";
import { cn } from "@/lib/cn";

type AccountMenuProps = {
  variant?: "header" | "aside";
  /**
   * En-tête uniquement : affiche le bouton « Mon espace » à côté de la bulle pour un pro.
   * À désactiver là où la place manque (barre de la page publique, par exemple).
   */
  raccourciEspace?: boolean;
  /** En-tête uniquement : affiche la cloche des notifications. */
  cloche?: boolean;
};

export function AccountMenu({ variant = "header", raccourciEspace = true, cloche = true }: AccountMenuProps) {
  const { user, signOut } = useAuth();
  // Profil partagé avec la page /compte : une nouvelle photo apparaît ici dès qu'elle est enregistrée.
  const { profil } = useMonProfil();
  const navigate = useNavigate();
  const location = useLocation();
  const [ouvert, setOuvert] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  // Même règle que l'en-tête du site : le rôle du profil, ou à défaut celui enregistré à l'inscription.
  // Même règle que la route protégée de l'espace : si le bouton s'affiche, l'espace s'ouvre.
  const { estPro } = useRolePro();
  const dansEspace = location.pathname.startsWith("/espace");
  // Membre de l'équipe d'un salon : accès à son agenda et à ses clients.
  const { data: equipe } = useMonEquipe(!estPro);

  // Même clé que useMyPro : une seule requête partagée. Jamais appelée pour un client
  // (getOrCreateMyPro créerait sinon une fiche pro).
  const { data: monPro } = useQuery({
    queryKey: ["my-pro", user?.id],
    queryFn: getOrCreateMyPro,
    enabled: !!user && estPro,
  });

  useEffect(() => {
    if (!ouvert) return;
    const fermerEnExterieur = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOuvert(false);
    };
    const fermerAvecEchap = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOuvert(false);
    };
    document.addEventListener("mousedown", fermerEnExterieur);
    document.addEventListener("keydown", fermerAvecEchap);
    return () => {
      document.removeEventListener("mousedown", fermerEnExterieur);
      document.removeEventListener("keydown", fermerAvecEchap);
    };
  }, [ouvert]);

  // Fermer le menu quand on change de page.
  useEffect(() => setOuvert(false), [location.pathname]);

  const avatarUrl = urlAvatar(profil.avatarPath);
  const nom = profil.nom || (estPro ? "Compte professionnel" : "Mon compte");
  // L'initiale vient du vrai nom (puis de l'e-mail), jamais du libellé de repli « Mon compte ».
  const initiale = initialeCompte(profil.nom, user?.email);
  // Messages non lus, mis à jour en temps réel (le menu est présent sur toutes les pages connectées).
  const nonLus = useNonLus();
  const nonLusPro = useNonLus("pro");
  const nonLusClient = useNonLus("client");

  const afficherBoutonEspace = variant === "header" && estPro && raccourciEspace;
  // Avec le bouton « Mon espace », la bulle ne compte que les messages reçus en tant que client.
  const compteurBulle = afficherBoutonEspace ? nonLusClient : nonLus;

  async function deconnexion() {
    setOuvert(false);
    await signOut();
    navigate("/", { replace: true });
  }

  const fermer = () => setOuvert(false);
  const element = "flex h-11 items-center gap-3 rounded-md px-3 font-semibold text-ink no-underline hover:bg-nude";

  const bulle = (
    <div ref={menuRef} className={cn("relative", variant === "aside" && "w-full lg:max-w-xs")}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={ouvert}
        aria-label={`Ouvrir les actions du compte de ${nom}${compteurBulle ? ` (${compteurBulle} message${compteurBulle > 1 ? "s" : ""} non lu${compteurBulle > 1 ? "s" : ""})` : ""}`}
        onClick={() => setOuvert((actuel) => !actuel)}
        className={cn(
          "relative flex items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
          variant === "header"
            ? "size-11 border-2 border-raised shadow-card"
            : "h-14 w-full gap-2.5 rounded-md border border-line bg-nude p-2 pr-3 text-left hover:border-prune-soft hover:bg-prune-soft",
        )}
      >
        <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-prune font-semibold text-on-prune">
          {avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" /> : <span>{initiale}</span>}
        </span>
        {variant === "aside" && (
          <span className="min-w-0 flex-1 overflow-hidden text-small">
            <span className="block truncate font-semibold text-ink">{nom}</span>
            <span className="block truncate text-[11px] text-ink-muted">{user?.email}</span>
          </span>
        )}
        {variant === "header" && compteurBulle > 0 && (
          <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-raised bg-prune px-1 text-[10px] font-semibold leading-none text-on-prune">
            {compteurBulle > 9 ? "9+" : compteurBulle}
          </span>
        )}
        {variant === "aside" && (
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="shrink-0 text-ink-muted">
            <path d="M6 9l6 6 6-6" />
          </svg>
        )}
      </button>

      {ouvert && (
        <div
          role="menu"
          className={cn(
            "absolute z-50 overflow-hidden rounded-lg border border-line bg-raised p-1.5 shadow-card",
            estPro && variant === "header" ? "w-72" : "w-64",
            variant === "header" ? "right-0 top-[calc(100%+10px)]" : "bottom-[calc(100%+8px)] left-0",
          )}
        >
          <div className="flex items-center gap-3 border-b border-line px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-ink">{nom}</p>
              <p className="mt-0.5 truncate text-small text-ink-muted">{user?.email}</p>
            </div>
            {estPro && <span className="flex-none rounded-full bg-prune-soft px-2 py-0.5 text-[11px] font-semibold text-prune">Pro</span>}
          </div>

          {estPro && variant === "header" ? (
            <>
              <Link to="/espace/agenda" role="menuitem" onClick={fermer} className={cn(element, "mt-1 gap-3")}>
                <span aria-hidden="true" className="flex size-8 flex-none items-center justify-center rounded-full bg-prune text-on-prune">
                  <IconeEspace taille={16} />
                </span>
                <span className="flex-1">Mon espace pro</span>
                <IconeChevron />
              </Link>
              {/* Raccourcis de l'espace pro : les quatre écrans les plus utilisés. */}
              <div className="grid grid-cols-2 gap-1.5 p-1.5" role="group" aria-label="Mon espace professionnel">
                <Tuile to="/espace/agenda" libelle="Agenda" onClick={fermer} icone={<Icon name="calendar" size={18} />} />
                <Tuile
                  to="/espace/messages"
                  libelle="Messages"
                  onClick={fermer}
                  icone={<IconeMessage taille={18} />}
                  extra={nonLusPro > 0 ? <PastilleNonLus role="pro" className="absolute right-2 top-2" /> : null}
                />
                <Tuile
                  // Tant que la fiche pro n'est pas chargée, la tuile attend au lieu d'envoyer ailleurs.
                  to={monPro?.slug ? `/pros/${monPro.slug}` : null}
                  state={{ depuis: "menu" }}
                  libelle="Ma page publique"
                  onClick={fermer}
                  icone={<Icon name="globe" size={18} />}
                />
                <Tuile to="/espace/fidelite" libelle="Fidélité" onClick={fermer} icone={<IconeType type="cadeau" taille={18} />} />
              </div>
              <span aria-hidden="true" className="mx-1.5 my-1 block h-px bg-line" />
              {nonLusClient > 0 && (
                <Link to="/messages" role="menuitem" onClick={fermer} className={cn(element, "justify-between")}>
                  Messages en tant que client
                  <PastilleNonLus role="client" />
                </Link>
              )}
            </>
          ) : estPro ? null : (
            <>
              {equipe && (
                <Link to="/collaborateur" role="menuitem" onClick={fermer} className={cn(element, "mt-1 justify-between")}>
                  Mon espace équipe
                  <span className="truncate pl-3 text-small text-ink-muted">{equipe.atelier.nom}</span>
                </Link>
              )}
              <Link to="/messages" role="menuitem" onClick={fermer} className={cn(element, !equipe && "mt-1", "justify-between")}>
                Messages
                <PastilleNonLus />
              </Link>
              <Link to="/fidelite" role="menuitem" onClick={fermer} className={element}>
                Mes cartes de fidélité
              </Link>
            </>
          )}

          <Link to="/compte" role="menuitem" onClick={fermer} className={cn(element, estPro && variant === "aside" && "mt-1")}>
            Paramètres du compte
          </Link>
          <Link to={estPro ? "/espace/aide" : "/aide"} role="menuitem" onClick={fermer} className={element}>
            Aide et contact
          </Link>
          <button type="button" role="menuitem" onClick={deconnexion} className={cn(element, "w-full")}>
            Déconnexion
          </button>
        </div>
      )}
    </div>
  );

  if (variant === "aside") return bulle;

  return (
    <div className="flex items-center gap-2">
      {cloche && <Cloche />}
      {afficherBoutonEspace && (
        <Link
          to="/espace/agenda"
          aria-current={dansEspace ? "page" : undefined}
          aria-label={nonLusPro ? `Mon espace, ${nonLusPro} message${nonLusPro > 1 ? "s" : ""} non lu${nonLusPro > 1 ? "s" : ""}` : "Mon espace"}
          className={cn(
            "relative inline-flex size-11 items-center justify-center gap-2 rounded-full border border-line bg-raised text-small font-semibold text-ink no-underline shadow-card transition-colors",
            "hover:border-prune/40 hover:bg-prune-soft/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
            "sm:h-11 sm:w-auto sm:pl-3.5 sm:pr-4",
          )}
        >
          <span className="text-prune">
            <IconeEspace taille={18} />
          </span>
          <span className="hidden sm:inline">Mon espace</span>
          {nonLusPro > 0 && (
            <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-raised bg-prune px-1 text-[10px] font-semibold leading-none text-on-prune">
              {nonLusPro > 9 ? "9+" : nonLusPro}
            </span>
          )}
        </Link>
      )}
      {bulle}
    </div>
  );
}

function Tuile({
  to,
  state,
  libelle,
  icone,
  extra,
  onClick,
}: {
  /** null : destination pas encore connue, la tuile est affichée sans être cliquable. */
  to: string | null;
  state?: unknown;
  libelle: string;
  icone: ReactNode;
  extra?: ReactNode;
  onClick: () => void;
}) {
  if (to === null) {
    return (
      <span
        role="menuitem"
        aria-disabled="true"
        className="relative flex cursor-wait flex-col items-start gap-2 rounded-md bg-surface p-3 text-small font-semibold text-ink-muted"
      >
        <span className="flex size-9 items-center justify-center rounded-full bg-raised text-ink-muted shadow-card">{icone}</span>
        {libelle}
      </span>
    );
  }
  return (
    <Link
      to={to}
      state={state}
      role="menuitem"
      onClick={onClick}
      className="relative flex flex-col items-start gap-2 rounded-md bg-surface p-3 text-small font-semibold text-ink no-underline transition-colors hover:bg-prune-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
    >
      <span className="flex size-9 items-center justify-center rounded-full bg-raised text-prune shadow-card">{icone}</span>
      {libelle}
      {extra}
    </Link>
  );
}

/** Tableau de bord : quatre carrés arrondis. */
function IconeEspace({ taille = 18 }: { taille?: number }) {
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </svg>
  );
}

function IconeChevron() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="flex-none text-ink-muted">
      <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
