/**
 * Connexion avec un compte externe : Google et Apple.
 *
 * Ajouter un fournisseur plus tard (Apple, Facebook…) :
 * 1. l'activer dans Supabase (Authentication > Sign In / Providers) ;
 * 2. l'ajouter au type `Fournisseur`, à `FOURNISSEURS` et à `ORDRE_FOURNISSEURS` ;
 * 3. déposer son logo officiel dans public/marques/.
 * Les boutons, la page de retour, le choix du profil et la page Compte suivent sans autre changement.
 */

export type Fournisseur = "google" | "apple";
/** Rôle tel que la base le range dans profiles. */
export type RoleInscription = "pro" | "client";
/** Rôle tel que les pages d'inscription le manipulent (« cliente » dans SignupPage). */
export type RoleSaisi = RoleInscription | "cliente";

export const normaliserRole = (role: unknown): RoleInscription | undefined =>
  role === "pro" ? "pro" : role === "client" || role === "cliente" ? "client" : undefined;

type DefinitionFournisseur = {
  nom: string;
  /** Logo officiel affiché dans le bouton, servi depuis public/ (voir les guides de configuration). */
  logo: string;
  /** Logo seul, pour la liste des moyens de connexion de la page Compte. */
  icone: string;
  /**
   * Apparence imposée par le fournisseur :
   * - « icone » : petit logo devant le titre, couleurs de Prestia (Google) ;
   * - « noir-sur-blanc » : fond blanc, titre et contour noirs, logo à la hauteur du bouton (règles d'Apple).
   */
  apparence: "icone" | "noir-sur-blanc";
  /** Le fournisseur donne-t-il le nom de la personne ? Sinon, il est demandé au retour. */
  donneLeNom: boolean;
  /** Paramètres ajoutés à la page de connexion du fournisseur. */
  parametres?: Record<string, string>;
};

export const FOURNISSEURS: Record<Fournisseur, DefinitionFournisseur> = {
  // « select_account » : Google propose toujours de choisir le compte, utile sur un appareil partagé.
  google: {
    nom: "Google",
    logo: "/marques/google.svg",
    icone: "/marques/google.svg",
    apparence: "icone",
    donneLeNom: true,
    parametres: { prompt: "select_account" },
  },
  // Apple ne transmet ni le nom ni, si la personne le choisit, sa vraie adresse (adresse relais masquée).
  apple: {
    nom: "Apple",
    logo: "/marques/apple.svg",
    icone: "/marques/apple-icone.svg",
    apparence: "noir-sur-blanc",
    donneLeNom: false,
  },
};

/** Ordre d'affichage des boutons (tous de la même taille, comme l'exige Apple). */
export const ORDRE_FOURNISSEURS: Fournisseur[] = ["google", "apple"];

export const estFournisseur = (valeur: unknown): valeur is Fournisseur =>
  typeof valeur === "string" && (ORDRE_FOURNISSEURS as string[]).includes(valeur);

/** Page où le fournisseur renvoie, à déclarer dans les « Redirect URLs » de Supabase. */
export const CHEMIN_RETOUR = "/connexion/retour";

export const libelleBouton = (f: Fournisseur) => `Continuer avec ${FOURNISSEURS[f].nom}`;

/** « Ouverture de Google… », « Ouverture d'Apple… ». */
export const libelleOuverture = (f: Fournisseur) => {
  const nom = FOURNISSEURS[f].nom;
  return /^[aeiouyhâàéèêîôû]/i.test(nom) ? `Ouverture d'${nom}…` : `Ouverture de ${nom}…`;
};

/* ------------------------------------------------------------------ */
/* Intention : ce que la personne faisait avant de partir chez Google  */
/* ------------------------------------------------------------------ */

export type Intention = {
  action: "connexion" | "liaison";
  fournisseur: Fournisseur;
  /** Profil choisi sur la page d'inscription : appliqué sans redemander. */
  role?: RoleInscription;
  /** Page à rouvrir au retour (page protégée demandée avant la connexion, page Compte…). */
  suite?: string;
  /** Nom saisi sur la page d'inscription : utile quand le fournisseur ne le donne pas (Apple). */
  nom?: string;
  le: number;
};

const CLE_INTENTION = "prestia-connexion-sociale";
/** Au-delà, l'intention est périmée (onglet abandonné puis rouvert). */
const DUREE_INTENTION_MS = 30 * 60_000;

type Stockage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const stockageSession = (): Stockage | null => {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
};

export function memoriserIntention(intention: Omit<Intention, "le">, maintenant = Date.now(), stockage = stockageSession()) {
  try {
    stockage?.setItem(CLE_INTENTION, JSON.stringify({ ...intention, le: maintenant }));
  } catch {
    // Stockage plein ou interdit : la connexion marche quand même, sans retour vers la page d'origine.
  }
}

export function lireIntention(maintenant = Date.now(), stockage = stockageSession()): Intention | null {
  try {
    const brut = stockage?.getItem(CLE_INTENTION);
    if (!brut) return null;
    const v = JSON.parse(brut) as Partial<Intention>;
    if (!estFournisseur(v.fournisseur) || (v.action !== "connexion" && v.action !== "liaison")) return null;
    if (typeof v.le !== "number" || maintenant - v.le > DUREE_INTENTION_MS || v.le > maintenant + 60_000) return null;
    return {
      action: v.action,
      fournisseur: v.fournisseur,
      role: normaliserRole(v.role),
      suite: suiteSure(v.suite) ?? undefined,
      nom: nomSaisi(v.nom) ?? undefined,
      le: v.le,
    };
  } catch {
    return null;
  }
}

export function oublierIntention(stockage = stockageSession()) {
  try {
    stockage?.removeItem(CLE_INTENTION);
  } catch {
    /* rien à faire */
  }
}

/* ------------------------------------------------------------------ */
/* Où aller au retour                                                  */
/* ------------------------------------------------------------------ */

const PAGES_DE_CONNEXION = ["/login", "/register", "/callback", CHEMIN_RETOUR];

/** Chemin interne à l'application, sinon null : jamais de redirection vers un autre site. */
export function suiteSure(chemin: unknown): string | null {
  if (typeof chemin !== "string") return null;
  const c = chemin.trim();
  if (!c.startsWith("/") || c.startsWith("//") || c.startsWith("/\\") || /[\u0000-\u001f]/.test(c)) return null;
  const sansRequete = c.split(/[?#]/)[0];
  if (PAGES_DE_CONNEXION.some((p) => sansRequete === p || sansRequete.startsWith(`${p}/`))) return null;
  return c;
}

/** Adresse d'une page demandée avant la connexion (state.from de React Router). */
export function cheminDepuisEtat(etat: unknown): string | null {
  const from = (etat as { from?: unknown } | null | undefined)?.from;
  if (typeof from === "string") return suiteSure(from);
  if (from && typeof from === "object") {
    const { pathname, search = "", hash = "" } = from as { pathname?: unknown; search?: unknown; hash?: unknown };
    if (typeof pathname === "string") return suiteSure(`${pathname}${typeof search === "string" ? search : ""}${typeof hash === "string" ? hash : ""}`);
  }
  return null;
}

export function destinationApresConnexion({
  role,
  pageArrivee,
  suite,
}: {
  role: string | null | undefined;
  pageArrivee?: string | null;
  suite?: string | null;
}): string {
  const pro = role === "pro";
  const demandee = suiteSure(suite);
  if (demandee && (pro || !demandee.startsWith("/espace"))) return demandee;
  if (!pro) return "/";
  return pageArrivee === "/" || pageArrivee === "/espace/agenda" ? pageArrivee : "/espace/agenda";
}

/* ------------------------------------------------------------------ */
/* Erreurs                                                             */
/* ------------------------------------------------------------------ */

export type ErreurRetour = { code: string; description: string };

/** Erreur renvoyée par Supabase dans l'adresse de retour (paramètres ou fragment). */
export function lireErreurRetour(search: string, hash: string): ErreurRetour | null {
  for (const source of [search.replace(/^\?/, ""), hash.replace(/^#/, "")]) {
    const p = new URLSearchParams(source);
    const code = p.get("error_code") || p.get("error");
    const description = p.get("error_description") ?? "";
    if (code || description) return { code: code ?? "inconnue", description };
  }
  return null;
}

/** Message à montrer pour une erreur de Supabase ou du fournisseur. */
export function messageErreur(
  erreur: { code?: string | null; description?: string | null; message?: string | null },
  fournisseur: Fournisseur = "google",
  action: Intention["action"] = "connexion",
): string {
  const nom = FOURNISSEURS[fournisseur].nom;
  const code = (erreur.code ?? "").toLowerCase();
  const texte = `${erreur.description ?? ""} ${erreur.message ?? ""}`.toLowerCase();

  if (code === "access_denied" || texte.includes("access_denied") || texte.includes("denied access")) {
    return action === "liaison" ? `Vous avez annulé la liaison avec ${nom}.` : `Vous avez annulé la connexion avec ${nom}.`;
  }
  if (code === "identity_already_exists" || texte.includes("already linked") || texte.includes("identity is already")) {
    return `Ce compte ${nom} est déjà relié à un autre compte Prestia.`;
  }
  if (code === "manual_linking_disabled" || texte.includes("manual linking")) {
    return "La liaison de comptes n'est pas encore activée sur Prestia. Réessayez plus tard.";
  }
  if (code === "provider_disabled" || texte.includes("provider is not enabled") || texte.includes("unsupported provider")) {
    return `La connexion avec ${nom} n'est pas encore disponible.`;
  }
  if (code === "signup_disabled" || texte.includes("signups not allowed")) {
    return "Les inscriptions sont fermées pour le moment.";
  }
  if (code === "user_banned" || texte.includes("banned")) {
    return "Ce compte est suspendu. Écrivez-nous pour en savoir plus.";
  }
  if (code === "single_identity_not_deletable" || texte.includes("at least 2 identities") || texte.includes("only identity")) {
    return "C'est votre seul moyen de connexion : il ne peut pas être retiré.";
  }
  return action === "liaison"
    ? `La liaison avec ${nom} n'a pas abouti. Réessayez dans un instant.`
    : `La connexion avec ${nom} n'a pas abouti. Réessayez dans un instant.`;
}

/** Nom saisi par la personne, nettoyé ; null s'il est vide ou trop long (80 caractères au plus, comme la base). */
export function nomSaisi(valeur: unknown): string | null {
  if (typeof valeur !== "string") return null;
  const nom = valeur.replace(/\s+/g, " ").trim();
  return nom && nom.length <= 80 ? nom : null;
}

/** Prénom affiché à l'accueil, d'après le nom donné par le fournisseur. */
export function prenomFournisseur(meta: Record<string, unknown> | null | undefined): string {
  const nom = [meta?.given_name, meta?.full_name, meta?.name].find((v) => typeof v === "string" && v.trim());
  return typeof nom === "string" ? nom.trim().split(/\s+/)[0] : "";
}
