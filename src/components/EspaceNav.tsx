import { Link, useLocation } from "react-router";
import { Logo } from "@/components/Logo";
import { Icon, type IconName } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { useMyPro } from "@/hooks/useMyPro";
import { AccountMenu } from "@/components/AccountMenu";
import { Cloche } from "@/components/notifications/Cloche";
import { PastilleNonLus } from "@/components/messagerie/PastilleNonLus";
import { IconeMessage } from "@/components/messagerie/outils";
import { IconeType } from "@/components/fidelite/RecompensePanneau";
import { useEffect, useId, useState, type ReactNode } from "react";

type LienNav = {
  href: string;
  label: string;
  icon?: IconName;
  /** Icône propre à Prestia, quand la bibliothèque n'en a pas d'équivalent. */
  icone?: ReactNode;
  /** Élément affiché à droite du libellé (compteur…). */
  extra?: ReactNode;
  /** Transmis à la page ouverte (ex. pour le bouton retour de la page publique). */
  state?: unknown;
};

/** Pinceau : personnalisation de la page publique (absent de la bibliothèque d'icônes). */
function IconePersonnaliser({ taille = 18 }: { taille?: number }) {
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18.4 3.6a2 2 0 0 1 2.8 2.8l-8.5 8.5-3.6.8.8-3.6 8.5-8.5Z" />
      <path d="M9.1 15.2c-1.7-.4-3.4.6-3.9 2.3-.3 1.1-.9 2-2.2 2.5 2.4 1.3 5.6.9 6.9-1.2.6-1 .5-2.3-.1-3.3" />
    </svg>
  );
}

/** Diamant : abonnement et formules. */
function IconeAbonnement({ taille = 18 }: { taille?: number }) {
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3h12l4 6-10 12L2 9l4-6Z" />
      <path d="M2 9h20M12 21 8 9l4-6 4 6-4 12" />
    </svg>
  );
}

/** Cadre photo et étincelle : le Studio (visuels Instagram et TikTok). */
function IconeStudio({ taille = 18 }: { taille?: number }) {
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="14" height="16" rx="2.5" />
      <path d="m3 17 4-4 3 3 2.5-2.5L17 18" />
      <path d="M19.5 2.5v4M17.5 4.5h4" />
    </svg>
  );
}

/** Fenêtre de site avec un calendrier : le widget de réservation. */
function IconeWidget({ taille = 18 }: { taille?: number }) {
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2.5" y="3.5" width="19" height="17" rx="2.5" />
      <path d="M2.5 8h19" />
      <path d="M6 5.75h.01M8.5 5.75h.01" />
      <path d="M8 12.5h3M8 16h3M14 12.5h2M14 16h2" />
    </svg>
  );
}

/** Trois silhouettes : l'équipe du salon (collaborateurs). */
function IconeEquipe({ taille = 18 }: { taille?: number }) {
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="3" />
      <path d="M6.5 20a5.5 5.5 0 0 1 11 0" />
      <circle cx="5" cy="10" r="2" />
      <path d="M1.5 18a3.5 3.5 0 0 1 4.5-3.4" />
      <circle cx="19" cy="10" r="2" />
      <path d="M22.5 18a3.5 3.5 0 0 0-4.5-3.4" />
    </svg>
  );
}

/** Bulle de dialogue : aide et contact (Gloss). */
function IconeAide({ taille = 18 }: { taille?: number }) {
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12a8.5 8.5 0 0 1-12.4 7.6L3 21l1.4-5.6A8.5 8.5 0 1 1 21 12Z" />
      <path d="M9.8 9.6a2.3 2.3 0 0 1 4.4.9c0 1.5-2.2 2-2.2 3.2" />
      <path d="M12 16.6h.01" />
    </svg>
  );
}

type Groupe = { id: string; titre: string; liens: LienNav[] };

const CLE_REPLIS = "prestia-menu-espace-replis";

function lireReplis(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_REPLIS) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Actif aussi sur les sous-pages (ex. /espace/messages/:conversationId). */
const estActif = (href: string, pathname: string) => pathname === href || (href.startsWith("/espace/") && pathname.startsWith(`${href}/`));

/**
 * Navigation de l'espace pro, rangée en catégories.
 * Ordinateur : menu latéral ; chaque catégorie se replie (choix gardé sur l'appareil) ;
 * celle de la page ouverte se déplie à l'arrivée, puis se replie à la demande. Téléphone : un bouton « Menu » (page en cours, messages non lus)
 * ouvre les catégories en tuiles. Les liens existent une seule fois : la visite de Gloss les retrouve.
 */
export function EspaceNav() {
  const { pathname } = useLocation();
  const { data: pro } = useMyPro();
  const [ouvert, setOuvert] = useState(false);
  const [replis, setReplis] = useState<string[]>(lireReplis);
  const idMenu = useId();

  const groupes: Groupe[] = [
    {
      id: "quotidien",
      titre: "Au quotidien",
      liens: [
        { href: "/espace/agenda", label: "Agenda", icon: "calendar" },
        {
          href: "/espace/messages",
          label: "Messages",
          icone: <IconeMessage taille={18} />,
          extra: <PastilleNonLus role="pro" className="ml-auto" />,
        },
        { href: "/espace/clientes", label: "Clients", icon: "users" },
        { href: "/espace/equipe", label: "Équipe", icone: <IconeEquipe /> },
      ],
    },
    {
      id: "offre",
      titre: "Votre offre",
      liens: [
        { href: "/espace/prestations", label: "Prestations", icon: "list" },
        { href: "/espace/horaires", label: "Horaires et congés", icon: "clock" },
        { href: "/espace/fidelite", label: "Fidélité", icone: <IconeType type="cadeau" taille={18} /> },
      ],
    },
    {
      id: "vitrine",
      titre: "Votre vitrine",
      liens: [
        ...(pro ? [{ href: `/pros/${pro.slug}`, label: "Ma page publique", icon: "globe" as IconName, state: { depuis: "espace" } }] : []),
        { href: "/espace/personnaliser", label: "Personnaliser ma page", icone: <IconePersonnaliser /> },
        { href: "/espace/portfolio", label: "Portfolio", icon: "image" },
        { href: "/espace/studio", label: "Studio", icone: <IconeStudio /> },
        { href: "/espace/widget", label: "Widget de réservation", icone: <IconeWidget /> },
      ],
    },
    {
      id: "compte",
      titre: "Votre compte",
      liens: [
        { href: "/espace/reglages", label: "Réglages", icon: "settings" },
        { href: "/espace/abonnement", label: "Abonnement", icone: <IconeAbonnement /> },
        { href: "/espace/aide", label: "Aide et contact", icone: <IconeAide /> },
      ],
    },
  ];
  const marketplace: LienNav = { href: "/", label: "Marketplace", icon: "search" };
  const courant = groupes.flatMap((g) => g.liens).find((l) => estActif(l.href, pathname));

  const enregistrer = (suivants: string[]) => {
    try {
      localStorage.setItem(CLE_REPLIS, JSON.stringify(suivants));
    } catch {
      /* stockage refusé : le choix vaut pour cette visite */
    }
    return suivants;
  };

  const groupeActif = groupes.find((g) => g.liens.some((l) => estActif(l.href, pathname)))?.id;

  // Une page ouverte depuis le menu le referme (téléphone).
  useEffect(() => setOuvert(false), [pathname]);

  // En arrivant sur une page, sa catégorie se déplie ; on peut ensuite la replier.
  useEffect(() => {
    if (groupeActif) setReplis((avant) => (avant.includes(groupeActif) ? enregistrer(avant.filter((x) => x !== groupeActif)) : avant));
  }, [pathname, groupeActif]);

  const basculer = (id: string) =>
    setReplis((avant) => enregistrer(avant.includes(id) ? avant.filter((x) => x !== id) : [...avant, id]));

  const lien = (l: LienNav, discret = false) => {
    const actif = estActif(l.href, pathname);
    return (
      <li key={l.href}>
        <Link
          to={l.href}
          state={l.state}
          aria-current={actif ? "page" : undefined}
          className={cn(
            // Hauteur minimale plutôt que fixe : un libellé long passe sur deux lignes au lieu de sortir du menu.
            "group/lien relative flex min-h-10 items-center gap-3 rounded-md px-3 py-2 text-[15px] no-underline transition-colors lg:min-h-9 lg:py-1.5",
            actif ? "bg-prune-soft font-semibold text-ink" : cn("hover:bg-nude", discret ? "text-ink-muted" : "text-ink"),
          )}
        >
          {actif && <span aria-hidden="true" className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-prune" />}
          {l.icone ? (
            <span className={cn("flex shrink-0", actif ? "text-prune" : "text-ink-muted group-hover/lien:text-ink")}>{l.icone}</span>
          ) : (
            l.icon && <Icon name={l.icon} size={18} className={actif ? "text-prune" : "text-ink-muted"} />
          )}
          <span className="min-w-0 leading-tight [text-wrap:balance]">{l.label}</span>
          {l.extra}
        </Link>
      </li>
    );
  };

  // lg:z-30 : la navigation collée forme sa propre couche ; sans z-index, le contenu de la page
  // (onglets, barres collées) passerait par-dessus le panneau des notifications qui en sort.
  return (
    <aside className="relative z-30 border-b border-line bg-raised lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between gap-3 px-4 pt-4 lg:pb-4 lg:pl-7 lg:pr-4 lg:pt-6">
        <Logo href="/" />
        <Cloche alignement="gauche" />
      </div>

      <nav aria-label="Espace professionnel" className="px-3 pb-3 pt-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-4 lg:pb-4 lg:pt-0">
        {/* Téléphone : la page en cours, et tout le menu sur demande. */}
        <button
          type="button"
          aria-expanded={ouvert}
          aria-controls={idMenu}
          onClick={() => setOuvert((o) => !o)}
          className="flex h-12 w-full items-center gap-3 rounded-md border border-line bg-surface px-3 text-left lg:hidden"
        >
          <span aria-hidden="true" className="flex size-5 flex-col justify-center gap-[4px]">
            <span className={cn("h-0.5 w-5 rounded-full bg-ink transition-transform", ouvert && "translate-y-[6px] rotate-45")} />
            <span className={cn("h-0.5 w-5 rounded-full bg-ink transition-opacity", ouvert && "opacity-0")} />
            <span className={cn("h-0.5 w-5 rounded-full bg-ink transition-transform", ouvert && "-translate-y-[6px] -rotate-45")} />
          </span>
          <span className="min-w-0 flex-1 truncate">
            <span className="font-semibold text-ink">Menu</span>
            {courant && <span className="text-ink-muted"> · {courant.label}</span>}
          </span>
          {!ouvert && <PastilleNonLus role="pro" />}
        </button>

        <div id={idMenu} className={cn("mt-3 lg:mt-0 lg:block", ouvert ? "block" : "hidden")}>
          {groupes.map((g) => {
            const replie = replis.includes(g.id);
            const idTitre = `${idMenu}-${g.id}`;
            return (
              <section key={g.id} aria-labelledby={idTitre} className="mt-4 first:mt-0 lg:mt-4">
                <h2 className="m-0">
                  <button
                    id={idTitre}
                    type="button"
                    aria-expanded={!replie}
                    onClick={() => basculer(g.id)}
                    className="group/titre flex w-full items-center justify-between gap-2 rounded-sm px-3 py-1 text-left text-label uppercase tracking-[0.14em] text-ink-muted transition-colors hover:text-ink"
                  >
                    {g.titre}
                    <svg
                      aria-hidden="true"
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={cn("opacity-0 transition-[transform,opacity] group-hover/titre:opacity-100 group-focus-visible/titre:opacity-100", replie ? "-rotate-90 opacity-100" : "")}
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>
                </h2>
                {!replie && <ul className="mt-1 grid grid-cols-2 gap-1 sm:grid-cols-3 lg:flex lg:flex-col lg:gap-0.5">{g.liens.map((l) => lien(l))}</ul>}
              </section>
            );
          })}
          <ul className="mt-4 border-t border-line pt-3">{lien(marketplace, true)}</ul>
        </div>
      </nav>
      {/* Bandeau inférieur : profil + déconnexion (toujours visible sur ordinateur ; sur téléphone, dans le menu ouvert) */}
      <div className={cn("flex-col items-center border-t border-line bg-raised p-4 lg:mt-auto lg:flex lg:flex-none", ouvert ? "flex" : "hidden")}>
        <AccountMenu variant="aside" />
      </div>
    </aside>
  );
}
