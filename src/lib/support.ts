/**
 * « Aide et contact » : questions fréquentes, recherche, demandes au support.
 * Gloss tient le service : il répond aux questions courantes et transmet les demandes à l'équipe.
 */

export type Public = "pro" | "client";
export type TypeDemande = "question" | "probleme" | "idee";
export type Theme = "demarrer" | "agenda" | "clients" | "page" | "abonnement" | "compte" | "reservation" | "autre";
export type StatutDemande = "nouvelle" | "en_cours" | "repondue" | "resolue";

export const TYPES: Record<TypeDemande, { titre: string; texte: string; sujet: string }> = {
  question: { titre: "J'ai une question", texte: "Comment faire, où trouver, est-ce possible…", sujet: "Votre question en une ligne" },
  probleme: { titre: "Je signale un problème", texte: "Quelque chose ne marche pas comme prévu.", sujet: "Le problème en une ligne" },
  idee: { titre: "J'ai une idée", texte: "Une amélioration qui vous servirait.", sujet: "Votre idée en une ligne" },
};

export const THEMES: Record<Theme, string> = {
  demarrer: "Bien démarrer",
  agenda: "Agenda et réservations",
  clients: "Clients et messages",
  page: "Page publique",
  abonnement: "Abonnement et paiement",
  compte: "Compte et connexion",
  reservation: "Réserver un rendez-vous",
  autre: "Autre sujet",
};

/** Thèmes proposés selon la personne. */
export const THEMES_DE: Record<Public, Theme[]> = {
  pro: ["demarrer", "agenda", "clients", "page", "abonnement", "compte", "autre"],
  client: ["reservation", "compte", "autre"],
};

export const STATUTS: Record<StatutDemande, { libelle: string; ton: "nude" | "prune" | "sauge" }> = {
  nouvelle: { libelle: "Reçue", ton: "nude" },
  en_cours: { libelle: "En cours", ton: "nude" },
  repondue: { libelle: "Réponse reçue", ton: "prune" },
  resolue: { libelle: "Résolue", ton: "sauge" },
};

/* ------------------------------------------------------------------ */
/* Questions fréquentes                                                */
/* ------------------------------------------------------------------ */

export type QuestionAide = { id: string; theme: Theme; pour: Public[]; question: string; reponse: string; mots?: string };

export const QUESTIONS: QuestionAide[] = [
  // Bien démarrer
  {
    id: "commencer",
    theme: "demarrer",
    pour: ["pro"],
    question: "Par où commencer ?",
    reponse:
      "Ajoutez vos prestations, réglez vos horaires, puis partagez votre page publique. Touchez Gloss en bas de l'écran : la visite guidée vous montre chaque étape en quelques minutes.",
    mots: "debut premiers pas visite guidee installation",
  },
  {
    id: "visibilite",
    theme: "demarrer",
    pour: ["pro"],
    question: "Comment mes clients me trouvent-ils ?",
    reponse:
      "Votre page publique apparaît sur la marketplace de Prestia, avec vos prestations et vos créneaux libres. Vous pouvez aussi partager son adresse sur vos réseaux ou par message.",
    mots: "marketplace annuaire recherche lien partager instagram",
  },
  // Agenda et réservations
  {
    id: "conges",
    theme: "agenda",
    pour: ["pro"],
    question: "Comment poser des congés ou bloquer un créneau ?",
    reponse:
      "Dans « Horaires et congés » : vos horaires de chaque jour, vos congés et les exceptions ponctuelles. Les moments fermés ne sont plus proposés à la réservation.",
    mots: "vacances fermeture indisponible horaires",
  },
  {
    id: "rdv-manuel",
    theme: "agenda",
    pour: ["pro"],
    question: "Puis-je ajouter un rendez-vous moi-même ?",
    reponse: "Oui, depuis votre agenda. Un rendez-vous pris par téléphone ou sur place y trouve sa place comme une réservation en ligne.",
    mots: "telephone ajouter creer saisir",
  },
  {
    id: "rappels",
    theme: "agenda",
    pour: ["pro"],
    question: "Un rappel est-il envoyé avant le rendez-vous ?",
    reponse:
      "Oui : un e-mail de rappel part 24 h avant le rendez-vous. Il n'est pas envoyé si la réservation a été faite moins de 36 h avant.",
    mots: "rappel email veille oubli",
  },
  {
    id: "annulations-pro",
    theme: "agenda",
    pour: ["pro"],
    question: "Comment gérer les annulations ?",
    reponse:
      "Dans « Réglages », choisissez jusqu'à quand vos clients peuvent annuler en ligne. Vous êtes prévenu par e-mail de chaque annulation, et le créneau redevient libre.",
    mots: "annuler delai politique",
  },
  // Clients et messages
  {
    id: "fiches",
    theme: "clients",
    pour: ["pro"],
    question: "Où retrouver l'historique d'un client ?",
    reponse: "Dans « Clients » : ses coordonnées, ses rendez-vous passés et à venir, et les photos de vos réalisations pour lui.",
    mots: "fiche historique coordonnees",
  },
  {
    id: "messagerie",
    theme: "clients",
    pour: ["pro"],
    question: "Comment fonctionne la messagerie ?",
    reponse:
      "Les clients écrivent au professionnel depuis sa page publique, et la conversation se poursuit dans « Messages ». Un message resté non lu 30 minutes déclenche un e-mail de rappel.",
    mots: "message ecrire contacter discussion",
  },
  {
    id: "fidelite",
    theme: "clients",
    pour: ["pro"],
    question: "Comment fonctionne la carte de fidélité ?",
    reponse:
      "Le professionnel règle son programme dans « Fidélité » : la récompense et ce qu'il faut pour l'obtenir. Les clients suivent leurs cartes dans « Mes cartes ».",
    mots: "fidelite recompense tampon carte",
  },
  // Page publique
  {
    id: "modifier-page",
    theme: "page",
    pour: ["pro"],
    question: "Comment modifier ma page publique ?",
    reponse:
      "Prestations, photos et informations se règlent dans votre espace. Avec la formule Signature, « Personnaliser ma page » change aussi l'en-tête, les couleurs, l'ordre des sections et la grille de réservation.",
    mots: "personnaliser couleurs entete signature design",
  },
  {
    id: "studio",
    theme: "page",
    pour: ["pro"],
    question: "Comment créer un visuel pour Instagram ou TikTok ?",
    reponse:
      "Dans « Studio » : choisissez votre carte des prestations ou la photo d'une pose, puis un modèle. Le mode rapide règle l'essentiel (format, couleurs, photo, textes) ; le mode libre permet de déplacer chaque élément. Votre @ vient de vos Réglages, celui de votre cliente de sa fiche, et l'image se télécharge prête à publier.",
    mots: "studio instagram tiktok visuel image story publication carte tarifs photo pose @ compte",
  },
  {
    id: "widget",
    theme: "page",
    pour: ["pro"],
    question: "Comment ajouter la réservation à mon propre site ?",
    reponse:
      "Dans « Widget de réservation », choisissez l'affichage (dans la page, bouton ou bouton flottant), réglez le contenu et le style, puis copiez le code et collez-le sur votre site (WordPress, Wix, Squarespace…). Les réservations arrivent dans votre agenda, comme celles de votre page Prestia.",
    mots: "widget site internet integrer code wordpress wix squarespace shopify bouton iframe",
  },
  {
    id: "essai-signature",
    theme: "page",
    pour: ["pro"],
    question: "Puis-je essayer Signature avant de m'abonner ?",
    reponse:
      "Oui. Dans « Personnaliser ma page », tout se règle dès maintenant et l'aperçu montre le résultat. Seule la mise en ligne demande la formule Signature.",
    mots: "essai tester apercu",
  },
  // Abonnement et paiement
  {
    id: "paiement",
    theme: "abonnement",
    pour: ["pro"],
    question: "Comment se passe le paiement ?",
    reponse:
      "Par carte bancaire, sur la page de paiement sécurisée de Stripe : Prestia ne voit jamais le numéro de votre carte. L'abonnement est ensuite prélevé automatiquement chaque mois ou chaque année.",
    mots: "carte stripe payer prelevement",
  },
  {
    id: "arreter",
    theme: "abonnement",
    pour: ["pro"],
    question: "Comment arrêter mon abonnement ?",
    reponse:
      "Dans « Abonnement », bouton « Gérer mon abonnement ». L'arrêt prend effet à la fin de la période déjà payée : votre formule reste active jusque-là.",
    mots: "resilier annuler stopper desabonner",
  },
  {
    id: "factures",
    theme: "abonnement",
    pour: ["pro"],
    question: "Où trouver mes factures ?",
    reponse: "Dans « Abonnement », bouton « Gérer mon abonnement » : toutes vos factures y sont téléchargeables. Un reçu arrive aussi par e-mail après chaque paiement.",
    mots: "facture recu comptabilite pdf",
  },
  {
    id: "code-promo",
    theme: "abonnement",
    pour: ["pro"],
    question: "Où saisir un code promo ?",
    reponse: "Sur la page de paiement de l'abonnement, dans le récapitulatif : « J'ai un code promo ». La remise s'affiche avant de payer.",
    mots: "reduction remise promo coupon",
  },
  // Compte et connexion
  {
    id: "mot-de-passe",
    theme: "compte",
    pour: ["pro", "client"],
    question: "Comment changer mon e-mail ou mon mot de passe ?",
    reponse: "Dans « Mon compte », depuis le menu de votre compte en haut de l'écran. Un changement d'adresse est confirmé par un lien envoyé à la nouvelle adresse.",
    mots: "adresse email identifiant changer",
  },
  {
    id: "google-apple",
    theme: "compte",
    pour: ["pro", "client"],
    question: "Puis-je me connecter avec Google ou Apple ?",
    reponse:
      "Oui, depuis la page de connexion. Pour relier Google ou Apple à un compte existant, ouvrez « Mon compte », section « Moyens de connexion ».",
    mots: "google apple connexion rapide",
  },
  {
    id: "emails",
    theme: "compte",
    pour: ["pro", "client"],
    question: "Comment recevoir moins d'e-mails ?",
    reponse: "Chaque e-mail contient un lien « Gérer mes e-mails » pour choisir ce que vous recevez. Les professionnels règlent aussi leurs e-mails dans « Réglages ».",
    mots: "desinscrire notifications spam",
  },
  // Réserver (clients)
  {
    id: "reserver",
    theme: "reservation",
    pour: ["client"],
    question: "Comment réserver un rendez-vous ?",
    reponse:
      "Trouvez un professionnel sur la marketplace, choisissez une prestation puis un créneau libre. La confirmation arrive aussitôt par e-mail, avec le rendez-vous à ajouter à votre agenda.",
    mots: "prendre rendez-vous creneau booking",
  },
  {
    id: "annuler-client",
    theme: "reservation",
    pour: ["client"],
    question: "Comment annuler ou déplacer mon rendez-vous ?",
    reponse:
      "Prévenez le professionnel, par sa messagerie ou par téléphone : ses coordonnées sont sur sa page. Son délai d'annulation figure dans votre e-mail de confirmation.",
    mots: "annuler deplacer empechement changer",
  },
  {
    id: "rappel-client",
    theme: "reservation",
    pour: ["client"],
    question: "Vais-je recevoir un rappel ?",
    reponse: "Oui : un e-mail de rappel part 24 h avant votre rendez-vous. Il n'est pas envoyé si vous avez réservé moins de 36 h avant.",
    mots: "rappel email veille oubli",
  },
  {
    id: "ecrire-pro",
    theme: "reservation",
    pour: ["client"],
    question: "Comment écrire à un professionnel ?",
    reponse: "Depuis sa page publique, bouton pour lui écrire. La conversation se poursuit dans « Messages », et un e-mail vous prévient de sa réponse.",
    mots: "message contacter question professionnel",
  },
  {
    id: "cartes-client",
    theme: "compte",
    pour: ["client"],
    question: "Où voir mes cartes de fidélité ?",
    reponse: "Dans « Mes cartes », depuis le menu de votre compte. Chaque professionnel qui a un programme de fidélité y a sa carte.",
    mots: "fidelite carte recompense tampon",
  },
  {
    id: "confirmation-absente",
    theme: "reservation",
    pour: ["client"],
    question: "Je n'ai pas reçu d'e-mail de confirmation",
    reponse:
      "Regardez dans vos courriers indésirables : l'e-mail vient de Prestia. Toujours rien ? Écrivez-nous avec le nom du professionnel et la date du rendez-vous.",
    mots: "email recu spam indesirable confirmation",
  },
];

export const questionsPour = (p: Public) => QUESTIONS.filter((q) => q.pour.includes(p));

/** Questions de ce public, groupées par thème (dans l'ordre des thèmes). */
export function questionsParTheme(p: Public): Array<{ theme: Theme; questions: QuestionAide[] }> {
  const liste = questionsPour(p);
  const themes = [...new Set([...THEMES_DE[p], ...liste.map((q) => q.theme)])];
  return themes.map((theme) => ({ theme, questions: liste.filter((q) => q.theme === theme) })).filter((g) => g.questions.length > 0);
}

/* ------------------------------------------------------------------ */
/* Recherche                                                           */
/* ------------------------------------------------------------------ */

/** Minuscules, sans accents ni ponctuation. */
export const normaliser = (texte: string) =>
  texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const MOTS_VIDES = new Set(["le", "la", "les", "un", "une", "des", "de", "du", "d", "l", "je", "j", "mon", "ma", "mes", "comment", "est", "ce", "que", "qu", "a", "au", "aux", "et", "en", "pour", "pas", "ne", "on", "il", "y", "se", "sur"]);

/** Questions qui contiennent les mots cherchés, les plus pertinentes d'abord. */
export function rechercher(texte: string, p: Public): QuestionAide[] {
  const mots = normaliser(texte)
    .split(" ")
    .filter((m) => m.length > 1 && !MOTS_VIDES.has(m));
  if (mots.length === 0) return [];
  return questionsPour(p)
    .map((q) => {
      const titre = normaliser(q.question);
      const corps = normaliser(`${q.reponse} ${q.mots ?? ""}`);
      const score = mots.reduce((s, m) => s + (titre.includes(m) ? 3 : 0) + (corps.includes(m) ? 1 : 0), 0);
      const tous = mots.every((m) => titre.includes(m) || corps.includes(m));
      return { q, score: score + (tous ? 2 : 0) };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.q);
}

/* ------------------------------------------------------------------ */
/* Formulaire                                                          */
/* ------------------------------------------------------------------ */

export const LIMITES = { sujetMin: 3, sujetMax: 120, messageMin: 10, messageMax: 4000 };

export type Saisie = {
  type: TypeDemande | null;
  theme: Theme | "";
  sujet: string;
  message: string;
  email: string;
  nom: string;
  page: string;
};

export const emailValide = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.trim());

/** Erreurs de saisie, champ par champ (vide : rien à signaler). */
export function erreursSaisie(s: Saisie, { connecte }: { connecte: boolean }): Partial<Record<keyof Saisie, string>> {
  const e: Partial<Record<keyof Saisie, string>> = {};
  if (!s.type) e.type = "Choisissez le type de demande.";
  if (!s.theme) e.theme = "Choisissez un thème.";
  const sujet = s.sujet.trim();
  if (sujet.length < LIMITES.sujetMin) e.sujet = "Résumez votre demande en quelques mots.";
  else if (sujet.length > LIMITES.sujetMax) e.sujet = `${LIMITES.sujetMax} caractères au plus.`;
  const message = s.message.trim();
  if (message.length < LIMITES.messageMin) e.message = "Donnez-nous un peu plus de détails.";
  else if (message.length > LIMITES.messageMax) e.message = `${LIMITES.messageMax} caractères au plus.`;
  if (!connecte && !emailValide(s.email)) e.email = "Indiquez une adresse e-mail valide pour recevoir la réponse.";
  return e;
}

/** « votre question », pour les phrases de Gloss. */
export const libelleType = (t: TypeDemande) => ({ question: "votre question", probleme: "votre signalement", idee: "votre idée" })[t];

/** Lien « Écrire un e-mail » avec un objet déjà rempli. */
export const lienEmail = (email: string, sujet = "Prestia : ") => `mailto:${email}?subject=${encodeURIComponent(sujet)}`;
