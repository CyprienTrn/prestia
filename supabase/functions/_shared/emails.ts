/**
 * E-mails de Prestia : mise en page, modèles, fichier d'agenda, regroupement et envoi.
 *
 * Fichier autonome (aucun import) : il est utilisé par la fonction Supabase envoyer-emails (Deno)
 * et testé par Vitest (Node). Les modèles de Supabase Auth (supabase/templates) sont générés
 * avec la même mise en page (modelesAuth).
 */

/* ================================================================== */
/* Données reçues de la base (fonction emails_a_envoyer)               */
/* ================================================================== */

export type TypeEmail =
  | "client_confirmation"
  | "client_rappel"
  | "client_changement"
  | "client_message"
  | "pro_reservation"
  | "pro_annulation"
  | "pro_message"
  | "pro_demain"
  | "support_accuse"
  | "support_equipe"
  | "support_reponse"
  | "equipe_invitation";

/** Demande d'aide envoyée depuis « Aide et contact » (support_demande_json). */
export type DemandeSupport = {
  id: string;
  numero: number;
  type: "question" | "probleme" | "idee";
  theme: string;
  sujet: string;
  message: string;
  email: string;
  nom?: string | null;
  profil?: "pro" | "client" | "visiteur";
  page?: string | null;
  navigateur?: string | null;
  /** La personne a un compte : elle suit sa demande dans l'application. */
  compte?: boolean;
  delai?: string | null;
  contact?: string | null;
  created_at?: string;
};

export type Atelier = {
  nom: string;
  slug?: string | null;
  type_lieu?: string | null;
  adresse?: string | null;
  code_postal?: string | null;
  ville?: string | null;
  telephone?: string | null;
  annulation_delai_heures?: number | null;
};

export type RendezVous = {
  id: string;
  debut: string;
  fin?: string | null;
  prestation: string;
  prix_centimes?: number | null;
  client: string;
  email?: string | null;
  telephone?: string | null;
  note?: string | null;
  options?: Array<{ nom?: string; quantite?: number }> | unknown[];
  en_ligne?: boolean;
};

export type Donnees = {
  atelier: Atelier;
  rendez_vous?: RendezVous | RendezVous[] | Record<string, unknown>;
  nature?: "annule" | "deplace";
  debut?: string;
  ancien_debut?: string;
  conversation_id?: string;
  auteur?: string;
  messages?: Array<{ contenu: string; le: string }>;
  jour?: string;
  demande?: DemandeSupport;
  /** Accusé de réception : recopier la demande (seulement avec un compte). */
  copie?: boolean;
  /** Message ajouté par la personne à une demande en cours. */
  relance?: string;
  /** Réponse de l'équipe. */
  reponse?: string;
  /** Invitation à rejoindre l'équipe d'un salon. */
  invitation?: { prenom: string; cle: string; expire_le: string; invitant?: string | null };
};

export type LigneEmail = {
  id: string;
  type: TypeEmail;
  destinataire: string;
  cle_groupe: string | null;
  jeton: string;
  donnees: Donnees;
};

export type Config = { site: string };

export type Rendu = {
  sujet: string;
  html: string;
  texte: string;
  /** Fichier d'agenda (.ics) joint. */
  piece?: { nom: string; contenu: string };
  /** Lien « Gérer mes e-mails », aussi annoncé aux messageries (List-Unsubscribe). */
  lienPreferences: string;
  /** Adresse de réponse (support : l'équipe répond directement à la personne, et inversement). */
  repondreA?: string;
};

/* ================================================================== */
/* Mise en forme                                                       */
/* ================================================================== */

export const COULEURS = {
  prune: "#7A2E4D",
  pruneDouce: "#F3E0E8",
  encre: "#2A1A24",
  encreDouce: "#6B5761",
  surface: "#FBF7F4",
  nude: "#F2E6E0",
  ligne: "#E5D7D0",
  blanc: "#FFFFFF",
  corail: "#E07A63",
} as const;

const POLICE_TITRES = "Fraunces, Georgia, 'Times New Roman', serif";
const POLICE_TEXTE = "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export const echapper = (texte: unknown) =>
  String(texte ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const PARIS = "Europe/Paris";
const fJour = new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, weekday: "long", day: "numeric", month: "long" });
const fJourCourt = new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, weekday: "short", day: "numeric", month: "short" });
const fHeure = new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const fDateIso = new Intl.DateTimeFormat("en-CA", { timeZone: PARIS, year: "numeric", month: "2-digit", day: "2-digit" });

const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** « Jeudi 26 novembre » */
export const jour = (iso: string) => majuscule(fJour.format(new Date(iso)));
/** « jeu. 26 nov. » */
export const jourCourt = (iso: string) => fJourCourt.format(new Date(iso));
/** « 10 h 30 », « 9 h » */
export function heure(iso: string) {
  const [h, m] = fHeure.format(new Date(iso)).split(":");
  return m === "00" ? `${Number(h)} h` : `${Number(h)} h ${m}`;
}
/** « jeudi 26 novembre à 10 h 30 » */
export const quand = (iso: string) => `${fJour.format(new Date(iso))} à ${heure(iso)}`;

/** Aujourd'hui, demain ou la date, à l'heure de Paris. */
export function quandRelatif(iso: string, maintenant = new Date()) {
  const cible = fDateIso.format(new Date(iso));
  if (cible === fDateIso.format(maintenant)) return `aujourd'hui à ${heure(iso)}`;
  if (cible === fDateIso.format(new Date(maintenant.getTime() + 86_400_000))) return `demain à ${heure(iso)}`;
  return quand(iso);
}

export const prix = (centimes: number | null | undefined) =>
  centimes == null ? null : new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: centimes % 100 === 0 ? 0 : 2 }).format(centimes / 100);

const prenom = (nom: string) => nom.trim().split(/\s+/)[0] ?? "";

/** « 12 rue des Lilas, 37000 Tours », ou ce qui en est connu. */
export function adresse(a: Atelier) {
  if (a.type_lieu === "domicile") return "À domicile (adresse communiquée par le professionnel)";
  const ville = [a.code_postal, a.ville].filter(Boolean).join(" ");
  return [a.adresse, ville].filter((x) => x && String(x).trim()).join(", ") || null;
}

function lienItineraire(a: Atelier) {
  if (!a.adresse || a.type_lieu === "domicile") return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adresse(a) ?? "")}`;
}

function options(rv: RendezVous) {
  const liste = (Array.isArray(rv.options) ? rv.options : []) as Array<{ nom?: string; quantite?: number }>;
  const noms = liste.filter((o) => o && typeof o.nom === "string").map((o) => (o.quantite && o.quantite > 1 ? `${o.nom} × ${o.quantite}` : String(o.nom)));
  return noms.length > 0 ? noms.join(", ") : null;
}

/* ================================================================== */
/* Contenu : un seul modèle, rendu en HTML et en texte                 */
/* ================================================================== */

type Ligne = { libelle: string; valeur: string; lien?: string | null };

type Bloc =
  | { type: "rendez_vous"; jour: string; horaire: string; lignes: Ligne[]; barre?: string; etiquette?: string }
  | { type: "liste"; elements: Array<{ titre: string; sousTitre?: string; detail?: string; etiquette?: string; ton?: "normal" | "alerte" }> }
  | { type: "citations"; auteur: string; messages: Array<{ contenu: string; le: string }> }
  | { type: "paragraphe"; texte: string; discret?: boolean }
  | { type: "code"; code: string };

export type Contenu = {
  /** Texte d'aperçu dans la boîte de réception. */
  apercu: string;
  surtitre: string;
  titre: string;
  intro: string;
  blocs: Bloc[];
  bouton?: { libelle: string; url: string };
  apres?: string[];
  /** Pourquoi cet e-mail. */
  raison: string;
  lienPreferences?: string;
};

const p = (style: string, contenu: string) => `<p style="margin:0;${style}">${contenu}</p>`;

function blocHtml(b: Bloc): string {
  switch (b.type) {
    case "rendez_vous": {
      const lignes = b.lignes
        .map(
          (l) => `<tr>
            <td style="padding:10px 0 0;width:104px;vertical-align:top;font:600 12px/18px ${POLICE_TEXTE};letter-spacing:0.04em;text-transform:uppercase;color:${COULEURS.encreDouce};">${echapper(l.libelle)}</td>
            <td style="padding:10px 0 0;vertical-align:top;font:15px/22px ${POLICE_TEXTE};color:${COULEURS.encre};">${
              l.lien ? `<a href="${echapper(l.lien)}" style="color:${COULEURS.encre};text-decoration:underline;">${echapper(l.valeur)}</a>` : echapper(l.valeur)
            }</td>
          </tr>`,
        )
        .join("");
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0 0;border-collapse:separate;background:${COULEURS.surface};border-radius:16px;border-left:4px solid ${COULEURS.prune};">
        <tr><td style="padding:22px 24px 22px 22px;">
          ${b.etiquette ? `<p style="margin:0 0 10px;"><span style="display:inline-block;padding:3px 10px;border-radius:999px;background:${COULEURS.pruneDouce};color:${COULEURS.prune};font:600 12px/18px ${POLICE_TEXTE};">${echapper(b.etiquette)}</span></p>` : ""}
          ${b.barre ? p(`font:14px/20px ${POLICE_TEXTE};color:${COULEURS.encreDouce};text-decoration:line-through;margin-bottom:6px;`, echapper(b.barre)) : ""}
          ${p(`font:600 22px/28px ${POLICE_TITRES};color:${COULEURS.encre};`, echapper(b.jour))}
          ${p(`font:600 17px/24px ${POLICE_TEXTE};color:${COULEURS.prune};margin-top:2px;`, echapper(b.horaire))}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;border-top:1px solid ${COULEURS.ligne};">${lignes}</table>
        </td></tr>
      </table>`;
    }
    case "liste":
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0 0;border-collapse:separate;border:1px solid ${COULEURS.ligne};border-radius:16px;">
        ${b.elements
          .map(
            (e, i) => `<tr><td style="padding:16px 20px;${i > 0 ? `border-top:1px solid ${COULEURS.ligne};` : ""}">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
                <td style="vertical-align:top;">
                  ${p(`font:600 15px/22px ${POLICE_TEXTE};color:${COULEURS.encre};`, echapper(e.titre))}
                  ${e.sousTitre ? p(`font:14px/20px ${POLICE_TEXTE};color:${COULEURS.encre};margin-top:2px;`, echapper(e.sousTitre)) : ""}
                  ${e.detail ? p(`font:13px/19px ${POLICE_TEXTE};color:${COULEURS.encreDouce};margin-top:4px;`, echapper(e.detail)) : ""}
                </td>
                ${
                  e.etiquette
                    ? `<td style="vertical-align:top;text-align:right;white-space:nowrap;padding-left:12px;"><span style="display:inline-block;padding:3px 10px;border-radius:999px;background:${e.ton === "alerte" ? "#FBE7E3" : COULEURS.pruneDouce};color:${e.ton === "alerte" ? "#9A3A26" : COULEURS.prune};font:600 12px/18px ${POLICE_TEXTE};">${echapper(e.etiquette)}</span></td>`
                    : ""
                }
              </tr></table>
            </td></tr>`,
          )
          .join("")}
      </table>`;
    case "citations":
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0 0;">
        ${b.messages
          .map(
            (m) => `<tr><td style="padding:0 0 10px;">
              <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;background:${COULEURS.surface};border-radius:4px 16px 16px 16px;"><tr><td style="padding:14px 18px;">
                ${p(`font:15px/22px ${POLICE_TEXTE};color:${COULEURS.encre};white-space:pre-line;`, echapper(m.contenu))}
                ${p(`font:12px/18px ${POLICE_TEXTE};color:${COULEURS.encreDouce};margin-top:6px;`, `${echapper(b.auteur)} · ${echapper(jourCourt(m.le))} à ${echapper(heure(m.le))}`)}
              </td></tr></table>
            </td></tr>`,
          )
          .join("")}
      </table>`;
    case "paragraphe":
      // pre-line : les retours à la ligne d'un message (support) restent visibles.
      return p(
        `margin-top:20px;font:${b.discret ? "14px/21px" : "16px/24px"} ${POLICE_TEXTE};color:${b.discret ? COULEURS.encreDouce : COULEURS.encre};${b.texte.includes("\n") ? "white-space:pre-line;" : ""}`,
        echapper(b.texte),
      );
    case "code":
      return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 0;"><tr><td style="padding:16px 28px;background:${COULEURS.surface};border-radius:14px;font:600 30px/36px ${POLICE_TEXTE};letter-spacing:0.3em;color:${COULEURS.encre};">${b.code}</td></tr></table>`;
  }
}

function blocTexte(b: Bloc): string {
  switch (b.type) {
    case "rendez_vous":
      return [b.etiquette, b.barre ? `Ancien horaire : ${b.barre}` : null, `${b.jour}, ${b.horaire}`, ...b.lignes.map((l) => `${l.libelle} : ${l.valeur}`)]
        .filter(Boolean)
        .join("\n");
    case "liste":
      return b.elements.map((e) => ["- " + e.titre + (e.etiquette ? ` (${e.etiquette})` : ""), e.sousTitre && `  ${e.sousTitre}`, e.detail && `  ${e.detail}`].filter(Boolean).join("\n")).join("\n");
    case "citations":
      return b.messages.map((m) => `« ${m.contenu} »\n${b.auteur} · ${jourCourt(m.le)} à ${heure(m.le)}`).join("\n\n");
    case "paragraphe":
      return b.texte;
    case "code":
      return b.code;
  }
}

/**
 * Mise en page commune : tableaux et styles en ligne, lisible dans toutes les messageries
 * (Gmail, Outlook, Apple Mail), 560 px de large, pleine largeur sur téléphone.
 * `brut` : textes déjà prêts (modèles Supabase Auth, qui contiennent des {{ variables }}).
 */
export function miseEnPage(c: Contenu, options: { lienAccueil: string; brut?: boolean }): string {
  const t = (x: string) => (options.brut ? x : echapper(x));
  const bouton = c.bouton
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:32px 0 0;"><tr>
        <td style="border-radius:999px;background:${COULEURS.prune};">
          <a href="${options.brut ? c.bouton.url : echapper(c.bouton.url)}" style="display:inline-block;padding:15px 30px;border-radius:999px;font:600 16px/20px ${POLICE_TEXTE};color:${COULEURS.blanc};text-decoration:none;">${t(c.bouton.libelle)}</a>
        </td>
      </tr></table>`
    : "";
  const apres = (c.apres ?? []).map((x) => p(`margin-top:16px;font:14px/21px ${POLICE_TEXTE};color:${COULEURS.encreDouce};`, t(x))).join("");
  const blocs = c.blocs.map((b) => (options.brut && b.type === "paragraphe" ? p(`margin-top:20px;font:${b.discret ? "14px/21px" : "16px/24px"} ${POLICE_TEXTE};color:${b.discret ? COULEURS.encreDouce : COULEURS.encre};`, b.texte) : blocHtml(b))).join("");

  return `<!DOCTYPE html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${t(c.titre)}</title>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;600&family=Fraunces:opsz,wght@9..144,600&display=swap" rel="stylesheet">
<style>
  body { margin: 0; padding: 0; -webkit-text-size-adjust: 100%; }
  a { color: ${COULEURS.prune}; }
  @media (max-width: 600px) {
    .prestia-carte { padding: 32px 22px 28px !important; border-radius: 16px !important; }
    .prestia-titre { font-size: 26px !important; line-height: 32px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${COULEURS.nude};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${t(c.apercu)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COULEURS.nude};">
  <tr><td align="center" style="padding:32px 12px 40px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
      <tr><td style="padding:0 6px 20px;">
        <a href="${options.brut ? options.lienAccueil : echapper(options.lienAccueil)}" style="text-decoration:none;font:600 26px/30px ${POLICE_TITRES};color:${COULEURS.encre};"><img src="${options.brut ? options.lienAccueil : echapper(options.lienAccueil.replace(/\/+$/, ""))}/logo-email.png" width="116" height="32" alt="Prestia" style="display:block;width:116px;height:32px;border:0;outline:none;text-decoration:none;"></a>
      </td></tr>
      <tr><td class="prestia-carte" style="background:${COULEURS.blanc};border-radius:24px;padding:40px 40px 36px;">
        ${p(`font:600 12px/16px ${POLICE_TEXTE};letter-spacing:0.14em;text-transform:uppercase;color:${COULEURS.prune};`, t(c.surtitre))}
        <h1 class="prestia-titre" style="margin:12px 0 0;font:600 30px/36px ${POLICE_TITRES};color:${COULEURS.encre};">${t(c.titre)}</h1>
        ${p(`margin-top:14px;font:16px/24px ${POLICE_TEXTE};color:${COULEURS.encre};`, t(c.intro))}
        ${blocs}
        ${bouton}
        ${apres}
      </td></tr>
      <tr><td style="padding:24px 6px 0;font:12px/18px ${POLICE_TEXTE};color:${COULEURS.encreDouce};">
        ${t(c.raison)}
        ${c.lienPreferences ? `<br><a href="${options.brut ? c.lienPreferences : echapper(c.lienPreferences)}" style="color:${COULEURS.encreDouce};text-decoration:underline;">Gérer mes e-mails</a>` : ""}
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

/** Version texte, pour les messageries qui n'affichent pas le HTML (et les filtres anti-spam). */
export function versionTexte(c: Contenu): string {
  return [
    c.titre,
    "",
    c.intro,
    ...c.blocs.map((b) => `\n${blocTexte(b)}`),
    c.bouton ? `\n${c.bouton.libelle} : ${c.bouton.url}` : "",
    ...(c.apres ?? []).map((x) => `\n${x}`),
    "\n--",
    c.raison,
    c.lienPreferences ? `Gérer mes e-mails : ${c.lienPreferences}` : "",
  ]
    .filter((x) => x !== "")
    .join("\n");
}

/* ================================================================== */
/* Fichier d'agenda                                                    */
/* ================================================================== */

const dateIcs = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const texteIcs = (t: string) => t.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

export function fichierAgenda(rv: RendezVous, atelier: Atelier, maintenant = new Date()): string {
  const fin = rv.fin ?? new Date(new Date(rv.debut).getTime() + 60 * 60_000).toISOString();
  const lieu = adresse(atelier);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Prestia//Rendez-vous//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${rv.id}@prestia`,
    `DTSTAMP:${dateIcs(maintenant.toISOString())}`,
    `DTSTART:${dateIcs(rv.debut)}`,
    `DTEND:${dateIcs(fin)}`,
    `SUMMARY:${texteIcs(`${rv.prestation} chez ${atelier.nom}`)}`,
    lieu ? `LOCATION:${texteIcs(lieu)}` : null,
    atelier.telephone ? `DESCRIPTION:${texteIcs(`Contact : ${atelier.telephone}`)}` : null,
    "BEGIN:VALARM",
    "TRIGGER:-PT2H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${texteIcs(`${rv.prestation} chez ${atelier.nom}`)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .join("\r\n");
}

/** Base64 d'un texte UTF-8 (Deno et Node). */
export function base64(texte: string) {
  const octets = new TextEncoder().encode(texte);
  let binaire = "";
  for (const o of octets) binaire += String.fromCharCode(o);
  return btoa(binaire);
}

/* ================================================================== */
/* Modèles                                                             */
/* ================================================================== */

const rdvDe = (d: Donnees) => d.rendez_vous as RendezVous;

function lignesRendezVous(rv: RendezVous, atelier: Atelier, pourPro = false): Ligne[] {
  const lignes: Ligne[] = [];
  if (pourPro) lignes.push({ libelle: "Client", valeur: [rv.client, rv.telephone].filter(Boolean).join(" · ") });
  lignes.push({ libelle: "Prestation", valeur: rv.prestation });
  const opts = options(rv);
  if (opts) lignes.push({ libelle: "Options", valeur: opts });
  if (!pourPro) {
    lignes.push({ libelle: "Chez", valeur: atelier.nom });
    const lieu = adresse(atelier);
    if (lieu) lignes.push({ libelle: "Adresse", valeur: lieu, lien: lienItineraire(atelier) });
  }
  const montant = prix(rv.prix_centimes);
  if (montant) lignes.push({ libelle: "Prix", valeur: montant });
  if (pourPro && rv.note) lignes.push({ libelle: "Note", valeur: rv.note });
  return lignes;
}

function horaire(rv: RendezVous) {
  return rv.fin ? `${heure(rv.debut)} – ${heure(rv.fin)}` : heure(rv.debut);
}

function annulation(atelier: Atelier) {
  const delai = atelier.annulation_delai_heures;
  const contact = atelier.telephone ? ` au ${atelier.telephone}` : "";
  return delai
    ? `Un empêchement ? Prévenez ${atelier.nom}${contact} au moins ${delai} h avant votre rendez-vous.`
    : `Un empêchement ? Prévenez ${atelier.nom}${contact} dès que possible.`;
}

/* ------------------------------------------------------------------ */
/* Support                                                             */
/* ------------------------------------------------------------------ */

const TYPES_SUPPORT = { question: "question", probleme: "signalement", idee: "idée" } as const;
export const THEMES_SUPPORT: Record<string, string> = {
  demarrer: "Bien démarrer",
  agenda: "Agenda et réservations",
  clients: "Clients et messages",
  page: "Page publique",
  abonnement: "Abonnement et paiement",
  compte: "Compte et connexion",
  reservation: "Réserver un rendez-vous",
  autre: "Autre sujet",
};
const PROFILS_SUPPORT = { pro: "professionnel", client: "client", visiteur: "sans compte" } as const;
const RAISON_SUPPORT = "Vous recevez cet e-mail parce que vous avez écrit au support de Prestia.";
const extrait = (texte: string, max = 600) => (texte.length > max ? `${texte.slice(0, max - 1).trimEnd()}…` : texte);
const demandeDe = (d: Donnees): DemandeSupport =>
  d.demande ?? { id: "", numero: 0, type: "question", theme: "autre", sujet: "", message: "", email: "" };
const lienDemande = (cfg: Config, dem: DemandeSupport) => (dem.compte ? `${cfg.site}/aide/demandes/${dem.id}` : `${cfg.site}/aide`);

const pageAtelier = (cfg: Config, a: Atelier) => (a.slug ? `${cfg.site}/pros/${a.slug}` : cfg.site);
const raisonClient = (a: Atelier) => `Vous recevez cet e-mail parce que vous avez rendez-vous chez ${a.nom}, réservé avec Prestia.`;
const RAISON_PRO = "Vous recevez cet e-mail pour votre activité sur Prestia. Vous choisissez ce qui vous est envoyé.";

/** Contenu d'un e-mail (un seul destinataire ; plusieurs lignes quand l'envoi est regroupé). */
export function contenu(lignes: LigneEmail[], cfg: Config, maintenant = new Date()): { contenu: Contenu; piece?: Rendu["piece"] } {
  const l = lignes[0];
  const d = l.donnees;
  const a = d.atelier ?? { nom: "Votre professionnel" };
  const lienPreferences = `${cfg.site}/emails?jeton=${encodeURIComponent(l.jeton)}`;

  switch (l.type) {
    case "equipe_invitation": {
      const inv = d.invitation ?? { prenom: "", cle: "", expire_le: maintenant.toISOString() };
      const invitant = inv.invitant?.trim();
      const invite = invitant ? `${invitant} vous invite à rejoindre l'équipe de ${a.nom}` : `${a.nom} vous invite à rejoindre son équipe`;
      return {
        contenu: {
          apercu: `${invite} sur Prestia.`,
          surtitre: a.nom,
          titre: "Rejoignez l'équipe",
          intro: `Bonjour ${prenom(inv.prenom)}, ${invite} sur Prestia. Avec votre compte, vous retrouvez votre agenda et les fiches de vos clients, où que vous soyez.`,
          blocs: [],
          bouton: { libelle: "Rejoindre l'équipe", url: `${cfg.site}/rejoindre/${encodeURIComponent(inv.cle)}` },
          apres: [
            `Ce lien est personnel et valable jusqu'au ${fJour.format(new Date(inv.expire_le))}. Connectez-vous ou créez votre compte avec cette adresse e-mail.`,
            "Vous ne connaissez pas ce salon ? Ignorez simplement cet e-mail.",
          ],
          raison: `Vous recevez cet e-mail parce que ${a.nom} vous a ajouté à son équipe sur Prestia.`,
          lienPreferences,
        },
      };
    }

    case "support_accuse": {
      const dem = demandeDe(d);
      const nom = prenom(dem.nom ?? "");
      const delai = dem.delai ?? "dès que possible";
      return {
        contenu: {
          apercu: `L'équipe vous répond ${delai}.`,
          surtitre: "Aide et contact",
          titre: `Demande n° ${dem.numero} bien reçue`,
          intro: `${nom ? `Bonjour ${nom}, c'est` : "Bonjour, c'est"} Gloss. Votre ${TYPES_SUPPORT[dem.type] ?? "demande"} est entre de bonnes mains : l'équipe vous répond ${delai}.`,
          blocs: d.copie
            ? [{ type: "liste", elements: [{ titre: dem.sujet, sousTitre: THEMES_SUPPORT[dem.theme] ?? THEMES_SUPPORT.autre, detail: extrait(dem.message) }] }]
            : [],
          bouton: dem.compte ? { libelle: "Suivre ma demande", url: lienDemande(cfg, dem) } : undefined,
          apres: [
            dem.compte
              ? "Une précision à ajouter ? Écrivez-la depuis votre demande, dans « Aide et contact »."
              : `Une précision à ajouter ? Répondez à cet e-mail en rappelant le numéro ${dem.numero}.`,
          ],
          raison: RAISON_SUPPORT,
          lienPreferences,
        },
      };
    }

    case "support_equipe": {
      const dem = demandeDe(d);
      const qui = [dem.nom, dem.email].filter(Boolean).join(" · ");
      return {
        contenu: {
          apercu: extrait(d.relance ?? dem.message, 120),
          surtitre: d.relance ? "Support · nouveau message" : `Support · ${TYPES_SUPPORT[dem.type] ?? "demande"}`,
          titre: `n° ${dem.numero} : ${dem.sujet}`,
          intro: `${qui} (${PROFILS_SUPPORT[dem.profil ?? "visiteur"]}) · ${THEMES_SUPPORT[dem.theme] ?? THEMES_SUPPORT.autre}`,
          blocs: [
            { type: "paragraphe", texte: d.relance ?? dem.message },
            ...(d.relance ? [{ type: "paragraphe" as const, texte: `Demande d'origine : ${extrait(dem.message, 300)}`, discret: true }] : []),
            ...(dem.page || dem.navigateur
              ? [{ type: "paragraphe" as const, texte: [dem.page && `Page : ${dem.page}`, dem.navigateur && `Navigateur : ${dem.navigateur}`].filter(Boolean).join("\n"), discret: true }]
              : []),
          ],
          apres: [
            `Répondre directement à cet e-mail écrit à ${dem.email}.`,
            `Pour que la réponse apparaisse aussi dans l'application : select support_repondre_equipe(${dem.numero}, 'Votre réponse');`,
          ],
          raison: "E-mail interne au support de Prestia.",
          lienPreferences,
        },
      };
    }

    case "support_reponse": {
      const dem = demandeDe(d);
      const nom = prenom(dem.nom ?? "");
      return {
        contenu: {
          apercu: extrait(d.reponse ?? "", 120),
          surtitre: "Aide et contact",
          titre: `Réponse à votre demande n° ${dem.numero}`,
          intro: `${nom ? `Bonjour ${nom},` : "Bonjour,"} voici la réponse de l'équipe à « ${dem.sujet} ».`,
          blocs: [{ type: "citations", auteur: "L'équipe Prestia", messages: [{ contenu: d.reponse ?? "", le: maintenant.toISOString() }] }],
          bouton: { libelle: dem.compte ? "Voir et répondre" : "Aide et contact", url: lienDemande(cfg, dem) },
          apres: [
            dem.compte
              ? "Tout est réglé ? Indiquez-le depuis votre demande. Une autre question ? Répondez directement depuis l'application."
              : `Une autre question ? Répondez à cet e-mail${dem.contact ? ` ou écrivez à ${dem.contact}` : ""}, en rappelant le numéro ${dem.numero}.`,
          ],
          raison: RAISON_SUPPORT,
          lienPreferences,
        },
      };
    }

    case "client_confirmation": {
      const rv = rdvDe(d);
      const nom = prenom(rv.client);
      return {
        contenu: {
          apercu: `${rv.prestation} · ${quand(rv.debut)}. Le fichier joint l'ajoute à votre agenda.`,
          surtitre: "Réservation confirmée",
          titre: nom ? `C'est noté, ${nom}` : "C'est noté",
          intro: `${a.nom} vous attend ${quand(rv.debut)}.`,
          blocs: [{ type: "rendez_vous", jour: jour(rv.debut), horaire: horaire(rv), lignes: lignesRendezVous(rv, a) }],
          bouton: { libelle: `Voir la page de ${a.nom}`, url: pageAtelier(cfg, a) },
          apres: [annulation(a), "Le fichier joint ajoute le rendez-vous à votre agenda, avec un rappel deux heures avant."],
          raison: raisonClient(a),
          lienPreferences,
        },
        piece: { nom: "rendez-vous.ics", contenu: base64(fichierAgenda(rv, a, maintenant)) },
      };
    }

    case "client_rappel": {
      const rv = rdvDe(d);
      const itineraire = lienItineraire(a);
      return {
        contenu: {
          apercu: `${rv.prestation} chez ${a.nom}, ${quandRelatif(rv.debut, maintenant)}.`,
          surtitre: "Rappel",
          titre: `Rendez-vous ${quandRelatif(rv.debut, maintenant)}`,
          intro: `Petit rappel : ${a.nom} vous attend ${quandRelatif(rv.debut, maintenant)}.`,
          blocs: [{ type: "rendez_vous", jour: jour(rv.debut), horaire: horaire(rv), lignes: lignesRendezVous(rv, a) }],
          bouton: itineraire ? { libelle: "Voir l'itinéraire", url: itineraire } : { libelle: `Voir la page de ${a.nom}`, url: pageAtelier(cfg, a) },
          apres: [annulation(a)],
          raison: raisonClient(a),
          lienPreferences,
        },
      };
    }

    case "client_changement": {
      const rv = (d.rendez_vous ?? {}) as RendezVous;
      if (d.nature === "annule") {
        const debut = d.debut ?? rv.debut;
        return {
          contenu: {
            apercu: `${a.nom} a annulé votre rendez-vous du ${quand(debut)}.`,
            surtitre: "Rendez-vous annulé",
            titre: "Votre rendez-vous est annulé",
            intro: `${a.nom} a annulé votre rendez-vous du ${quand(debut)}. Vous pouvez réserver un autre créneau quand vous le souhaitez.`,
            blocs: [
              {
                type: "rendez_vous",
                etiquette: "Annulé",
                jour: jour(debut),
                horaire: heure(debut),
                lignes: [{ libelle: "Prestation", valeur: rv.prestation ?? "Rendez-vous" }, { libelle: "Chez", valeur: a.nom }],
              },
            ],
            bouton: { libelle: "Réserver un autre créneau", url: pageAtelier(cfg, a) },
            apres: a.telephone ? [`Une question ? ${a.nom} est joignable au ${a.telephone}.`] : [],
            raison: raisonClient(a),
            lienPreferences,
          },
        };
      }
      return {
        contenu: {
          apercu: `Nouvel horaire : ${quand(rv.debut)}.`,
          surtitre: "Nouvel horaire",
          titre: "Votre rendez-vous a changé d'horaire",
          intro: `${a.nom} a déplacé votre rendez-vous. Il a désormais lieu ${quand(rv.debut)}.`,
          blocs: [
            {
              type: "rendez_vous",
              barre: d.ancien_debut ? `${jour(d.ancien_debut)}, ${heure(d.ancien_debut)}` : undefined,
              jour: jour(rv.debut),
              horaire: horaire(rv),
              lignes: lignesRendezVous(rv, a),
            },
          ],
          bouton: { libelle: `Voir la page de ${a.nom}`, url: pageAtelier(cfg, a) },
          apres: [`Ce nouvel horaire ne vous convient pas ? Prévenez ${a.nom}${a.telephone ? ` au ${a.telephone}` : ""} rapidement.`, "Le fichier joint met à jour votre agenda."],
          raison: raisonClient(a),
          lienPreferences,
        },
        piece: { nom: "rendez-vous.ics", contenu: base64(fichierAgenda(rv, a, maintenant)) },
      };
    }

    case "client_message":
    case "pro_message": {
      const pourPro = l.type === "pro_message";
      const auteur = d.auteur ?? (pourPro ? "Un client" : a.nom);
      const messages = d.messages ?? [];
      return {
        contenu: {
          apercu: messages.at(-1)?.contenu.slice(0, 120) ?? "",
          surtitre: "Message non lu",
          titre: `${auteur} vous a écrit`,
          intro:
            messages.length > 1
              ? `Vous avez ${messages.length} messages non lus de ${auteur}.`
              : `Vous avez un message non lu de ${auteur}.`,
          blocs: [{ type: "citations", auteur, messages }],
          bouton: {
            libelle: "Répondre",
            url: `${cfg.site}${pourPro ? "/espace/messages/" : "/messages/"}${d.conversation_id ?? ""}`,
          },
          apres: ["Pour ne pas encombrer votre boîte, vous recevez au plus un e-mail par conversation toutes les 12 heures."],
          raison: pourPro ? RAISON_PRO : `Vous recevez cet e-mail parce que ${a.nom} vous a écrit sur Prestia.`,
          lienPreferences,
        },
      };
    }

    case "pro_reservation": {
      const rdv = lignes.map((x) => rdvDe(x.donnees)).filter(Boolean).sort((x, y) => x.debut.localeCompare(y.debut));
      const seul = rdv.length === 1 ? rdv[0] : null;
      return {
        contenu: {
          apercu: seul ? `${seul.client} · ${seul.prestation} · ${quand(seul.debut)}` : `${rdv.length} réservations en ligne à découvrir.`,
          surtitre: "Réservation en ligne",
          titre: seul ? "Nouvelle réservation" : `${rdv.length} nouvelles réservations`,
          intro: seul ? `${seul.client} a réservé ${quand(seul.debut)}.` : `${rdv.length} clients viennent de réserver en ligne.`,
          blocs: seul
            ? [{ type: "rendez_vous", jour: jour(seul.debut), horaire: horaire(seul), lignes: lignesRendezVous(seul, a, true) }]
            : [
                {
                  type: "liste",
                  elements: rdv.map((r) => ({
                    titre: `${majuscule(jourCourt(r.debut))} · ${horaire(r)}`,
                    sousTitre: `${r.client} · ${r.prestation}`,
                    detail: [prix(r.prix_centimes), options(r), r.note].filter(Boolean).join(" · ") || undefined,
                  })),
                },
              ],
          bouton: { libelle: "Ouvrir mon agenda", url: `${cfg.site}/espace/agenda` },
          raison: RAISON_PRO,
          lienPreferences,
        },
      };
    }

    case "pro_annulation": {
      const elements = lignes
        .map((x) => {
          const rv = (x.donnees.rendez_vous ?? {}) as RendezVous;
          const debut = x.donnees.debut ?? rv.debut;
          const deplace = x.donnees.nature === "deplace";
          return {
            debut,
            titre: rv.client ?? "Un client",
            sousTitre: `${rv.prestation ?? "Rendez-vous"} · ${deplace && x.donnees.ancien_debut ? `${jourCourt(x.donnees.ancien_debut)} à ${heure(x.donnees.ancien_debut)}` : `${jourCourt(debut)} à ${heure(debut)}`}`,
            detail: deplace ? `Nouvel horaire : ${quand(rv.debut)}` : "Ce créneau est de nouveau libre.",
            etiquette: deplace ? "Déplacé" : "Annulé",
            ton: deplace ? ("normal" as const) : ("alerte" as const),
          };
        })
        .sort((x, y) => x.debut.localeCompare(y.debut));
      const seul = elements.length === 1 ? elements[0] : null;
      return {
        contenu: {
          apercu: seul ? `${seul.titre} · ${seul.sousTitre}` : `${elements.length} changements dans votre agenda.`,
          surtitre: "Votre agenda",
          titre: seul ? (seul.etiquette === "Déplacé" ? "Rendez-vous déplacé" : "Rendez-vous annulé") : `${elements.length} changements dans votre agenda`,
          intro: seul
            ? seul.etiquette === "Déplacé"
              ? `${seul.titre} a déplacé son rendez-vous.`
              : `${seul.titre} a annulé son rendez-vous.`
            : "Des clients ont annulé ou déplacé leur rendez-vous.",
          blocs: [{ type: "liste", elements: elements.map((e) => ({ titre: e.titre, sousTitre: e.sousTitre, detail: e.detail, etiquette: e.etiquette, ton: e.ton })) }],
          bouton: { libelle: "Ouvrir mon agenda", url: `${cfg.site}/espace/agenda` },
          raison: RAISON_PRO,
          lienPreferences,
        },
      };
    }

    case "pro_demain": {
      const rdv = ((d.rendez_vous ?? []) as RendezVous[]).slice().sort((x, y) => x.debut.localeCompare(y.debut));
      const premier = rdv[0];
      return {
        contenu: {
          apercu: premier ? `Premier rendez-vous à ${heure(premier.debut)} : ${premier.client}.` : "",
          surtitre: "Programme de demain",
          titre: premier ? jour(premier.debut) : "Demain",
          intro: `${rdv.length} rendez-vous${premier ? `, le premier à ${heure(premier.debut)}` : ""}.`,
          blocs: [
            {
              type: "liste",
              elements: rdv.map((r) => ({
                titre: `${horaire(r)} · ${r.client}`,
                sousTitre: r.prestation,
                detail: [options(r), r.telephone, r.note].filter(Boolean).join(" · ") || undefined,
              })),
            },
          ],
          bouton: { libelle: "Ouvrir mon agenda", url: `${cfg.site}/espace/agenda` },
          raison: `${RAISON_PRO} Ce programme est envoyé à 18 h la veille des jours où vous avez des rendez-vous.`,
          lienPreferences,
        },
      };
    }
  }
}

export function rendre(lignes: LigneEmail[], cfg: Config, maintenant = new Date()): Rendu {
  const { contenu: c, piece } = contenu(lignes, cfg, maintenant);
  const d = lignes[0].donnees;
  // Support : l'équipe répond directement à la personne, et la personne répond à l'adresse du support.
  const repondreA =
    lignes[0].type === "support_equipe" ? d.demande?.email : lignes[0].type.startsWith("support_") ? (d.demande?.contact ?? undefined) : undefined;
  return {
    sujet: sujet(lignes, cfg, maintenant),
    html: miseEnPage(c, { lienAccueil: cfg.site }),
    texte: versionTexte(c),
    piece,
    lienPreferences: c.lienPreferences ?? cfg.site,
    repondreA: repondreA || undefined,
  };
}

/** Objet de l'e-mail : l'essentiel lisible dans la liste de la boîte de réception. */
export function sujet(lignes: LigneEmail[], _cfg: Config, maintenant = new Date()): string {
  const l = lignes[0];
  const d = l.donnees;
  const a = d.atelier ?? { nom: "Votre professionnel" };
  const rv = d.rendez_vous as RendezVous | undefined;
  switch (l.type) {
    case "equipe_invitation":
      return `${a.nom} vous invite à rejoindre son équipe`;
    case "support_accuse":
      return `Demande n° ${d.demande?.numero ?? ""} bien reçue : ${d.demande?.sujet ?? ""}`;
    case "support_equipe": {
      const dem = demandeDe(d);
      return d.relance
        ? `Nouveau message sur la demande n° ${dem.numero} : ${dem.sujet}`
        : `Demande n° ${dem.numero} (${TYPES_SUPPORT[dem.type] ?? "demande"}) : ${dem.sujet}`;
    }
    case "support_reponse":
      return `Réponse à votre demande n° ${d.demande?.numero ?? ""}`;
    case "client_confirmation":
      return `Rendez-vous confirmé chez ${a.nom} · ${jourCourt(rv!.debut)} à ${heure(rv!.debut)}`;
    case "client_rappel":
      return `Rappel : ${rv!.prestation} ${quandRelatif(rv!.debut, maintenant)} chez ${a.nom}`;
    case "client_changement":
      return d.nature === "annule"
        ? `Rendez-vous annulé chez ${a.nom} · ${jourCourt(d.debut ?? rv!.debut)}`
        : `Nouvel horaire chez ${a.nom} · ${jourCourt(rv!.debut)} à ${heure(rv!.debut)}`;
    case "client_message":
      return `${d.auteur ?? a.nom} vous a écrit`;
    case "pro_message":
      return `${d.auteur ?? "Un client"} vous a écrit`;
    case "pro_reservation": {
      if (lignes.length > 1) return `${lignes.length} nouvelles réservations`;
      return `Nouvelle réservation : ${rv!.client} · ${jourCourt(rv!.debut)} à ${heure(rv!.debut)}`;
    }
    case "pro_annulation": {
      if (lignes.length > 1) return `${lignes.length} changements dans votre agenda`;
      const r = (d.rendez_vous ?? {}) as RendezVous;
      return d.nature === "deplace" ? `Rendez-vous déplacé : ${r.client}` : `Rendez-vous annulé : ${r.client} · ${jourCourt(d.debut ?? r.debut)}`;
    }
    case "pro_demain": {
      const liste = (d.rendez_vous ?? []) as RendezVous[];
      const premier = liste.map((r) => r.debut).sort()[0];
      return `Demain : ${liste.length} rendez-vous${premier ? `, premier à ${heure(premier)}` : ""}`;
    }
  }
}

/* ================================================================== */
/* Traitement de la file                                               */
/* ================================================================== */

export type Message = {
  destinataire: string;
  type: TypeEmail;
  sujet: string;
  html: string;
  texte: string;
  piece?: { nom: string; contenu: string };
  lienPreferences: string;
  repondreA?: string;
};

/** Les lignes d'un même groupe partent en un seul e-mail (même destinataire). */
export function regrouper(lignes: LigneEmail[]): LigneEmail[][] {
  const groupes = new Map<string, LigneEmail[]>();
  for (const l of lignes) {
    const cle = l.cle_groupe ? `${l.cle_groupe}|${l.destinataire}` : l.id;
    groupes.set(cle, [...(groupes.get(cle) ?? []), l]);
  }
  return [...groupes.values()];
}

export type Bilan = { envoyes: number; echecs: number; emails: number };

/** Récupère les e-mails dus, les écrit, les envoie, et rend compte à la base. */
export async function traiterFile(o: {
  recuperer: () => Promise<LigneEmail[]>;
  envoyer: (m: Message) => Promise<void>;
  marquer: (ids: string[], envoye: boolean, erreur?: string) => Promise<void>;
  config: Config;
  maintenant?: Date;
}): Promise<Bilan> {
  const lignes = await o.recuperer();
  const bilan: Bilan = { envoyes: 0, echecs: 0, emails: lignes.length };
  for (const groupe of regrouper(lignes)) {
    const ids = groupe.map((l) => l.id);
    try {
      const r = rendre(groupe, o.config, o.maintenant);
      await o.envoyer({
        destinataire: groupe[0].destinataire,
        type: groupe[0].type,
        sujet: r.sujet,
        html: r.html,
        texte: r.texte,
        piece: r.piece,
        lienPreferences: r.lienPreferences,
        repondreA: r.repondreA,
      });
      await o.marquer(ids, true);
      bilan.envoyes += 1;
    } catch (e) {
      await o.marquer(ids, false, e instanceof Error ? e.message : String(e));
      bilan.echecs += 1;
    }
  }
  return bilan;
}

/** Envoi par l'API de Brevo (offre gratuite : 300 e-mails par jour). */
export function envoyeurBrevo(cle: string, expediteur: { email: string; nom: string }, f: typeof fetch = fetch) {
  return async (m: Message) => {
    const reponse = await f("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": cle, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { email: expediteur.email, name: expediteur.nom },
        to: [{ email: m.destinataire }],
        subject: m.sujet,
        htmlContent: m.html,
        textContent: m.texte,
        tags: [m.type],
        headers: { "List-Unsubscribe": `<${m.lienPreferences}>` },
        ...(m.repondreA ? { replyTo: { email: m.repondreA } } : {}),
        ...(m.piece ? { attachment: [{ name: m.piece.nom, content: m.piece.contenu }] } : {}),
      }),
    });
    if (!reponse.ok) throw new Error(`Brevo ${reponse.status} : ${(await reponse.text()).slice(0, 300)}`);
  };
}

/* ================================================================== */
/* Modèles de Supabase Auth (supabase/templates)                       */
/* ================================================================== */

export type ModeleAuth = { fichier: string; cle: string; sujet: string; html: string };

const RAISON_AUTH = "Cet e-mail vous est envoyé par Prestia à la suite d'une demande faite avec votre adresse.";
const SECOURS = (url: string) => `Le bouton ne s'ouvre pas ? Copiez ce lien dans votre navigateur : <a href="${url}" style="color:${COULEURS.encreDouce};word-break:break-all;">${url}</a>`;

/** Modèles HTML à coller dans Supabase (Authentication, Emails) ou à référencer dans config.toml. */
export function modelesAuth(): ModeleAuth[] {
  const accueil = "{{ .SiteURL }}";
  const modele = (fichier: string, cle: string, sujetModele: string, c: Omit<Contenu, "raison"> & { raison?: string }): ModeleAuth => ({
    fichier,
    cle,
    sujet: sujetModele,
    html: miseEnPage({ raison: RAISON_AUTH, ...c }, { lienAccueil: accueil, brut: true }),
  });
  return [
    modele("confirmation.html", "confirmation", "Confirmez votre adresse e-mail", {
      apercu: "Une dernière étape pour activer votre compte Prestia.",
      surtitre: "Bienvenue",
      titre: "Confirmez votre adresse",
      intro: "Merci de rejoindre Prestia. Confirmez votre adresse e-mail pour activer votre compte.",
      blocs: [],
      bouton: { libelle: "Confirmer mon adresse", url: "{{ .ConfirmationURL }}" },
      apres: ["Vous n'avez pas créé de compte ? Ignorez simplement cet e-mail.", SECOURS("{{ .ConfirmationURL }}")],
    }),
    modele("invitation.html", "invite", "Vous êtes invité sur Prestia", {
      apercu: "Acceptez l'invitation pour créer votre compte.",
      surtitre: "Invitation",
      titre: "Vous êtes invité sur Prestia",
      intro: "Un compte Prestia vous attend. Acceptez l'invitation pour choisir votre mot de passe.",
      blocs: [],
      bouton: { libelle: "Accepter l'invitation", url: "{{ .ConfirmationURL }}" },
      apres: ["Vous ne vous attendiez pas à cette invitation ? Ignorez cet e-mail.", SECOURS("{{ .ConfirmationURL }}")],
    }),
    modele("lien-magique.html", "magic_link", "Votre lien de connexion à Prestia", {
      apercu: "Un clic pour vous connecter, sans mot de passe.",
      surtitre: "Connexion",
      titre: "Votre lien de connexion",
      intro: "Cliquez sur le bouton pour vous connecter à Prestia. Le lien ne fonctionne qu'une fois.",
      blocs: [],
      bouton: { libelle: "Me connecter", url: "{{ .ConfirmationURL }}" },
      apres: ["Vous n'avez pas demandé à vous connecter ? Ignorez cet e-mail, votre compte reste protégé.", SECOURS("{{ .ConfirmationURL }}")],
    }),
    modele("changement-email.html", "email_change", "Confirmez votre nouvelle adresse e-mail", {
      apercu: "Confirmez le changement d'adresse de votre compte.",
      surtitre: "Votre compte",
      titre: "Confirmez votre nouvelle adresse",
      intro: "Vous avez demandé à remplacer {{ .Email }} par {{ .NewEmail }} pour votre compte Prestia.",
      blocs: [],
      bouton: { libelle: "Confirmer le changement", url: "{{ .ConfirmationURL }}" },
      apres: ["Vous n'êtes pas à l'origine de cette demande ? Ignorez cet e-mail : votre adresse ne change pas.", SECOURS("{{ .ConfirmationURL }}")],
    }),
    modele("reinitialisation.html", "recovery", "Réinitialisez votre mot de passe Prestia", {
      apercu: "Choisissez un nouveau mot de passe.",
      surtitre: "Mot de passe",
      titre: "Choisissez un nouveau mot de passe",
      intro: "Vous avez demandé à réinitialiser le mot de passe de votre compte Prestia.",
      blocs: [],
      bouton: { libelle: "Choisir un nouveau mot de passe", url: "{{ .ConfirmationURL }}" },
      apres: ["Vous n'êtes pas à l'origine de cette demande ? Ignorez cet e-mail : votre mot de passe ne change pas.", SECOURS("{{ .ConfirmationURL }}")],
    }),
    modele("reauthentification.html", "reauthentication", "Votre code de confirmation Prestia", {
      apercu: "Votre code pour confirmer cette action.",
      surtitre: "Sécurité",
      titre: "Votre code de confirmation",
      intro: "Saisissez ce code dans Prestia pour confirmer l'action en cours.",
      blocs: [{ type: "code", code: "{{ .Token }}" }],
      apres: ["Vous n'êtes pas à l'origine de cette demande ? Ignorez cet e-mail et changez votre mot de passe par précaution."],
    }),
  ];
}
