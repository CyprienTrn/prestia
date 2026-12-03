import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  adresse,
  base64,
  echapper,
  envoyeurBrevo,
  fichierAgenda,
  heure,
  jour,
  modelesAuth,
  prix,
  quandRelatif,
  regrouper,
  rendre,
  traiterFile,
  type LigneEmail,
  type Message,
} from "../../../supabase/functions/_shared/emails";
import {
  avecChoix,
  emailActif,
  enregistrerMesPreferencesEmails,
  mesPreferencesEmails,
  preferencesParJeton,
  reglerParJeton,
  sansEmail,
} from "@/lib/emailsService";
import { echec, ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

const CFG = { site: "https://prestia.fr" };
const MAINTENANT = new Date("2026-11-25T09:00:00Z");
const ATELIER = {
  nom: "Atelier Léa",
  slug: "atelier-lea",
  type_lieu: "salon",
  adresse: "12 rue des Lilas",
  code_postal: "37000",
  ville: "Tours",
  telephone: "06 12 34 56 78",
  annulation_delai_heures: 24,
};
const rv = (id: string, debut: string, client = "Léa Martin", prestation = "Pose complète gel") => ({
  id,
  debut,
  fin: new Date(new Date(debut).getTime() + 90 * 60_000).toISOString(),
  prestation,
  prix_centimes: 5500,
  client,
  telephone: "06 98 76 54 32",
  note: null,
  options: [{ nom: "Nail art", quantite: 4 }],
  en_ligne: true,
});
const ligne = (type: LigneEmail["type"], donnees: object, extra: Partial<LigneEmail> = {}): LigneEmail => ({
  id: type,
  type,
  destinataire: "lea@exemple.fr",
  cle_groupe: null,
  jeton: "4f2c7c1e-0000-4000-8000-000000000001",
  donnees: { atelier: ATELIER, ...donnees } as LigneEmail["donnees"],
  ...extra,
});

/* ================================================================== */
/* Mise en forme                                                       */
/* ================================================================== */

describe("Mise en forme", () => {
  it("échappe tout texte saisi", () => {
    expect(echapper(`<script>alert("x")</script> & 'y'`)).toBe("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;");
  });

  it("écrit les dates et heures à l'heure de Paris", () => {
    expect(jour("2026-11-26T09:30:00Z")).toBe("Jeudi 26 novembre");
    expect(heure("2026-11-26T09:30:00Z")).toBe("10 h 30");
    expect(heure("2026-07-02T07:00:00Z")).toBe("9 h");
    expect(quandRelatif("2026-11-25T15:00:00Z", MAINTENANT)).toBe("aujourd'hui à 16 h");
    expect(quandRelatif("2026-11-26T09:30:00Z", MAINTENANT)).toBe("demain à 10 h 30");
    expect(quandRelatif("2026-11-28T09:30:00Z", MAINTENANT)).toBe("samedi 28 novembre à 10 h 30");
  });

  it("écrit les prix et l'adresse", () => {
    expect(prix(5500)?.replace(/\s/g, " ")).toBe("55 €");
    expect(prix(4250)?.replace(/\s/g, " ")).toBe("42,50 €");
    expect(prix(null)).toBeNull();
    expect(adresse(ATELIER)).toBe("12 rue des Lilas, 37000 Tours");
    expect(adresse({ nom: "X", type_lieu: "domicile" })).toMatch(/^À domicile/);
    expect(adresse({ nom: "X" })).toBeNull();
  });
});

/* ================================================================== */
/* Modèles                                                             */
/* ================================================================== */

describe("E-mails aux clients", () => {
  it("confirmation : rendez-vous détaillé, conditions d'annulation, fichier d'agenda", () => {
    const r = rendre([ligne("client_confirmation", { rendez_vous: rv("r1", "2026-11-26T09:30:00Z") })], CFG, MAINTENANT);
    expect(r.sujet).toBe("Rendez-vous confirmé chez Atelier Léa · jeu. 26 nov. à 10 h 30");
    expect(r.html).toContain("C&#39;est noté, Léa");
    expect(r.html).toContain("Jeudi 26 novembre");
    expect(r.html).toContain("10 h 30 – 12 h");
    expect(r.html).toContain("Nail art × 4");
    expect(r.html).toContain("https://www.google.com/maps/search/?api=1&amp;query=12%20rue%20des%20Lilas%2C%2037000%20Tours");
    expect(r.texte).toContain("Prévenez Atelier Léa au 06 12 34 56 78 au moins 24 h avant");
    expect(r.html).toContain('href="https://prestia.fr/pros/atelier-lea"');
    expect(r.piece?.nom).toBe("rendez-vous.ics");
    expect(atob(r.piece!.contenu)).toContain("DTSTART:20261126T093000Z");
    expect(r.lienPreferences).toBe("https://prestia.fr/emails?jeton=4f2c7c1e-0000-4000-8000-000000000001");
    expect(r.html).toContain("Gérer mes e-mails");
  });

  it("rappel : « demain », bouton vers l'itinéraire", () => {
    const r = rendre([ligne("client_rappel", { rendez_vous: rv("r1", "2026-11-26T09:30:00Z") })], CFG, MAINTENANT);
    expect(r.sujet).toBe("Rappel : Pose complète gel demain à 10 h 30 chez Atelier Léa");
    expect(r.html).toContain("Voir l&#39;itinéraire");
    expect(r.piece).toBeUndefined();
  });

  it("rappel sans adresse : bouton vers la page de l'atelier", () => {
    const r = rendre([ligne("client_rappel", { atelier: { nom: "Studio Zoé", slug: "studio-zoe" }, rendez_vous: rv("r1", "2026-11-26T09:30:00Z") })], CFG, MAINTENANT);
    expect(r.html).toContain("Voir la page de Studio Zoé");
    expect(r.texte).toContain("Prévenez Studio Zoé dès que possible");
  });

  it("annulation par le pro", () => {
    const r = rendre(
      [ligne("client_changement", { nature: "annule", debut: "2026-11-26T09:30:00Z", rendez_vous: { prestation_nom: "Pose", prestation: "Pose complète gel" } })],
      CFG,
      MAINTENANT,
    );
    expect(r.sujet).toBe("Rendez-vous annulé chez Atelier Léa · jeu. 26 nov.");
    expect(r.html).toContain("Votre rendez-vous est annulé");
    expect(r.html).toContain("Réserver un autre créneau");
  });

  it("déplacement : ancien horaire barré, nouveau fichier d'agenda", () => {
    const r = rendre(
      [ligne("client_changement", { nature: "deplace", ancien_debut: "2026-11-26T09:30:00Z", rendez_vous: rv("r1", "2026-11-28T13:00:00Z") })],
      CFG,
      MAINTENANT,
    );
    expect(r.sujet).toBe("Nouvel horaire chez Atelier Léa · sam. 28 nov. à 14 h");
    expect(r.html).toMatch(/line-through;[^>]*>Jeudi 26 novembre, 10 h 30/);
    expect(atob(r.piece!.contenu)).toContain("DTSTART:20261128T130000Z");
  });

  it("message non lu : extraits et lien pour répondre", () => {
    const r = rendre(
      [ligne("client_message", { conversation_id: "c1", auteur: "Atelier Léa", messages: [{ contenu: "Je dois <décaler>", le: "2026-11-25T08:10:00Z" }] })],
      CFG,
      MAINTENANT,
    );
    expect(r.sujet).toBe("Atelier Léa vous a écrit");
    expect(r.html).toContain("Je dois &lt;décaler&gt;");
    expect(r.html).toContain('href="https://prestia.fr/messages/c1"');
    expect(r.texte).toContain("au plus un e-mail par conversation toutes les 12 heures");
  });
});

describe("E-mails aux pros", () => {
  it("une réservation : le détail, client et téléphone compris", () => {
    const r = rendre([ligne("pro_reservation", { rendez_vous: rv("r1", "2026-11-27T09:30:00Z") })], CFG, MAINTENANT);
    expect(r.sujet).toBe("Nouvelle réservation : Léa Martin · ven. 27 nov. à 10 h 30");
    expect(r.html).toContain("Léa Martin · 06 98 76 54 32");
    expect(r.html).toContain('href="https://prestia.fr/espace/agenda"');
    expect(r.html).not.toContain("Adresse");
  });

  it("plusieurs réservations : un seul e-mail, dans l'ordre chronologique", () => {
    const lignes = [
      ligne("pro_reservation", { rendez_vous: rv("b", "2026-11-28T14:00:00Z", "Zoé Bernard") }, { id: "b" }),
      ligne("pro_reservation", { rendez_vous: rv("a", "2026-11-27T09:30:00Z", "Léa Martin") }, { id: "a" }),
    ];
    const r = rendre(lignes, CFG, MAINTENANT);
    expect(r.sujet).toBe("2 nouvelles réservations");
    expect(r.texte.indexOf("Léa Martin")).toBeLessThan(r.texte.indexOf("Zoé Bernard"));
  });

  it("annulations et déplacements regroupés", () => {
    const r = rendre(
      [
        ligne("pro_annulation", { nature: "annule", debut: "2026-11-27T09:30:00Z", rendez_vous: { client: "Léa Martin", prestation: "Pose" } }, { id: "a" }),
        ligne("pro_annulation", { nature: "deplace", ancien_debut: "2026-11-28T14:00:00Z", rendez_vous: rv("b", "2026-11-29T10:00:00Z", "Zoé Bernard") }, { id: "b" }),
      ],
      CFG,
      MAINTENANT,
    );
    expect(r.sujet).toBe("2 changements dans votre agenda");
    expect(r.texte).toContain("Léa Martin (Annulé)");
    expect(r.texte).toContain("Zoé Bernard (Déplacé)");
    expect(r.texte).toContain("Nouvel horaire : dimanche 29 novembre à 11 h");
  });

  it("une annulation seule", () => {
    const r = rendre(
      [ligne("pro_annulation", { nature: "annule", debut: "2026-11-27T09:30:00Z", rendez_vous: { client: "Léa Martin", prestation: "Pose" } })],
      CFG,
      MAINTENANT,
    );
    expect(r.sujet).toBe("Rendez-vous annulé : Léa Martin · ven. 27 nov.");
    expect(r.texte).toContain("Ce créneau est de nouveau libre.");
  });

  it("programme du lendemain", () => {
    const r = rendre(
      [
        ligne("pro_demain", {
          jour: "2026-11-26",
          rendez_vous: [rv("b", "2026-11-26T13:00:00Z", "Zoé Bernard"), rv("a", "2026-11-26T08:30:00Z", "Léa Martin")],
        }),
      ],
      CFG,
      MAINTENANT,
    );
    expect(r.sujet).toBe("Demain : 2 rendez-vous, premier à 9 h 30");
    expect(r.texte.indexOf("Léa Martin")).toBeLessThan(r.texte.indexOf("Zoé Bernard"));
  });

  it("message d'un client", () => {
    const r = rendre([ligne("pro_message", { conversation_id: "c1", auteur: "Léa Martin", messages: [{ contenu: "Bonjour", le: "2026-11-25T08:10:00Z" }, { contenu: "Merci", le: "2026-11-25T08:11:00Z" }] })], CFG, MAINTENANT);
    expect(r.sujet).toBe("Léa Martin vous a écrit");
    expect(r.html).toContain("Vous avez 2 messages non lus de Léa Martin.");
    expect(r.html).toContain('href="https://prestia.fr/espace/messages/c1"');
  });

  it("aucun texte n'a de point d'exclamation", () => {
    const types: LigneEmail[] = [
      ligne("client_confirmation", { rendez_vous: rv("r", "2026-11-26T09:30:00Z") }),
      ligne("client_rappel", { rendez_vous: rv("r", "2026-11-26T09:30:00Z") }),
      ligne("client_changement", { nature: "annule", debut: "2026-11-26T09:30:00Z", rendez_vous: {} }),
      ligne("pro_reservation", { rendez_vous: rv("r", "2026-11-26T09:30:00Z") }),
      ligne("pro_demain", { rendez_vous: [rv("r", "2026-11-26T09:30:00Z")] }),
    ];
    for (const l of types) expect(rendre([l], CFG, MAINTENANT).texte).not.toMatch(/!/);
    // Texte visible des modèles Supabase (hors doctype et feuille de style).
    for (const m of modelesAuth()) expect(m.html.replace(/<!DOCTYPE[^>]*>/, "").replace(/<style>[\s\S]*?<\/style>/, "")).not.toMatch(/!/);
  });
});

/* ================================================================== */
/* Fichier d'agenda                                                    */
/* ================================================================== */

describe("Fichier d'agenda", () => {
  it("décrit le rendez-vous en heure universelle, avec un rappel", () => {
    const ics = fichierAgenda(rv("r1", "2026-11-26T09:30:00Z"), { ...ATELIER, nom: "Atelier, Léa; & co" }, MAINTENANT);
    expect(ics.split("\r\n")).toEqual(
      expect.arrayContaining([
        "UID:r1@prestia",
        "DTSTART:20261126T093000Z",
        "DTEND:20261126T110000Z",
        "SUMMARY:Pose complète gel chez Atelier\\, Léa\\; & co",
        "LOCATION:12 rue des Lilas\\, 37000 Tours",
        "TRIGGER:-PT2H",
      ]),
    );
  });

  it("encode le texte accentué en base64", () => {
    const encode = base64("Léa · 10 h");
    expect(new TextDecoder().decode(Uint8Array.from(atob(encode), (c) => c.charCodeAt(0)))).toBe("Léa · 10 h");
  });
});

/* ================================================================== */
/* Traitement de la file                                               */
/* ================================================================== */

describe("Traitement de la file", () => {
  const resa = (id: string, destinataire = "pro@atelier.fr") =>
    ligne("pro_reservation", { rendez_vous: rv(id, "2026-11-27T09:30:00Z") }, { id, destinataire, cle_groupe: "resa:p1" });

  it("regroupe par groupe et par destinataire", () => {
    const groupes = regrouper([resa("a"), resa("b"), ligne("client_rappel", { rendez_vous: rv("c", "2026-11-26T09:30:00Z") }, { id: "c" })]);
    expect(groupes.map((g) => g.map((l) => l.id))).toEqual([["a", "b"], ["c"]]);
  });

  it("envoie, puis marque comme envoyés tous les e-mails du groupe", async () => {
    const envoyes: Message[] = [];
    const marquer = vi.fn(async () => {});
    const bilan = await traiterFile({
      recuperer: async () => [resa("a"), resa("b")],
      envoyer: async (m) => {
        envoyes.push(m);
      },
      marquer,
      config: CFG,
      maintenant: MAINTENANT,
    });
    expect(bilan).toEqual({ envoyes: 1, echecs: 0, emails: 2 });
    expect(envoyes[0]).toMatchObject({ destinataire: "pro@atelier.fr", sujet: "2 nouvelles réservations", type: "pro_reservation" });
    expect(marquer).toHaveBeenCalledWith(["a", "b"], true);
  });

  it("un échec n'empêche pas les autres envois, et il est signalé à la base", async () => {
    const marquer = vi.fn(async () => {});
    const bilan = await traiterFile({
      recuperer: async () => [resa("a", "un@x.fr"), resa("b", "deux@x.fr")],
      envoyer: async (m) => {
        if (m.destinataire === "un@x.fr") throw new Error("Brevo 500");
      },
      marquer,
      config: CFG,
      maintenant: MAINTENANT,
    });
    expect(bilan).toEqual({ envoyes: 1, echecs: 1, emails: 2 });
    expect(marquer).toHaveBeenCalledWith(["a"], false, "Brevo 500");
    expect(marquer).toHaveBeenCalledWith(["b"], true);
  });

  it("envoie par l'API de Brevo, avec la pièce jointe et le lien de désinscription", async () => {
    const appel = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response("{}", { status: 201 }));
    const envoyer = envoyeurBrevo("cle-brevo", { email: "bonjour@prestia.fr", nom: "Prestia" }, appel as unknown as typeof fetch);
    await envoyer({ destinataire: "lea@x.fr", type: "client_confirmation", sujet: "S", html: "<p>H</p>", texte: "T", piece: { nom: "rendez-vous.ics", contenu: "QQ==" }, lienPreferences: "https://prestia.fr/emails?jeton=j" });
    const [url, init] = appel.mock.calls[0];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect((init!.headers as Record<string, string>)["api-key"]).toBe("cle-brevo");
    expect(JSON.parse(String(init!.body))).toEqual({
      sender: { email: "bonjour@prestia.fr", name: "Prestia" },
      to: [{ email: "lea@x.fr" }],
      subject: "S",
      htmlContent: "<p>H</p>",
      textContent: "T",
      tags: ["client_confirmation"],
      headers: { "List-Unsubscribe": "<https://prestia.fr/emails?jeton=j>" },
      attachment: [{ name: "rendez-vous.ics", content: "QQ==" }],
    });
  });

  it("une réponse en erreur de Brevo devient une erreur d'envoi", async () => {
    const appel = vi.fn(async () => new Response("quota", { status: 429 }));
    const envoyer = envoyeurBrevo("cle", { email: "a@b.fr", nom: "Prestia" }, appel as unknown as typeof fetch);
    await expect(envoyer({ destinataire: "x@y.fr", type: "pro_demain", sujet: "S", html: "", texte: "", lienPreferences: "" })).rejects.toThrow("Brevo 429 : quota");
  });
});

/* ================================================================== */
/* Modèles de Supabase Auth                                            */
/* ================================================================== */

describe("Modèles de Supabase Auth", () => {
  const modeles = modelesAuth();

  it("couvrent les six e-mails de Supabase Auth", () => {
    expect(modeles.map((m) => m.cle)).toEqual(["confirmation", "invite", "magic_link", "email_change", "recovery", "reauthentication"]);
  });

  it("utilisent les variables de Supabase", () => {
    for (const m of modeles.filter((x) => x.cle !== "reauthentication")) expect(m.html).toContain('href="{{ .ConfirmationURL }}"');
    expect(modeles.find((m) => m.cle === "reauthentication")!.html).toContain("{{ .Token }}");
    expect(modeles.find((m) => m.cle === "email_change")!.html).toContain("remplacer {{ .Email }} par {{ .NewEmail }}");
    for (const m of modeles) expect(m.html).toContain('href="{{ .SiteURL }}"');
  });

  it("les fichiers de supabase/templates sont à jour", () => {
    for (const m of modeles) {
      const fichier = readFileSync(join(process.cwd(), "supabase", "templates", m.fichier), "utf8");
      expect(fichier.trim(), `${m.fichier} : relancez la génération des modèles`).toBe(m.html.trim());
    }
  });
});

/* ================================================================== */
/* Service des préférences                                             */
/* ================================================================== */

describe("Préférences e-mail", () => {
  it("applique les valeurs par défaut et « ne plus rien recevoir »", () => {
    expect(emailActif({}, "client_rappel")).toBe(true);
    expect(emailActif({}, "pro_demain")).toBe(false);
    expect(emailActif({ client_rappel: false }, "client_rappel")).toBe(false);
    expect(emailActif({ tous: false, client_rappel: true }, "client_rappel")).toBe(false);
    expect(emailActif({ tous: false }, "client_saisie")).toBe(true);
  });

  it("réactiver un e-mail lève « ne plus rien recevoir »", () => {
    expect(avecChoix({ tous: false }, "client_rappel", true)).toEqual({ client_rappel: true });
    expect(avecChoix({ tous: false }, "client_rappel", false)).toEqual({ tous: false, client_rappel: false });
    expect(sansEmail({ client_rappel: true })).toEqual({ client_rappel: true, tous: false });
  });

  it("lit et enregistre les préférences du compte", async () => {
    sb.repondreRpc("emails_mes_preferences", ok({ email: "lea@x.fr", choix: { client_rappel: false, pirate: "oui" } }));
    expect(await mesPreferencesEmails()).toEqual({ email: "lea@x.fr", choix: { client_rappel: false } });
    await enregistrerMesPreferencesEmails({ pro_demain: true });
    expect(sb.appelsRpc("emails_regler_mes_preferences")[0].params).toEqual({ p_choix: { pro_demain: true } });
  });

  it("par le lien : jeton invalide sans appel, jeton inconnu, jeton valide", async () => {
    expect(await preferencesParJeton("pas-un-jeton")).toBeNull();
    expect(sb.appelsRpc("emails_preferences_par_jeton")).toHaveLength(0);

    const jeton = "4f2c7c1e-0000-4000-8000-000000000001";
    sb.repondreRpc("emails_preferences_par_jeton", ok(null));
    expect(await preferencesParJeton(jeton)).toBeNull();

    sb.repondreRpc("emails_preferences_par_jeton", ok({ email: "l•••@x.fr", choix: { tous: false }, pro: true }));
    expect(await preferencesParJeton(jeton)).toEqual({ email: "l•••@x.fr", choix: { tous: false }, pro: true });

    sb.repondreRpc("emails_regler_par_jeton", echec("jeton_inconnu", "P0001"));
    await expect(reglerParJeton(jeton, {})).rejects.toThrow("Ce lien n'est plus valable");
  });
});
