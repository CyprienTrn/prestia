import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { BoutonEcrire } from "@/components/messagerie/BoutonEcrire";
import { Messagerie } from "@/components/messagerie/Messagerie";
import { COMPTES, connecter, deconnecter } from "@/tests/outils/authFactice";
import { ligneConversation, ligneMessage } from "@/tests/outils/fabriques";
import { rendre } from "@/tests/outils/rendu";
import { echec, ok, supabaseFactice as sb, type RequeteTable } from "@/tests/outils/supabaseFactice";

const LEA = COMPTES.client;
const BASE = "/espace/messages";

/** Fil de la conversation conv-1, et écho de chaque message envoyé. */
function filDeLea(messages = [ligneMessage({ id: "m1", conversation_id: "conv-1", contenu: "Bonjour, avez-vous un créneau samedi ?" })]) {
  sb.repondreTable("messages", (r: RequeteTable) => {
    if (r.action === "insert") {
      return ok({ ...(r.valeurs as object), auteur_id: COMPTES.pro.id, created_at: new Date().toISOString(), supprime_at: null });
    }
    return ok([...messages].reverse());
  });
  sb.repondreTable("signalements", ok([]));
}

function conversations(...lignes: Array<Record<string, unknown>>) {
  sb.repondreRpc("mes_conversations", ok(lignes));
}

function rendreMessagerie(route = BASE) {
  return rendre(<Messagerie role="pro" base={BASE} />, { route, chemin: `${BASE}/:conversationId?` });
}

beforeEach(() => {
  connecter("pro");
  sb.repondreRpc("mes_notifications", ok([]));
});

describe("Liste des conversations", () => {
  it("affiche les conversations avec aperçu et non-lus", async () => {
    conversations(
      ligneConversation({ id: "conv-1", interlocuteur_nom: "Léa Martin", non_lus: 2 }),
      ligneConversation({ id: "conv-2", interlocuteur_nom: "Zoé Bernard", non_lus: 0, apercu: "Merci beaucoup", dernier_auteur_est_moi: true }),
    );
    rendreMessagerie();
    const liste = screen.getByRole("complementary", { name: "Conversations" });
    expect(await within(liste).findByText("Léa Martin")).toBeInTheDocument();
    expect(within(liste).getByText("Zoé Bernard")).toBeInTheDocument();
    expect(within(liste).getByText("Vous :", { exact: false })).toBeInTheDocument();
    expect(within(liste).getByRole("button", { name: "Non lues · 1" })).toBeInTheDocument();
  });

  it("filtre les non lues et cherche par nom, sans tenir compte des accents", async () => {
    conversations(
      ligneConversation({ id: "conv-1", interlocuteur_nom: "Léa Martin", non_lus: 2 }),
      ligneConversation({ id: "conv-2", interlocuteur_nom: "Zoé Bernard", non_lus: 0 }),
    );
    const { utilisateur } = rendreMessagerie();
    const liste = screen.getByRole("complementary", { name: "Conversations" });
    await within(liste).findByText("Léa Martin");

    await utilisateur.click(within(liste).getByRole("button", { name: /^Non lues/ }));
    expect(within(liste).queryByText("Zoé Bernard")).not.toBeInTheDocument();
    await utilisateur.click(within(liste).getByRole("button", { name: "Toutes" }));

    await utilisateur.type(within(liste).getByRole("searchbox"), "zoe");
    expect(within(liste).queryByText("Léa Martin")).not.toBeInTheDocument();
    expect(within(liste).getByText("Zoé Bernard")).toBeInTheDocument();
  });

  it("annonce une liste vide", async () => {
    conversations();
    rendreMessagerie();
    expect(await screen.findByText("Aucune conversation")).toBeInTheDocument();
  });

  it("propose de réessayer quand le chargement échoue", async () => {
    let essais = 0;
    sb.repondreRpc("mes_conversations", () => (++essais === 1 ? echec("Failed to fetch") : ok([ligneConversation({ interlocuteur_nom: "Léa Martin" })])));
    const { utilisateur } = rendreMessagerie();
    await screen.findByText("Vos messages n'ont pas pu être chargés.");
    await utilisateur.click(screen.getByRole("button", { name: /Réessayer/ }));
    expect(await screen.findByText("Léa Martin")).toBeInTheDocument();
  });
});

describe("Discussion", () => {
  it("affiche le fil et marque la conversation comme lue", async () => {
    conversations(ligneConversation({ id: "conv-1", non_lus: 1 }));
    filDeLea();
    rendreMessagerie(`${BASE}/conv-1`);
    const fil = await screen.findByRole("log", { name: "Messages avec Léa Martin" });
    expect(await within(fil).findByText("Bonjour, avez-vous un créneau samedi ?")).toBeInTheDocument();
    await waitFor(() => expect(sb.appelsRpc("marquer_conversation_lue")[0]?.params).toEqual({ p_conversation_id: "conv-1" }));
  });

  it("envoie un message : affiché tout de suite, puis confirmé", async () => {
    conversations(ligneConversation({ id: "conv-1" }));
    filDeLea();
    const { utilisateur } = rendreMessagerie(`${BASE}/conv-1`);
    const champ = await screen.findByRole("textbox", { name: "Message pour Léa Martin" });
    expect(screen.getByRole("button", { name: "Envoyer" })).toBeDisabled();

    await utilisateur.type(champ, "Oui, samedi à 10 h");
    await utilisateur.click(screen.getByRole("button", { name: "Envoyer" }));

    const fil = screen.getByRole("log", { name: "Messages avec Léa Martin" });
    expect(await within(fil).findByText("Oui, samedi à 10 h")).toBeInTheDocument();
    expect(champ).toHaveValue("");
    const insertion = sb.requetes("messages").find((r) => r.action === "insert");
    expect(insertion?.valeurs).toMatchObject({ conversation_id: "conv-1", contenu: "Oui, samedi à 10 h" });
    expect((insertion?.valeurs as { id: string }).id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("un échec d'envoi propose de réessayer avec le même identifiant", async () => {
    conversations(ligneConversation({ id: "conv-1" }));
    filDeLea();
    let tentatives = 0;
    const ids: string[] = [];
    sb.repondreTable("messages", (r) => {
      if (r.action !== "insert") return ok([]);
      ids.push((r.valeurs as { id: string }).id);
      if (++tentatives === 1) return echec("Failed to fetch");
      return ok({ ...(r.valeurs as object), auteur_id: COMPTES.pro.id, created_at: new Date().toISOString(), supprime_at: null });
    });
    const { utilisateur } = rendreMessagerie(`${BASE}/conv-1`);
    await utilisateur.type(await screen.findByRole("textbox", { name: /Message pour/ }), "Bonjour");
    await utilisateur.click(screen.getByRole("button", { name: "Envoyer" }));

    expect(await screen.findByText(/Non envoyé/)).toBeInTheDocument();
    expect(screen.getAllByRole("alert").some((a) => /connexion a échoué/.test(a.textContent ?? ""))).toBe(true);
    await utilisateur.click(screen.getByRole("button", { name: "Réessayer" }));
    await waitFor(() => expect(screen.queryByText(/Non envoyé/)).not.toBeInTheDocument());
    expect(ids).toHaveLength(2);
    expect(ids[1]).toBe(ids[0]);
  });

  it("bloquer remplace la zone de saisie par un bandeau, et débloquer la rétablit", async () => {
    let bloquee = false;
    sb.repondreRpc("mes_conversations", () => ok([ligneConversation({ id: "conv-1", bloquee, bloquee_par_moi: bloquee })]));
    sb.repondreRpc("bloquer_conversation", (p) => {
      bloquee = p?.p_bloquer === true;
      return ok(null);
    });
    filDeLea();
    const { utilisateur } = rendreMessagerie(`${BASE}/conv-1`);
    await screen.findByRole("textbox", { name: /Message pour/ });

    await utilisateur.click(screen.getByRole("button", { name: "Plus d'actions" }));
    await utilisateur.click(screen.getByRole("menuitem", { name: /Bloquer la conversation/ }));
    expect(screen.getByText("Bloquer Léa Martin ?")).toBeInTheDocument();
    await utilisateur.click(screen.getByRole("button", { name: "Bloquer" }));

    expect(await screen.findByText(/Vous avez bloqué cette conversation\. Léa Martin ne peut plus vous écrire/)).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /Message pour/ })).not.toBeInTheDocument();
    expect(sb.appelsRpc("bloquer_conversation")[0].params).toEqual({ p_conversation_id: "conv-1", p_bloquer: true });

    await utilisateur.click(screen.getByRole("button", { name: "Débloquer" }));
    expect(await screen.findByRole("textbox", { name: /Message pour/ })).toBeInTheDocument();
  });

  it("une conversation bloquée par l'autre personne apparaît simplement fermée", async () => {
    conversations(ligneConversation({ id: "conv-1", bloquee: true, bloquee_par_moi: false }));
    filDeLea();
    rendreMessagerie(`${BASE}/conv-1`);
    expect(await screen.findByText(/Cette conversation est fermée/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Débloquer" })).not.toBeInTheDocument();
  });

  it("signaler un message reçu : motif obligatoire, blocage possible", async () => {
    conversations(ligneConversation({ id: "conv-1" }));
    filDeLea([ligneMessage({ id: "m-spam", conversation_id: "conv-1", contenu: "Gagnez 1000 € ici" })]);
    const { utilisateur } = rendreMessagerie(`${BASE}/conv-1`);
    await utilisateur.click(await screen.findByText("Gagnez 1000 € ici"));
    const actions = screen.getByRole("group", { name: "Actions sur ce message" });
    // Un message reçu ne se supprime pas, il se signale.
    expect(within(actions).queryByRole("button", { name: /Supprimer/ })).not.toBeInTheDocument();
    await utilisateur.click(within(actions).getByRole("button", { name: /Signaler/ }));

    expect(screen.getByText("Signaler ce message")).toBeInTheDocument();
    const envoyer = screen.getByRole("button", { name: "Envoyer le signalement" });
    expect(envoyer).toBeDisabled();
    await utilisateur.click(screen.getByLabelText("Publicité ou messages répétés"));
    await utilisateur.click(screen.getByRole("switch", { name: /Bloquer aussi la conversation/ }));
    await utilisateur.click(envoyer);

    await waitFor(() =>
      expect(sb.appelsRpc("signaler_message")[0]?.params).toEqual({ p_message_id: "m-spam", p_motif: "spam", p_details: "", p_bloquer: true }),
    );
  });

  it("supprimer son propre message demande confirmation", async () => {
    conversations(ligneConversation({ id: "conv-1" }));
    filDeLea([ligneMessage({ id: "m-moi", conversation_id: "conv-1", auteur_id: COMPTES.pro.id, contenu: "Message à retirer" })]);
    const { utilisateur } = rendreMessagerie(`${BASE}/conv-1`);
    await utilisateur.click(await screen.findByText("Message à retirer"));
    await utilisateur.click(within(screen.getByRole("group", { name: "Actions sur ce message" })).getByRole("button", { name: /Supprimer/ }));
    expect(screen.getByText("Supprimer pour vous deux ?")).toBeInTheDocument();
    await utilisateur.click(within(screen.getByRole("group", { name: "Actions sur ce message" })).getByRole("button", { name: /Supprimer/ }));
    await waitFor(() => expect(sb.appelsRpc("supprimer_message")[0]?.params).toEqual({ p_message_id: "m-moi" }));
    expect(await screen.findByText("Message supprimé")).toBeInTheDocument();
  });

  it("un message arrivé en temps réel s'ajoute au fil", async () => {
    conversations(ligneConversation({ id: "conv-1" }));
    filDeLea();
    rendreMessagerie(`${BASE}/conv-1`);
    const fil = await screen.findByRole("log", { name: "Messages avec Léa Martin" });
    await within(fil).findByText(/créneau samedi/);
    sb.emettre("messages", {
      eventType: "INSERT",
      new: ligneMessage({ id: "m-direct", conversation_id: "conv-1", auteur_id: LEA.id, contenu: "Parfait, à samedi" }),
    });
    expect(await within(fil).findByText("Parfait, à samedi")).toBeInTheDocument();
  });

  it("une conversation inconnue est annoncée comme introuvable", async () => {
    conversations(ligneConversation({ id: "conv-1" }));
    rendreMessagerie(`${BASE}/conv-inconnue`);
    expect(await screen.findByText("Conversation introuvable")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Retour aux messages" })).toHaveAttribute("href", BASE);
  });
});

describe("Bouton « Écrire » de la page publique", () => {
  it("sans session, envoie vers la connexion", async () => {
    deconnecter();
    const { utilisateur, adresse } = rendre(<BoutonEcrire proId="pro-1" nom="Atelier Cyp" variante="rond" />, { route: "/pros/atelier-cyp" });
    await utilisateur.click(screen.getByRole("button", { name: "Écrire à Atelier Cyp" }));
    expect(adresse()).toBe("/login");
    expect(sb.appelsRpc("ouvrir_conversation")).toHaveLength(0);
  });

  it("connecté, ouvre la conversation puis la messagerie", async () => {
    connecter("client");
    sb.repondreRpc("ouvrir_conversation", ok("conv-9"));
    const { utilisateur, adresse } = rendre(<BoutonEcrire proId="pro-1" nom="Atelier Cyp" variante="barre" />, { route: "/pros/atelier-cyp" });
    await utilisateur.click(screen.getByRole("button", { name: /Écrire/ }));
    await waitFor(() => expect(adresse()).toBe("/messages/conv-9"));
    expect(sb.appelsRpc("ouvrir_conversation")[0].params).toEqual({ p_pro_id: "pro-1" });
  });

  it("affiche la raison quand la conversation ne peut pas s'ouvrir", async () => {
    connecter("client");
    sb.repondreRpc("ouvrir_conversation", echec("trop_de_conversations"));
    const { utilisateur, adresse } = rendre(<BoutonEcrire proId="pro-1" nom="Atelier Cyp" variante="lien" />, { route: "/pros/atelier-cyp" });
    await utilisateur.click(screen.getByRole("button", { name: /Écrire avant de réserver/ }));
    expect(await screen.findByRole("status")).toHaveTextContent(/beaucoup de conversations/);
    expect(adresse()).toBe("/pros/atelier-cyp");
  });
});
