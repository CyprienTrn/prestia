import { act, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Messagerie } from "@/components/messagerie/Messagerie";
import { CONVERSATIONS_ECOUTEES, reinitialiserLive } from "@/hooks/useMessagerie";
import { COMPTES, connecter } from "@/tests/outils/authFactice";
import { ligneConversation, ligneMessage } from "@/tests/outils/fabriques";
import { rendre } from "@/tests/outils/rendu";
import { ok, supabaseFactice as sb, type RequeteTable } from "@/tests/outils/supabaseFactice";

const BASE = "/espace/messages";
const LEA = COMPTES.client.id;
const ZOE = "22222222-2222-4222-8222-222222222222";
const MOI = COMPTES.pro.id;

const ecrit = (conversationId: string, auteur: string, actif = true) =>
  act(() => sb.diffuser(`discussion:${conversationId}`, "saisie", { auteur, actif }));

let lignes: Array<Record<string, unknown>>;

beforeEach(() => {
  reinitialiserLive();
  connecter("pro");
  lignes = [
    ligneConversation({ id: "conv-lea", interlocuteur_id: LEA, interlocuteur_nom: "Léa Martin", apercu: "Bonjour", non_lus: 0 }),
    ligneConversation({ id: "conv-zoe", interlocuteur_id: ZOE, interlocuteur_nom: "Zoé Bernard", apercu: "Merci beaucoup", non_lus: 0 }),
  ];
  sb.repondreRpc("mes_conversations", () => ok(lignes));
  sb.repondreRpc("mes_notifications", ok([]));
  sb.repondreTable("messages", (r: RequeteTable) => (r.action === "select" ? ok([]) : ok(null)));
  sb.repondreTable("signalements", ok([]));
});

function ouvrir(route = BASE) {
  return rendre(<Messagerie role="pro" base={BASE} />, { route, chemin: `${BASE}/:conversationId?` });
}

/** Ligne de la liste pour un interlocuteur. */
async function ligne(nom: string) {
  const liste = screen.getByRole("complementary", { name: "Conversations" });
  return (await within(liste).findByText(nom)).closest("a")!;
}

describe("« écrit… » dans la liste des messages", () => {
  it("remplace l'aperçu de la conversation où l'autre personne écrit, et seulement celle-là", async () => {
    ouvrir();
    const lea = await ligne("Léa Martin");
    const zoe = await ligne("Zoé Bernard");
    await waitFor(() => expect(sb.canauxNommes("discussion:conv-lea")).toHaveLength(1));

    ecrit("conv-lea", LEA);
    expect(within(lea).getByRole("status")).toHaveTextContent("écrit…");
    expect(within(lea).queryByText("Bonjour")).not.toBeInTheDocument();
    expect(within(zoe).getByText("Merci beaucoup")).toBeInTheDocument();
    expect(within(zoe).queryByText("écrit…")).not.toBeInTheDocument();
  });

  it("s'éteint quand la personne s'arrête d'écrire", async () => {
    ouvrir();
    const lea = await ligne("Léa Martin");
    await waitFor(() => expect(sb.canauxNommes("discussion:conv-lea")).toHaveLength(1));
    ecrit("conv-lea", LEA);
    expect(within(lea).getByText("écrit…")).toBeInTheDocument();
    ecrit("conv-lea", LEA, false);
    expect(within(lea).queryByText("écrit…")).not.toBeInTheDocument();
    expect(within(lea).getByText("Bonjour")).toBeInTheDocument();
  });

  it("s'éteint tout seul sans nouveau signal (fenêtre fermée, réseau coupé)", async () => {
    ouvrir();
    const lea = await ligne("Léa Martin");
    await waitFor(() => expect(sb.canauxNommes("discussion:conv-lea")).toHaveLength(1));
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    ecrit("conv-lea", LEA);
    expect(within(lea).getByText("écrit…")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(3_000));
    expect(within(lea).getByText("écrit…")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(2_000));
    expect(within(lea).queryByText("écrit…")).not.toBeInTheDocument();
  });

  it("laisse place au message dès qu'il arrive", async () => {
    ouvrir();
    const lea = await ligne("Léa Martin");
    await waitFor(() => expect(sb.canauxNommes("discussion:conv-lea")).toHaveLength(1));
    ecrit("conv-lea", LEA);

    lignes = [{ ...lignes[0], apercu: "Avez-vous un créneau samedi ?", non_lus: 1 }, lignes[1]];
    act(() => sb.emettre("messages", { eventType: "INSERT", new: ligneMessage({ conversation_id: "conv-lea", auteur_id: LEA, contenu: "Avez-vous un créneau samedi ?" }) }));

    expect(within(lea).queryByText("écrit…")).not.toBeInTheDocument();
    expect(await within(lea).findByText("Avez-vous un créneau samedi ?")).toBeInTheDocument();
  });

  it("ignore ses propres signaux (autre onglet) et ceux d'une personne étrangère à la conversation", async () => {
    ouvrir();
    const lea = await ligne("Léa Martin");
    await waitFor(() => expect(sb.canauxNommes("discussion:conv-lea")).toHaveLength(1));
    ecrit("conv-lea", MOI);
    ecrit("conv-lea", ZOE);
    expect(within(lea).queryByText("écrit…")).not.toBeInTheDocument();
  });

  it("n'écoute pas les conversations bloquées", async () => {
    lignes = [lignes[0], { ...lignes[1], bloquee: true, bloquee_par_moi: true }];
    ouvrir();
    await ligne("Zoé Bernard");
    await waitFor(() => expect(sb.canauxNommes("discussion:conv-lea")).toHaveLength(1));
    expect(sb.canauxNommes("discussion:conv-zoe")).toHaveLength(0);
  });

  it(`n'écoute que les ${CONVERSATIONS_ECOUTEES} conversations les plus récentes`, async () => {
    lignes = Array.from({ length: CONVERSATIONS_ECOUTEES + 10 }, (_, i) =>
      ligneConversation({ id: `conv-${i}`, interlocuteur_nom: `Client ${i}`, non_lus: 0 }),
    );
    ouvrir();
    await ligne("Client 0");
    await waitFor(() => expect(sb.canaux.filter((c) => c.nom.startsWith("discussion:"))).toHaveLength(CONVERSATIONS_ECOUTEES));
    expect(sb.canauxNommes(`discussion:conv-${CONVERSATIONS_ECOUTEES}`)).toHaveLength(0);
  });

  it("la liste seule n'annonce pas « En ligne » à l'autre personne", async () => {
    ouvrir();
    await ligne("Léa Martin");
    await waitFor(() => expect(sb.canauxNommes("discussion:conv-lea")).toHaveLength(1));
    expect(sb.canauxNommes("discussion:conv-lea")[0].suivi).toBe(false);
  });

  it("ferme les canaux en quittant la messagerie", async () => {
    const { unmount } = ouvrir();
    await ligne("Léa Martin");
    await waitFor(() => expect(sb.canauxNommes("discussion:conv-lea")).toHaveLength(1));
    unmount();
    expect(sb.canaux.filter((c) => c.nom.startsWith("discussion:"))).toHaveLength(0);
  });
});

describe("Liste et discussion ouvertes ensemble", () => {
  it("partagent un seul canal : la liste et la discussion affichent la saisie", async () => {
    ouvrir(`${BASE}/conv-lea`);
    await screen.findByRole("log", { name: "Messages avec Léa Martin" });
    await waitFor(() => expect(sb.canauxNommes("discussion:conv-lea")).toHaveLength(1));
    // La discussion ouverte annonce la présence ; la liste ne crée pas de second canal.
    await waitFor(() => expect(sb.canauxNommes("discussion:conv-lea")[0].suivi).toBe(true));

    ecrit("conv-lea", LEA);
    expect(within(await ligne("Léa Martin")).getByText("écrit…")).toBeInTheDocument();
    expect(screen.getByLabelText("Léa Martin est en train d'écrire")).toBeInTheDocument();
  });

  it("la présence de l'autre personne affiche « En ligne » dans la discussion", async () => {
    ouvrir(`${BASE}/conv-lea`);
    await screen.findByRole("log", { name: "Messages avec Léa Martin" });
    await waitFor(() => expect(sb.canauxNommes("discussion:conv-lea")).toHaveLength(1));
    act(() => sb.definirPresents("discussion:conv-lea", [MOI, LEA]));
    expect(screen.getAllByText("En ligne").length).toBeGreaterThan(0);
  });

  it("le signal de saisie part sur le canal de la conversation", async () => {
    const { utilisateur } = ouvrir(`${BASE}/conv-lea`);
    await utilisateur.type(await screen.findByRole("textbox", { name: "Message pour Léa Martin" }), "Oui");
    await waitFor(() =>
      expect(sb.envois).toContainEqual({
        canal: "discussion:conv-lea",
        message: { type: "broadcast", event: "saisie", payload: { auteur: MOI, actif: true } },
      }),
    );
  });

  it("fermer la discussion garde l'écoute de la liste mais retire la présence", async () => {
    const { utilisateur } = ouvrir(`${BASE}/conv-lea`);
    await screen.findByRole("log", { name: "Messages avec Léa Martin" });
    await waitFor(() => expect(sb.canauxNommes("discussion:conv-lea")[0]?.suivi).toBe(true));
    await utilisateur.click(within(screen.getByRole("complementary", { name: "Conversations" })).getByText("Zoé Bernard"));
    await screen.findByRole("log", { name: "Messages avec Zoé Bernard" });
    expect(sb.canauxNommes("discussion:conv-lea")).toHaveLength(1);
    expect(sb.canauxNommes("discussion:conv-lea")[0].suivi).toBe(false);
    ecrit("conv-lea", LEA);
    expect(within(await ligne("Léa Martin")).getByText("écrit…")).toBeInTheDocument();
  });
});
