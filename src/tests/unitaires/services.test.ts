import { describe, expect, it } from "vitest";
import { depuisEnveloppe } from "@/lib/horairesSemaine";
import { enregistrerHorairesSemaine, getHorairesSemaine } from "@/lib/horairesService";
import {
  activerRecompense,
  enregistrerProgramme,
  enregistrerRecompense,
  listerPrestationsFidelite,
  mesCartes,
  programmeParDefaut,
  synchroniser,
  traiterBon,
} from "@/lib/fideliteService";
import {
  ErreurMessagerie,
  envoyerMessage,
  listerConversations,
  listerMessages,
  MESSAGES_PAR_PAGE,
  ouvrirConversation,
  signalerMessage,
} from "@/lib/messagerieService";
import { enregistrerPreferences, getPreferences, marquerLues, mesNotifications } from "@/lib/notificationsService";
import { ErreurProfil, enregistrerProfil, getMonProfil } from "@/lib/profilService";
import { echec, ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

const PRO = { id: "pro-1", joursOuverts: [2, 3, 4, 5, 6], heureOuverture: 9, heureFermeture: 19 };

/* ================================================================== */
/* Horaires                                                            */
/* ================================================================== */

describe("horairesService", () => {
  it("lit les horaires par jour", async () => {
    sb.repondreTable(
      "pros",
      ok({
        horaires_semaine: { "1": { ouvert: true, plages: [{ debut: "10:00", fin: "16:00" }] } },
        jours_ouverts: [1, 2],
        heure_ouverture: 9,
        heure_fermeture: 18,
      }),
    );
    const semaine = await getHorairesSemaine(PRO);
    expect(semaine[1]).toEqual({ ouvert: true, plages: [{ debut: 600, fin: 960 }] });
    expect(semaine[2]).toEqual({ ouvert: true, plages: [{ debut: 540, fin: 1080 }] });
    expect(sb.requetes("pros")[0].filtres).toEqual({ id: "pro-1" });
  });

  it("reprend les anciennes colonnes si la migration n'est pas encore passée", async () => {
    sb.repondreTable("pros", echec('column pros.horaires_semaine does not exist', "42703"));
    expect(await getHorairesSemaine(PRO)).toEqual(depuisEnveloppe(PRO));
  });

  it("enregistre le détail et recalcule les anciennes colonnes", async () => {
    const semaine = depuisEnveloppe(PRO);
    semaine[6] = { ouvert: true, plages: [{ debut: 480, fin: 720 }, { debut: 780, fin: 1230 }] };
    const resume = await enregistrerHorairesSemaine("pro-1", semaine);
    const requete = sb.requetes("pros")[0];
    expect(requete.action).toBe("update");
    expect(requete.filtres).toEqual({ id: "pro-1" });
    expect(requete.valeurs).toMatchObject({
      jours_ouverts: [2, 3, 4, 5, 6],
      heure_ouverture: 8,
      heure_fermeture: 21,
      horaires_semaine: { "6": { ouvert: true, plages: [{ debut: "08:00", fin: "12:00" }, { debut: "13:00", fin: "20:30" }] } },
    });
    expect(resume).toEqual({ joursOuverts: [2, 3, 4, 5, 6], heureOuverture: 8, heureFermeture: 21 });
  });

  it("explique quoi faire si la colonne manque à l'enregistrement", async () => {
    sb.repondreTable("pros", echec("Could not find the 'horaires_semaine' column", "PGRST204"));
    await expect(enregistrerHorairesSemaine("pro-1", depuisEnveloppe(PRO))).rejects.toThrow(/migration des horaires/);
  });
});

/* ================================================================== */
/* Messagerie                                                          */
/* ================================================================== */

describe("messagerieService", () => {
  it("convertit les conversations", async () => {
    sb.repondreRpc(
      "mes_conversations",
      ok([
        {
          id: "c1",
          mon_role: "pro",
          interlocuteur_id: "u1",
          interlocuteur_nom: "Léa Martin",
          interlocuteur_avatar: "avatars/lea.webp",
          pro_slug: "atelier-cyp",
          pro_teinte: "#7A2E4D",
          created_at: "2026-11-20T10:00:00Z",
          dernier_message_at: "2026-11-21T10:00:00Z",
          apercu: null,
          dernier_auteur_est_moi: null,
          non_lus: null,
          bloquee: false,
          bloquee_par_moi: null,
          lu_par_autre_at: null,
        },
      ]),
    );
    const [c] = await listerConversations();
    expect(c).toMatchObject({
      id: "c1",
      monRole: "pro",
      nom: "Léa Martin",
      avatarUrl: expect.stringMatching(/^https:\/\/stockage\.test\/portfolio\/avatars\/lea\.webp(\?.*)?$/),
      apercu: "",
      nonLus: 0,
      dernierAuteurEstMoi: false,
      bloqueeParMoi: false,
    });
  });

  it("ouvre une conversation avec l'identifiant du pro", async () => {
    sb.repondreRpc("ouvrir_conversation", ok("c42"));
    expect(await ouvrirConversation("pro-1")).toBe("c42");
    expect(sb.appelsRpc("ouvrir_conversation")[0].params).toEqual({ p_pro_id: "pro-1" });
  });

  it("traduit les erreurs de la base en messages lisibles", async () => {
    sb.repondreRpc("ouvrir_conversation", echec("conversation_avec_soi_meme"));
    await expect(ouvrirConversation("pro-1")).rejects.toThrow(/votre propre page/);
    sb.repondreRpc("ouvrir_conversation", echec("trop_de_conversations"));
    await expect(ouvrirConversation("pro-1")).rejects.toBeInstanceOf(ErreurMessagerie);
    sb.repondreRpc("ouvrir_conversation", echec("new row violates row-level security policy", "42501"));
    await expect(ouvrirConversation("pro-1")).rejects.toThrow("Vous ne pouvez plus écrire dans cette conversation.");
    sb.repondreRpc("ouvrir_conversation", echec("Failed to fetch"));
    await expect(ouvrirConversation("pro-1")).rejects.toThrow(/connexion a échoué/);
  });

  it("lit le fil du plus ancien au plus récent et sait s'il est complet", async () => {
    sb.repondreTable(
      "messages",
      ok([
        { id: "m2", conversation_id: "c1", auteur_id: "u1", contenu: "Deux", created_at: "2026-11-21T10:01:00Z", supprime_at: null },
        { id: "m1", conversation_id: "c1", auteur_id: "u2", contenu: "", created_at: "2026-11-21T10:00:00Z", supprime_at: "2026-11-21T11:00:00Z" },
      ]),
    );
    const fil = await listerMessages("c1", "2026-11-22T00:00:00Z");
    expect(fil.messages.map((m) => m.id)).toEqual(["m1", "m2"]);
    expect(fil.messages[0].supprime).toBe(true);
    expect(fil.complet).toBe(true);
    const operations = sb.requetes("messages")[0].operations.map((o) => o.methode);
    expect(operations).toEqual(expect.arrayContaining(["eq", "order", "limit", "lt"]));
    expect(sb.requetes("messages")[0].operations.find((o) => o.methode === "limit")?.args[0]).toBe(MESSAGES_PAR_PAGE);
  });

  it("envoie un message avec un identifiant choisi par le navigateur", async () => {
    sb.repondreTable("messages", (r) =>
      ok({ ...(r.valeurs as object), auteur_id: "u1", created_at: "2026-11-22T10:00:00Z", supprime_at: null }),
    );
    const message = await envoyerMessage("c1", "id-local", "Bonjour");
    expect(sb.requetes("messages")[0].valeurs).toEqual({ id: "id-local", conversation_id: "c1", contenu: "Bonjour" });
    expect(message).toMatchObject({ id: "id-local", contenu: "Bonjour", supprime: false });
  });

  it("un renvoi déjà arrivé récupère la version enregistrée sans doublon", async () => {
    let appel = 0;
    sb.repondreTable("messages", () => {
      appel++;
      if (appel === 1) return echec("duplicate key value violates unique constraint", "23505");
      return ok({ id: "id-local", conversation_id: "c1", auteur_id: "u1", contenu: "Bonjour", created_at: "2026-11-22T10:00:00Z", supprime_at: null });
    });
    const message = await envoyerMessage("c1", "id-local", "Bonjour");
    expect(message.id).toBe("id-local");
    expect(sb.requetes("messages")[1].filtres).toEqual({ id: "id-local" });
  });

  it("transmet le motif et le blocage d'un signalement", async () => {
    await signalerMessage("m1", "spam", "Publicité", true);
    expect(sb.appelsRpc("signaler_message")[0].params).toEqual({ p_message_id: "m1", p_motif: "spam", p_details: "Publicité", p_bloquer: true });
  });
});

/* ================================================================== */
/* Fidélité                                                            */
/* ================================================================== */

describe("fideliteService", () => {
  it("enregistre le programme avec des valeurs propres", async () => {
    sb.repondreTable("fidelite_programmes", (r) => ok({ ...(r.valeurs as object) }));
    const programme = {
      ...programmeParDefaut("pro-1"),
      nom: "   ",
      message: "  Merci  ",
      paliers: [
        { nom: "Prune", seuil: 800, avantage: "" },
        { nom: "Nude", seuil: 0, avantage: "" },
      ],
    };
    const enregistre = await enregistrerProgramme(programme);
    const valeurs = sb.requetes("fidelite_programmes")[0].valeurs as Record<string, unknown>;
    expect(sb.requetes("fidelite_programmes")[0].action).toBe("upsert");
    expect(valeurs).toMatchObject({ pro_id: "pro-1", nom: "Carte fidélité", message: "Merci" });
    expect((valeurs.paliers as Array<{ seuil: number }>).map((p) => p.seuil)).toEqual([0, 800]);
    expect(enregistre.existe).toBe(true);
  });

  it("n'associe une prestation qu'aux récompenses « prestation offerte »", async () => {
    await enregistrerRecompense("pro-1", {
      type: "remise_euros",
      seuil: 100,
      valeur: 500,
      prestationId: "presta-1",
      libelle: " ",
      actif: true,
      ordre: 0,
    });
    expect(sb.requetes("fidelite_recompenses")[0].valeurs).toMatchObject({ prestation_id: null, libelle: "", pro_id: "pro-1" });
  });

  it("calcule le prix des prestations, ignore les archivées et trie par nom", async () => {
    sb.repondreTable(
      "prestations",
      ok([
        { id: "b", nom: "Remplissage", prix_centimes: 4200, points_fidelite: null },
        { id: "a", nom: "Ancienne", prix: 30, archivee: true },
        { id: "c", nom: "Beauté des mains", prix: 25.5, points_fidelite: 30 },
      ]),
    );
    expect(await listerPrestationsFidelite("pro-1")).toEqual([
      { id: "c", nom: "Beauté des mains", prixCentimes: 2550, points: 30 },
      { id: "b", nom: "Remplissage", prixCentimes: 4200, points: null },
    ]);
  });

  it("lit les cartes du client connecté", async () => {
    sb.repondreRpc(
      "mes_cartes_fidelite",
      ok([
        {
          id: "k1",
          numero: "AB12 CD34",
          solde: 120,
          total_cumule: 340,
          created_at: "2026-01-01T00:00:00Z",
          titulaire: "Léa Martin",
          pro: { id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp" },
          programme: { actif: true, mode: "points", nom: "Club" },
          recompenses: [{ id: "r1", type: "remise_euros", seuil: 100, valeur: 500, libelle: "", titre: "5 € de réduction" }],
          bons: [{ id: "b1", titre: "5 € de réduction", points: 100, code: "X7K2P9", statut: "actif", created_at: "2026-11-01T00:00:00Z" }],
          mouvements: [{ type: "visite", points: 55, libelle: "Pose gel", created_at: "2026-10-01T00:00:00Z" }],
        },
      ]),
    );
    const [carte] = await mesCartes();
    expect(carte).toMatchObject({
      numero: "AB12 CD34",
      solde: 120,
      totalCumule: 340,
      pro: { nom: "Atelier Cyp", slug: "atelier-cyp" },
      programme: { actif: true, nom: "Club", proId: "pro-1" },
    });
    expect(carte.recompenses[0]).toMatchObject({ titre: "5 € de réduction", seuil: 100 });
    expect(carte.bons[0]).toMatchObject({ code: "X7K2P9", statut: "actif", utiliseAt: null });
  });

  it("traduit les erreurs métier", async () => {
    sb.repondreRpc("fidelite_activer_recompense", echec("points_insuffisants"));
    await expect(activerRecompense("k1", "r1")).rejects.toThrow("Le solde de la carte ne suffit pas pour cette récompense.");
    sb.repondreRpc("fidelite_traiter_bon", echec("bon_deja_traite"));
    await expect(traiterBon("b1", "utiliser")).rejects.toThrow(/déjà été utilisé/);
    sb.repondreRpc("fidelite_synchroniser", echec('relation "public.fidelite_programmes" does not exist', "42P01"));
    await expect(synchroniser()).rejects.toThrow(/migration de la fidélité/);
  });

  it("renvoie le nombre de rendez-vous crédités", async () => {
    sb.repondreRpc("fidelite_synchroniser", ok(3));
    expect(await synchroniser()).toBe(3);
  });
});

/* ================================================================== */
/* Notifications                                                       */
/* ================================================================== */

describe("notificationsService", () => {
  it("convertit les notifications", async () => {
    sb.repondreRpc(
      "mes_notifications",
      ok([
        { id: "n1", type: "pro_reservation", niveau: "important", titre: "Nouvelle réservation", corps: "Léa", lien: "/espace/agenda", nombre: 2, lu_at: null, created_at: "2026-11-22T09:00:00Z", maj_at: "2026-11-22T10:00:00Z" },
        { id: "n2", type: "pro_message", niveau: "discret", titre: "Message", lu_at: "2026-11-22T11:00:00Z", created_at: "2026-11-22T09:00:00Z" },
      ]),
    );
    const [n1, n2] = await mesNotifications();
    expect(n1).toMatchObject({ id: "n1", niveau: "important", nombre: 2, lu: false, majAt: "2026-11-22T10:00:00Z" });
    expect(n2).toMatchObject({ niveau: "discret", lu: true, corps: "", lien: null, nombre: 1, majAt: "2026-11-22T09:00:00Z" });
  });

  it("marque tout comme lu sans identifiant, ou une sélection", async () => {
    await marquerLues();
    await marquerLues(["n1"]);
    expect(sb.appelsRpc("notifications_marquer_lues").map((a) => a.params)).toEqual([{ p_ids: null }, { p_ids: ["n1"] }]);
  });

  it("lit et enregistre les préférences de l'utilisateur", async () => {
    sb.repondreTable("notification_preferences", (r) => (r.action === "select" ? ok({ reglages: { pro_message: "off" } }) : ok(null)));
    expect(await getPreferences("u1")).toEqual({ pro_message: "off" });
    await enregistrerPreferences("u1", { pro_resume: "important" });
    const ecriture = sb.requetes("notification_preferences")[1];
    expect(ecriture.action).toBe("upsert");
    expect(ecriture.valeurs).toMatchObject({ user_id: "u1", reglages: { pro_resume: "important" } });
  });

  it("sans préférences enregistrées, renvoie un objet vide", async () => {
    sb.repondreTable("notification_preferences", ok(null));
    expect(await getPreferences("u1")).toEqual({});
  });

  it("signale une base pas encore migrée", async () => {
    sb.repondreRpc("mes_notifications", echec("function public.mes_notifications() does not exist", "42883"));
    await expect(mesNotifications()).rejects.toThrow(/migration des notifications/);
  });
});

/* ================================================================== */
/* Profil                                                              */
/* ================================================================== */

describe("profilService", () => {
  it("lit le profil de la personne connectée", async () => {
    sb.repondreTable("profiles", ok({ id: "u1", full_name: "Léa", avatar_path: null, role: "client", landing_page: null }));
    expect(await getMonProfil("u1")).toMatchObject({ full_name: "Léa" });
    expect(sb.requetes("profiles")[0].filtres).toEqual({ id: "u1" });
  });

  it("enregistre et renvoie la ligne modifiée", async () => {
    sb.repondreTable("profiles", (r) => ok([{ id: "u1", ...(r.valeurs as object) }]));
    const profil = await enregistrerProfil("u1", { avatar_path: "comptes/u1/a.jpg" });
    expect(profil.avatar_path).toBe("comptes/u1/a.jpg");
    expect(sb.requetes("profiles").map((r) => r.action)).toEqual(["update"]);
  });

  it("crée le profil quand aucune ligne n'a été modifiée", async () => {
    sb.repondreTable("profiles", (r) => (r.action === "update" ? ok([]) : ok({ id: "u1", ...(r.valeurs as object) })));
    const profil = await enregistrerProfil("u1", { full_name: "Léa" });
    expect(profil).toMatchObject({ id: "u1", full_name: "Léa" });
    expect(sb.requetes("profiles")[1]).toMatchObject({ action: "insert", valeurs: { id: "u1", full_name: "Léa" } });
  });

  it("explique un enregistrement refusé par la base", async () => {
    sb.repondreTable("profiles", (r) => (r.action === "update" ? ok([]) : echec("new row violates row-level security policy", "42501")));
    await expect(enregistrerProfil("u1", { avatar_path: "x.jpg" })).rejects.toBeInstanceOf(ErreurProfil);
    await expect(enregistrerProfil("u1", { avatar_path: "x.jpg" })).rejects.toThrow(/migration des profils/);
  });
});
