import { describe, expect, it, vi } from "vitest";
import { envoyeurBrevo, rendre, type LigneEmail } from "../../../supabase/functions/_shared/emails";
import {
  LIMITES,
  QUESTIONS,
  THEMES,
  THEMES_DE,
  emailValide,
  erreursSaisie,
  lienEmail,
  normaliser,
  questionsParTheme,
  questionsPour,
  rechercher,
  type Saisie,
} from "@/lib/support";

/* ------------------------------------------------------------------ */
/* Questions fréquentes                                                */
/* ------------------------------------------------------------------ */

describe("Questions fréquentes", () => {
  it("chaque question est unique, rangée dans un thème connu et destinée à au moins un public", () => {
    const ids = QUESTIONS.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const q of QUESTIONS) {
      expect(Object.keys(THEMES)).toContain(q.theme);
      expect(q.pour.length).toBeGreaterThan(0);
      expect(q.reponse.length).toBeGreaterThan(20);
    }
  });

  it("le ton de la charte : vouvoiement, sans point d'exclamation", () => {
    for (const q of QUESTIONS) {
      const texte = `${q.question} ${q.reponse}`;
      expect(texte).not.toContain("!");
      expect(texte).not.toMatch(/(?<!\p{L})(tu|ton|ta|tes|toi)(?!\p{L})/iu);
    }
  });

  it("les clients ne voient pas les questions réservées aux pros, et inversement", () => {
    const client = questionsPour("client").map((q) => q.id);
    const pro = questionsPour("pro").map((q) => q.id);
    expect(client).toEqual(expect.arrayContaining(["reserver", "annuler-client", "rappel-client"]));
    expect(client).not.toContain("conges");
    expect(pro).toEqual(expect.arrayContaining(["commencer", "conges", "paiement"]));
    expect(pro).not.toContain("reserver");
  });

  it("regroupe par thème, dans l'ordre prévu pour chaque public, sans thème vide", () => {
    for (const p of ["pro", "client"] as const) {
      const groupes = questionsParTheme(p);
      expect(groupes.every((g) => g.questions.length > 0)).toBe(true);
      const ordre = groupes.map((g) => g.theme).filter((t) => THEMES_DE[p].includes(t));
      expect(ordre).toEqual(THEMES_DE[p].filter((t) => ordre.includes(t)));
      expect(groupes.flatMap((g) => g.questions)).toHaveLength(questionsPour(p).length);
    }
  });
});

describe("Recherche", () => {
  it("ignore accents, majuscules et ponctuation", () => {
    expect(normaliser("Où est l'AGENDA ? Congés")).toBe(normaliser("ou est l agenda conges"));
  });

  it("trouve par le titre en premier, puis par la réponse", () => {
    const r = rechercher("congés", "pro");
    expect(r[0].id).toBe("conges");
    expect(rechercher("FACTURE", "pro")[0].id).toBe("factures");
  });

  it("reste dans le public choisi", () => {
    expect(rechercher("annuler", "client").map((q) => q.id)).toContain("annuler-client");
    expect(rechercher("annuler", "client").every((q) => q.pour.includes("client"))).toBe(true);
  });

  it("rien pour une saisie vide, des mots vides ou un sujet inconnu", () => {
    expect(rechercher("", "pro")).toEqual([]);
    expect(rechercher("   le de la  ", "pro")).toEqual([]);
    expect(rechercher("zzqx", "client")).toEqual([]);
  });
});

/* ------------------------------------------------------------------ */
/* Formulaire                                                          */
/* ------------------------------------------------------------------ */

const SAISIE: Saisie = {
  type: "probleme",
  theme: "agenda",
  sujet: "Créneau en double",
  message: "Le même créneau apparaît deux fois dans mon agenda.",
  email: "",
  nom: "",
  page: "/espace/agenda",
};

describe("Vérification du formulaire", () => {
  it("une demande complète passe, avec ou sans compte", () => {
    expect(erreursSaisie(SAISIE, { connecte: true })).toEqual({});
    expect(erreursSaisie({ ...SAISIE, email: "lea@exemple.fr" }, { connecte: false })).toEqual({});
  });

  it("signale chaque champ manquant", () => {
    const e = erreursSaisie({ ...SAISIE, type: null, theme: "", sujet: " a ", message: "court" }, { connecte: true });
    expect(Object.keys(e).sort()).toEqual(["message", "sujet", "theme", "type"]);
  });

  it("refuse les textes trop longs", () => {
    const e = erreursSaisie({ ...SAISIE, sujet: "x".repeat(LIMITES.sujetMax + 1), message: "x".repeat(LIMITES.messageMax + 1) }, { connecte: true });
    expect(e.sujet).toBe("120 caractères au plus.");
    expect(e.message).toBe("4000 caractères au plus.");
  });

  it("sans compte, l'adresse est obligatoire et vérifiée", () => {
    expect(erreursSaisie(SAISIE, { connecte: false }).email).toBeDefined();
    expect(erreursSaisie({ ...SAISIE, email: "lea@" }, { connecte: false }).email).toBeDefined();
    expect(emailValide(" lea.martin@exemple.fr ")).toBe(true);
    expect(emailValide("lea martin@exemple.fr")).toBe(false);
  });

  it("le lien e-mail pré-remplit l'objet", () => {
    expect(lienEmail("support@prestia.fr")).toBe("mailto:support@prestia.fr?subject=Prestia%20%3A%20");
  });
});

/* ------------------------------------------------------------------ */
/* E-mails du support                                                  */
/* ------------------------------------------------------------------ */

const CFG = { site: "https://prestia.fr" };
const DEMANDE = {
  id: "d1",
  numero: 1042,
  type: "probleme" as const,
  theme: "agenda",
  sujet: "Créneau en double",
  message: "Ligne 1\nLigne 2 <b>gras</b>",
  email: "lea@exemple.fr",
  nom: "Léa Martin",
  profil: "pro" as const,
  page: "/espace/agenda",
  navigateur: "Firefox",
  compte: true,
  delai: "sous 2 jours ouvrés",
  contact: "support@prestia.fr",
};
const ligne = (type: LigneEmail["type"], donnees: object): LigneEmail => ({
  id: type,
  type,
  destinataire: "lea@exemple.fr",
  cle_groupe: null,
  jeton: "4f2c7c1e-0000-4000-8000-000000000001",
  donnees: donnees as LigneEmail["donnees"],
});

describe("E-mails du support", () => {
  it("accusé de réception : numéro, délai, lien de suivi, signé Gloss", () => {
    const r = rendre([ligne("support_accuse", { demande: DEMANDE, copie: true })], CFG);
    expect(r.sujet).toBe("Demande n° 1042 bien reçue : Créneau en double");
    expect(r.texte).toContain("Bonjour Léa, c'est Gloss.");
    expect(r.texte).toContain("sous 2 jours ouvrés");
    expect(r.html).toContain("https://prestia.fr/aide/demandes/d1");
    expect(r.html).toContain("Ligne 2 &lt;b&gt;gras&lt;/b&gt;");
    expect(r.html).not.toContain("<b>gras</b>");
    expect(r.repondreA).toBe("support@prestia.fr");
  });

  it("accusé sans compte : le message n'est pas recopié, pas de lien de suivi", () => {
    const r = rendre([ligne("support_accuse", { demande: { ...DEMANDE, compte: false }, copie: false })], CFG);
    expect(r.texte).not.toContain("Ligne 1");
    expect(r.html).not.toContain("/aide/demandes/");
    expect(r.texte).toContain("en rappelant le numéro 1042");
  });

  it("e-mail à l'équipe : tout le contexte, et la réponse part directement à la personne", () => {
    const r = rendre([ligne("support_equipe", { demande: DEMANDE })], CFG);
    expect(r.sujet).toBe("Demande n° 1042 (signalement) : Créneau en double");
    expect(r.texte).toContain("Léa Martin · lea@exemple.fr (professionnel) · Agenda et réservations");
    expect(r.texte).toContain("Page : /espace/agenda");
    expect(r.texte).toContain("select support_repondre_equipe(1042, 'Votre réponse');");
    expect(r.html).toContain("white-space:pre-line");
    expect(r.repondreA).toBe("lea@exemple.fr");
  });

  it("e-mail à l'équipe après une précision", () => {
    const r = rendre([ligne("support_equipe", { demande: DEMANDE, relance: "Toujours là ce matin." })], CFG);
    expect(r.sujet).toBe("Nouveau message sur la demande n° 1042 : Créneau en double");
    expect(r.texte).toContain("Toujours là ce matin.");
  });

  it("réponse de l'équipe : le texte, et un lien pour répondre", () => {
    const r = rendre([ligne("support_reponse", { demande: DEMANDE, reponse: "C'est corrigé, merci." })], CFG);
    expect(r.sujet).toBe("Réponse à votre demande n° 1042");
    expect(r.texte).toContain("C'est corrigé, merci.");
    expect(r.html).toContain("https://prestia.fr/aide/demandes/d1");
    expect(r.repondreA).toBe("support@prestia.fr");
  });

  it("aucun point d'exclamation dans les e-mails du support", () => {
    for (const type of ["support_accuse", "support_equipe", "support_reponse"] as const) {
      const r = rendre([ligne(type, { demande: { ...DEMANDE, message: "Bonjour" }, copie: true, reponse: "Voici." })], CFG);
      expect(r.sujet + r.texte).not.toContain("!");
    }
  });

  it("Brevo reçoit l'adresse de réponse", async () => {
    const appel = vi.fn(async () => new Response("{}", { status: 201 }));
    const envoyer = envoyeurBrevo("cle", { email: "bonjour@prestia.fr", nom: "Prestia" }, appel as unknown as typeof fetch);
    await envoyer({ destinataire: "equipe@prestia.fr", type: "support_equipe", sujet: "S", html: "<p>H</p>", texte: "T", lienPreferences: "https://prestia.fr", repondreA: "lea@exemple.fr" });
    const corps = JSON.parse(String((appel.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(corps.replyTo).toEqual({ email: "lea@exemple.fr" });
  });
});
