/**
 * Découverte de l'espace pro : visites guidées par Gloss (le compagnon) et astuces de chaque page.
 * Les éléments montrés sont repérés par des sélecteurs stables (menu, titres, onglets) : aucune page
 * n'a besoin d'être modifiée. Si un élément est introuvable, la bulle s'affiche au centre de l'écran.
 */

export type Humeur = "salut" | "explique" | "montre" | "content";
export type ModeVisite = "complete" | "express";

export type EtapeVisite = {
  id: string;
  titre: string;
  texte: string;
  humeur: Humeur;
  /** Page à ouvrir pour cette étape. */
  route?: string;
  /** Éléments à mettre en lumière, du plus précis au plus général : le premier visible est retenu. */
  cibles?: string[];
  /** Action proposée à la fin de l'étape. */
  action?: { libelle: string; vers: string };
};

export type Astuce = {
  id: string;
  titre: string;
  texte: string;
  cibles?: string[];
  action?: { libelle: string; vers: string };
};

/* ================================================================== */
/* Repères dans l'espace                                               */
/* ================================================================== */

const MENU = 'nav[aria-label="Espace professionnel"]';
const lienMenu = (adresse: string) => `${MENU} a[href="${adresse}"]`;
const TITRE = "main h1";

export const REPERES = {
  menu: MENU,
  lienMenu,
  titre: TITRE,
  cloche: '[aria-label^="Notifications"]',
  pagePublique: `${MENU} a[href^="/pros/"]`,
  ongletsCarte: '[role="tablist"][aria-label="Gestion de la carte"]',
  ongletPromotions: "#onglet-promotions",
  organisationHoraires: '[role="radiogroup"][aria-label="Organisation des horaires"]',
  joursOuverture: '[role="group"][aria-label="Jours d\'ouverture"]',
  reglagesPage: '[role="tablist"][aria-label="Réglages"]',
  sectionsReglages: 'nav[aria-label="Sections des réglages"]',
  ongletsFidelite: '[role="tablist"][aria-label="Fidélité"]',
  facturation: '[role="radiogroup"][aria-label="Facturation"]',
  monAbonnement: 'section[aria-label="Votre abonnement"]',
  filtresPortfolio: 'main [role="group"][aria-label="Filtrer"]',
  affichageAgenda: 'main [role="group"][aria-label="Affichage"]',
  membresEquipe: 'ul[aria-label="Membres de l\'équipe"]',
  reglagesWidget: 'section[aria-label="Réglages du widget"]',
  contactAide: 'aside[aria-label="Contacter l\'équipe"]',
} as const;

/* ================================================================== */
/* Visites                                                             */
/* ================================================================== */

const ETAPES: Record<string, EtapeVisite> = {
  /* Accueil ---------------------------------------------------------- */
  bienvenue: {
    id: "bienvenue",
    titre: "Bonjour, je suis Gloss",
    texte:
      "Je vous fais visiter votre espace Prestia, rubrique par rubrique. En quelques minutes, vous saurez où tout se trouve et par quoi commencer. Vous pouvez quitter la visite à tout moment, et la reprendre plus tard.",
    humeur: "salut",
  },
  bienvenueExpress: {
    id: "bienvenue",
    titre: "Bonjour, je suis Gloss",
    texte: "Une visite éclair de l'essentiel : ce qu'il faut régler pour recevoir vos premières réservations en ligne.",
    humeur: "salut",
  },
  menu: {
    id: "menu",
    titre: "Votre espace en un coup d'œil",
    texte:
      "Tout est rangé en quatre familles : le quotidien, votre offre, votre vitrine et votre compte. Touchez le nom d'une famille pour la replier. Sur téléphone, le bouton « Menu » ouvre tout le menu.",
    humeur: "montre",
    cibles: [MENU],
  },

  /* Au quotidien ----------------------------------------------------- */
  agenda: {
    id: "agenda",
    titre: "L'agenda",
    texte:
      "Les rendez-vous pris en ligne s'y ajoutent tout seuls. Notez aussi ceux pris par téléphone, et bloquez un moment pour vous. Passez du jour à la semaine selon ce que vous préparez.",
    humeur: "explique",
    route: "/espace/agenda",
    cibles: [REPERES.affichageAgenda, TITRE],
  },
  messages: {
    id: "messages",
    titre: "La messagerie",
    texte: "Vos clients peuvent vous écrire avant ou après un rendez-vous. Vous répondez d'ici, et une pastille dans le menu vous signale les messages non lus.",
    humeur: "explique",
    route: "/espace/messages",
    cibles: [TITRE, lienMenu("/espace/messages")],
  },
  clients: {
    id: "clients",
    titre: "Vos clients",
    texte:
      "Une fiche par client, créée automatiquement à sa première réservation : coordonnées, historique, prestation habituelle, notes personnelles.",
    humeur: "explique",
    route: "/espace/clientes",
    cibles: [TITRE, lienMenu("/espace/clientes")],
  },
  equipe: {
    id: "equipe",
    titre: "Votre équipe",
    texte:
      "Vous travaillez à plusieurs ? Ajoutez vos collaborateurs avec leurs horaires et leurs prestations. Vos clients choisissent avec qui réserver, et chacun retrouve son agenda sur son propre compte.",
    humeur: "montre",
    route: "/espace/equipe",
    cibles: [REPERES.membresEquipe, TITRE],
  },
  notifications: {
    id: "notifications",
    titre: "Les notifications",
    texte: "Nouvelle réservation, annulation, message : la cloche vous prévient. Vous choisissez ce qui vous est signalé.",
    humeur: "montre",
    cibles: [REPERES.cloche],
  },

  /* Votre offre ------------------------------------------------------ */
  prestations: {
    id: "prestations",
    titre: "Votre carte de prestations",
    texte:
      "Créez vos prestations avec leur durée, leur prix et leurs options (nail art, dépose…) : ce sont elles que vos clients réservent. Rangez-les par catégorie pour une carte claire.",
    humeur: "montre",
    route: "/espace/prestations",
    cibles: [REPERES.ongletsCarte, TITRE],
  },
  promotions: {
    id: "promotions",
    titre: "Les promotions",
    texte:
      "Une offre pour Noël, un lancement, un creux à remplir : choisissez la remise et la période, la promotion démarre et s'arrête toute seule. Vos clients voient le prix barré.",
    humeur: "explique",
    route: "/espace/prestations",
    cibles: [REPERES.ongletPromotions, REPERES.ongletsCarte],
  },
  horaires: {
    id: "horaires",
    titre: "Horaires et congés",
    texte:
      "Indiquez vos jours et heures d'ouverture, avec vos pauses. Ajoutez vos congés ou une fermeture exceptionnelle : ces moments disparaissent aussitôt de la réservation en ligne.",
    humeur: "montre",
    route: "/espace/horaires",
    cibles: [REPERES.organisationHoraires, REPERES.joursOuverture, TITRE],
  },
  fidelite: {
    id: "fidelite",
    titre: "La fidélité",
    texte: "Une carte de fidélité automatique : des points à chaque visite, des récompenses que vous choisissez. Vos clients la retrouvent dans leur compte.",
    humeur: "montre",
    route: "/espace/fidelite",
    cibles: [REPERES.ongletsFidelite, TITRE],
  },

  /* Votre vitrine ---------------------------------------------------- */
  pagePublique: {
    id: "page-publique",
    titre: "Votre page publique",
    texte:
      "C'est votre vitrine : prestations, photos, disponibilités et réservation en ligne, sans compte pour vos clients. Partagez son lien sur Instagram, dans votre bio ou par message.",
    humeur: "montre",
    cibles: [REPERES.pagePublique, MENU],
  },
  personnaliser: {
    id: "personnaliser",
    titre: "Une page à votre image",
    texte:
      "Ordre des sections, en-tête, couleurs, polices… Essayez librement, l'aperçu montre le résultat tout de suite. La mise en ligne fait partie de la formule Signature.",
    humeur: "explique",
    route: "/espace/personnaliser",
    cibles: [REPERES.reglagesPage, TITRE],
  },
  portfolio: {
    id: "portfolio",
    titre: "Le portfolio",
    texte: "Vos plus belles réalisations, montrées sur votre page. Celles que vous mettez à la une apparaissent en premier.",
    humeur: "montre",
    route: "/espace/portfolio",
    cibles: [REPERES.filtresPortfolio, TITRE],
  },
  studio: {
    id: "studio",
    titre: "Le Studio",
    texte:
      "Créez vos visuels Instagram et TikTok sans logiciel : votre carte des prestations, ou la photo d'une pose avec votre @ et celui de votre cliente. Partez d'un modèle, ajustez, l'image est prête à publier.",
    humeur: "explique",
    route: "/espace/studio",
    cibles: [TITRE, lienMenu("/espace/studio")],
  },
  widget: {
    id: "widget",
    titre: "Le widget de réservation",
    texte:
      "Vous avez déjà un site ? Ajoutez-y la réservation Prestia : réglez le contenu et le style, puis copiez le code depuis l'onglet Code. Vos clients réservent sans quitter votre site.",
    humeur: "montre",
    route: "/espace/widget",
    cibles: [REPERES.reglagesWidget, TITRE],
  },

  /* Votre compte ----------------------------------------------------- */
  reglages: {
    id: "reglages",
    titre: "Vos règles et vos rappels",
    texte:
      "L'adresse de votre page, le délai minimum avant un rendez-vous, vos conditions d'annulation, et les rappels envoyés à vos clients avant leur rendez-vous : c'est ici que vous fixez vos règles.",
    humeur: "explique",
    route: "/espace/reglages",
    cibles: [REPERES.sectionsReglages, TITRE],
  },
  abonnement: {
    id: "abonnement",
    titre: "Votre abonnement",
    texte:
      "Votre formule, ce qu'elle comprend et ce que Signature ajoute. Le paiement se fait par carte, en toute sécurité, et « Gérer mon abonnement » vous donne vos factures et votre carte enregistrée.",
    humeur: "explique",
    route: "/espace/abonnement",
    cibles: [REPERES.monAbonnement, REPERES.facturation, TITRE],
  },
  aide: {
    id: "aide",
    titre: "Aide et contact",
    texte:
      "Une question ? Les réponses aux questions courantes sont ici. Sinon, écrivez-moi : votre demande arrive directement à l'équipe Prestia, et vous suivez la réponse depuis cette page.",
    humeur: "explique",
    route: "/espace/aide",
    cibles: [REPERES.contactAide, TITRE],
  },

  /* Fin -------------------------------------------------------------- */
  fin: {
    id: "fin",
    titre: "Vous avez fait le tour",
    texte:
      "Je reste en bas de l'écran : touchez-moi pour lire les astuces de la page où vous êtes, refaire cette visite ou signaler un problème. Pour bien démarrer, commencez par votre carte de prestations.",
    humeur: "content",
    action: { libelle: "Créer mes prestations", vers: "/espace/prestations" },
  },
};

export const VISITES: Record<ModeVisite, { libelle: string; description: string; duree: string; etapes: EtapeVisite[] }> = {
  complete: {
    libelle: "Visite complète",
    description: "Chaque rubrique en détail : agenda, équipe, carte, page publique, Studio, widget, abonnement…",
    duree: "6 min environ",
    etapes: [
      ETAPES.bienvenue,
      ETAPES.menu,
      // Au quotidien
      ETAPES.agenda,
      ETAPES.messages,
      ETAPES.clients,
      ETAPES.equipe,
      ETAPES.notifications,
      // Votre offre
      ETAPES.prestations,
      ETAPES.promotions,
      ETAPES.horaires,
      ETAPES.fidelite,
      // Votre vitrine
      ETAPES.pagePublique,
      ETAPES.personnaliser,
      ETAPES.portfolio,
      ETAPES.studio,
      ETAPES.widget,
      // Votre compte
      ETAPES.reglages,
      ETAPES.abonnement,
      ETAPES.aide,
      ETAPES.fin,
    ],
  },
  express: {
    libelle: "Visite express",
    description: "L'essentiel pour commencer à recevoir des réservations.",
    duree: "1 min",
    etapes: [ETAPES.bienvenueExpress, ETAPES.prestations, ETAPES.horaires, ETAPES.reglages, ETAPES.pagePublique, ETAPES.agenda, ETAPES.fin],
  },
};

/* ================================================================== */
/* Astuces de chaque page                                              */
/* ================================================================== */

export const ASTUCES: Record<string, Astuce[]> = {
  "/espace/agenda": [
    {
      id: "agenda-telephone",
      titre: "Un rendez-vous pris par téléphone",
      texte: "Ajoutez-le aussi ici : le créneau ne sera plus proposé en ligne, et vous évitez les doublons.",
    },
    {
      id: "agenda-en-ligne",
      titre: "Les réservations arrivent toutes seules",
      texte: "Chaque réservation faite sur votre page apparaît dans l'agenda, et la cloche vous prévient.",
      cibles: [REPERES.cloche],
    },
  ],
  "/espace/prestations": [
    {
      id: "prestations-duree",
      titre: "La durée décide des créneaux",
      texte: "Les créneaux proposés à vos clients dépendent de la durée de chaque prestation. Ajoutez un temps de pause si vous avez besoin de souffler entre deux rendez-vous.",
      cibles: [REPERES.ongletsCarte],
    },
    {
      id: "prestations-masquer",
      titre: "Masquer sans supprimer",
      texte: "Une prestation saisonnière ? Désactivez « Proposée en ligne » : elle reste dans votre carte sans être réservable.",
    },
    {
      id: "prestations-promotions",
      titre: "Lancer une promotion",
      texte: "L'onglet Promotions vous permet de baisser un prix pour une période, avec un motif affiché à vos clients.",
      cibles: [REPERES.ongletPromotions],
    },
  ],
  "/espace/horaires": [
    {
      id: "horaires-pause",
      titre: "Une pause le midi",
      texte: "Choisissez « Horaires différents selon les jours » pour ajouter une pause ou des horaires propres à chaque jour.",
      cibles: [REPERES.organisationHoraires],
    },
    {
      id: "horaires-conges",
      titre: "Partir en congés l'esprit léger",
      texte: "Ajoutez vos congés dès que vous les connaissez : vos clients ne pourront pas réserver pendant cette période.",
    },
  ],
  "/espace/reglages": [
    {
      id: "reglages-delai",
      titre: "Pas de réservation de dernière minute",
      texte: "Le délai minimum empêche qu'on réserve un créneau qui commence dans moins de quelques heures.",
    },
    {
      id: "reglages-adresse",
      titre: "Une adresse facile à retenir",
      texte: "Choisissez l'adresse de votre page (par exemple /pros/atelier-lea) : c'est elle que vous partagerez.",
    },
    {
      id: "reglages-rappels",
      titre: "Moins de rendez-vous oubliés",
      texte: "Dans « E-mails et rappels », choisissez quand vos clients reçoivent un rappel (48 h, la veille ou 2 h avant), et ajoutez un second rappel si vous le souhaitez.",
      cibles: [REPERES.sectionsReglages],
    },
  ],
  "/espace/equipe": [
    {
      id: "equipe-acces",
      titre: "Chacun son accès",
      texte: "Ajoutez l'e-mail d'un collaborateur dans sa fiche, puis envoyez-lui l'invitation : il retrouvera son agenda et ses clients sur son propre compte.",
      cibles: [REPERES.membresEquipe],
    },
    {
      id: "equipe-planning",
      titre: "Qui reçoit qui",
      texte: "Le planning en bas de page montre la semaine de toute l'équipe. Un rendez-vous peut y être confié à un autre collaborateur.",
    },
  ],
  "/espace/studio": [
    {
      id: "studio-modele",
      titre: "Un modèle, puis vos retouches",
      texte: "Commencez en mode Rapide avec un modèle, puis passez en mode Libre pour placer vous-même chaque texte et chaque photo.",
    },
    {
      id: "studio-story",
      titre: "Votre carte en story",
      texte: "Épinglez le visuel de votre carte des prestations en story à la une : vos tarifs restent toujours à portée de vos abonnés.",
    },
  ],
  "/espace/widget": [
    {
      id: "widget-domaines",
      titre: "Votre site seulement",
      texte: "Dans l'onglet Intégration, indiquez l'adresse de votre site : le widget ne s'affichera nulle part ailleurs.",
      cibles: [REPERES.reglagesWidget],
    },
    {
      id: "widget-style",
      titre: "Le même style que votre page",
      texte: "Dans l'onglet Style, reprenez en un clic les couleurs de votre page personnalisée.",
    },
  ],
  "/espace/aide": [
    {
      id: "aide-probleme",
      titre: "Signaler un problème",
      texte: "Un souci sur une page ? Touchez-moi depuis cette page puis « Signaler un problème » : l'équipe saura exactement où regarder.",
    },
  ],
  "/espace/portfolio": [
    {
      id: "portfolio-une",
      titre: "Vos photos à la une",
      texte: "Mettez à la une vos trois ou quatre plus belles réalisations : ce sont elles que vos futurs clients voient en premier.",
      cibles: [REPERES.filtresPortfolio],
    },
  ],
  "/espace/clientes": [
    {
      id: "clients-notes",
      titre: "Notez ce qui compte",
      texte: "Forme préférée, allergies, couleur fétiche : les notes de la fiche vous aident à accueillir chaque client comme un habitué.",
    },
  ],
  "/espace/messages": [
    {
      id: "messages-reactivite",
      titre: "Répondre vite rassure",
      texte: "Les clients qui hésitent écrivent souvent avant de réserver. Une réponse rapide transforme une question en rendez-vous.",
    },
  ],
  "/espace/fidelite": [
    {
      id: "fidelite-recompense",
      titre: "Une récompense qui donne envie",
      texte: "Une option offerte ou une remise au bout de quelques visites suffit à faire revenir vos clients.",
      cibles: [REPERES.ongletsFidelite],
    },
  ],
  "/espace/personnaliser": [
    {
      id: "personnaliser-essai",
      titre: "Essayez sans risque",
      texte: "Tout ce que vous changez ici reste un brouillon : votre page en ligne ne bouge pas tant que vous ne publiez pas.",
      cibles: [REPERES.reglagesPage],
    },
  ],
  "/espace/abonnement": [
    {
      id: "abonnement-annuel",
      titre: "Deux mois offerts",
      texte: "La facturation annuelle revient à dix mois payés pour douze.",
      cibles: [REPERES.facturation],
    },
    {
      id: "abonnement-gerer",
      titre: "Vos factures en un clic",
      texte: "« Gérer mon abonnement » ouvre votre espace de paiement : factures, carte enregistrée, arrêt de l'abonnement.",
      cibles: [REPERES.monAbonnement],
    },
  ],
};

/** Astuces de la page ouverte (la page la plus précise l'emporte). */
export function astucesDe(chemin: string): Astuce[] {
  const cle = Object.keys(ASTUCES)
    .filter((c) => chemin === c || chemin.startsWith(`${c}/`))
    .sort((a, b) => b.length - a.length)[0];
  return cle ? ASTUCES[cle] : [];
}

/* ================================================================== */
/* Progression                                                         */
/* ================================================================== */

export type EtatDecouverte = {
  /** Accueil déjà proposé (le pro a choisi une visite ou « plus tard »). */
  proposeeLe: string | null;
  /** Visite en cours (null : aucune). */
  mode: ModeVisite | null;
  etape: number;
  termineeLe: string | null;
  astucesVues: string[];
  /** Bulles d'astuces affichées d'elles-mêmes à l'ouverture d'une page. */
  astucesAuto: boolean;
};

export const ETAT_INITIAL: EtatDecouverte = { proposeeLe: null, mode: null, etape: 0, termineeLe: null, astucesVues: [], astucesAuto: true };

/** Lecture sûre d'un état enregistré (base ou navigateur). */
export function lireEtat(brut: unknown): EtatDecouverte {
  const o = (brut && typeof brut === "object" ? brut : {}) as Record<string, unknown>;
  const mode = o.mode === "complete" || o.mode === "express" ? o.mode : null;
  const etape = Number.isInteger(o.etape) ? Math.max(0, Math.min(Number(o.etape), mode ? VISITES[mode].etapes.length - 1 : 0)) : 0;
  return {
    proposeeLe: typeof o.proposeeLe === "string" ? o.proposeeLe : null,
    mode,
    etape: mode ? etape : 0,
    termineeLe: typeof o.termineeLe === "string" ? o.termineeLe : null,
    astucesVues: Array.isArray(o.astucesVues) ? [...new Set(o.astucesVues.filter((a): a is string => typeof a === "string"))].slice(0, 300) : [],
    astucesAuto: typeof o.astucesAuto === "boolean" ? o.astucesAuto : true,
  };
}

/* ================================================================== */
/* Placement des bulles                                                */
/* ================================================================== */

export type Rect = { top: number; left: number; width: number; height: number };
export type Placement = { top: number; left: number; cote: "dessous" | "dessus" | "centre" };

const MARGE = 16;
const ECART = 14;

/**
 * Où poser une bulle de largeur × hauteur près de l'élément ciblé, sans sortir de l'écran :
 * dessous si la place le permet, sinon dessus, sinon au centre.
 */
export function placerBulle(cible: Rect | null, bulle: { largeur: number; hauteur: number }, ecran: { largeur: number; hauteur: number }): Placement {
  const centre: Placement = {
    top: Math.max(MARGE, (ecran.hauteur - bulle.hauteur) / 2),
    left: Math.max(MARGE, (ecran.largeur - bulle.largeur) / 2),
    cote: "centre",
  };
  if (!cible) return centre;
  const left = Math.min(Math.max(MARGE, cible.left + cible.width / 2 - bulle.largeur / 2), Math.max(MARGE, ecran.largeur - bulle.largeur - MARGE));
  const dessous = cible.top + cible.height + ECART;
  if (dessous + bulle.hauteur <= ecran.hauteur - MARGE) return { top: dessous, left, cote: "dessous" };
  const dessus = cible.top - ECART - bulle.hauteur;
  if (dessus >= MARGE) return { top: dessus, left, cote: "dessus" };
  // Élément très haut (menu latéral) : à côté, à droite si possible.
  const aDroite = cible.left + cible.width + ECART;
  if (aDroite + bulle.largeur <= ecran.largeur - MARGE) {
    return { top: Math.min(Math.max(MARGE, cible.top), ecran.hauteur - bulle.hauteur - MARGE), left: aDroite, cote: "dessous" };
  }
  return centre;
}
