import { expect, test, viderActivite } from "./outils/fixtures";

test.describe("Messagerie en temps réel entre un client et un pro", () => {
  test.beforeEach(async ({ admin, donnees }) => viderActivite(admin, donnees));

  test("@mobile le client écrit depuis la page publique, le pro répond, chacun voit l'autre en direct", async ({ connecter, donnees }) => {
    const client = await connecter("client");
    const pro = await connecter("pro");
    await pro.goto("/espace/messages");
    await expect(pro.getByText("Aucune conversation")).toBeVisible();

    // Le client ouvre la conversation depuis la page publique.
    await client.goto(`/pros/${donnees.pro.slug}`);
    await client.getByRole("button", { name: /Écrire/ }).filter({ visible: true }).first().click();
    await expect(client).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
    const champClient = client.getByRole("textbox", { name: /Message pour/ });
    await champClient.fill("Bonjour, avez-vous un créneau samedi ?");
    await client.getByRole("button", { name: "Envoyer" }).click();
    await expect(client.getByRole("log").getByText("Bonjour, avez-vous un créneau samedi ?")).toBeVisible();

    // Le pro la voit arriver sans recharger, avec le compteur de non-lus.
    const liste = pro.getByRole("complementary", { name: "Conversations" });
    await expect(liste.getByText("Léa Martin")).toBeVisible();
    await expect(pro.getByRole("navigation", { name: "Espace professionnel" }).getByRole("link", { name: /Messages/ })).toContainText("1");
    await liste.getByText("Léa Martin").click();
    await expect(pro.getByRole("log").getByText("Bonjour, avez-vous un créneau samedi ?")).toBeVisible();

    await pro.getByRole("textbox", { name: /Message pour/ }).fill("Oui, samedi à 10 h.");
    await pro.getByRole("button", { name: "Envoyer" }).click();

    // Le client reçoit la réponse en direct.
    await expect(client.getByRole("log").getByText("Oui, samedi à 10 h.")).toBeVisible();
  });

  test("le client bloque la conversation : plus personne ne peut écrire", async ({ connecter, admin, donnees }) => {
    const client = await connecter("client");
    await client.goto(`/pros/${donnees.pro.slug}`);
    await client.getByRole("button", { name: /Écrire/ }).filter({ visible: true }).first().click();
    await client.getByRole("textbox", { name: /Message pour/ }).fill("Bonjour");
    await client.getByRole("button", { name: "Envoyer" }).click();
    await expect(client.getByRole("log").getByText("Bonjour")).toBeVisible();

    await client.getByRole("button", { name: "Plus d'actions" }).click();
    await client.getByRole("menuitem", { name: /Bloquer la conversation/ }).click();
    await client.getByRole("button", { name: "Bloquer", exact: true }).click();
    await expect(client.getByText(/Vous avez bloqué cette conversation/)).toBeVisible();
    await expect(client.getByRole("textbox", { name: /Message pour/ })).toHaveCount(0);

    const pro = await connecter("pro");
    await pro.goto("/espace/messages");
    await pro.getByRole("complementary", { name: "Conversations" }).getByText("Léa Martin").click();
    await expect(pro.getByText(/Cette conversation est fermée/)).toBeVisible();
    await expect(pro.getByRole("textbox", { name: /Message pour/ })).toHaveCount(0);

    const { data } = await admin.from("conversations").select("bloquee_par").eq("pro_id", donnees.pro.id).single();
    expect(data!.bloquee_par).toBe(donnees.utilisateurs.client);

    // Débloquer rétablit l'écriture.
    await client.getByRole("button", { name: "Débloquer" }).click();
    await expect(client.getByRole("textbox", { name: /Message pour/ })).toBeVisible();
  });

  test("le pro signale un message déplacé", async ({ connecter, admin, donnees }) => {
    const client = await connecter("client");
    await client.goto(`/pros/${donnees.pro.slug}`);
    await client.getByRole("button", { name: /Écrire/ }).filter({ visible: true }).first().click();
    await client.getByRole("textbox", { name: /Message pour/ }).fill("Gagnez 1000 € en cliquant ici");
    await client.getByRole("button", { name: "Envoyer" }).click();
    await expect(client.getByRole("log").getByText("Gagnez 1000 € en cliquant ici")).toBeVisible();

    const pro = await connecter("pro");
    await pro.goto("/espace/messages");
    await pro.getByRole("complementary", { name: "Conversations" }).getByText("Léa Martin").click();
    await pro.getByRole("log").getByText("Gagnez 1000 € en cliquant ici").click();
    await pro.getByRole("group", { name: "Actions sur ce message" }).getByRole("button", { name: /Signaler/ }).click();
    await pro.getByLabel("Tentative d'arnaque").check();
    await pro.getByRole("button", { name: "Envoyer le signalement" }).click();
    await expect(pro.getByText("Signaler ce message")).toHaveCount(0);

    const { data } = await admin.from("signalements").select("motif, contenu_signale, signaleur_id");
    expect(data).toEqual([{ motif: "arnaque", contenu_signale: "Gagnez 1000 € en cliquant ici", signaleur_id: donnees.utilisateurs.pro }]);
  });

  test("une autre personne ne voit pas la conversation", async ({ connecter, donnees }) => {
    const client = await connecter("client");
    await client.goto(`/pros/${donnees.pro.slug}`);
    await client.getByRole("button", { name: /Écrire/ }).filter({ visible: true }).first().click();
    await client.getByRole("textbox", { name: /Message pour/ }).fill("Message privé");
    await client.getByRole("button", { name: "Envoyer" }).click();
    await expect(client.getByRole("log").getByText("Message privé")).toBeVisible();
    const adresse = client.url();

    const autre = await connecter("client2");
    await autre.goto(new URL(adresse).pathname);
    await expect(autre.getByText("Conversation introuvable")).toBeVisible();
    await expect(autre.getByText("Message privé")).toHaveCount(0);
  });

  test("@mobile le pro voit « écrit… » dans sa liste quand le client écrit, puis le message", async ({ connecter, donnees }) => {
    const client = await connecter("client");
    await client.goto(`/pros/${donnees.pro.slug}`);
    await client.getByRole("button", { name: /Écrire/ }).filter({ visible: true }).first().click();
    const champ = client.getByRole("textbox", { name: /Message pour/ });
    await champ.fill("Bonjour");
    await client.getByRole("button", { name: "Envoyer" }).click();
    await expect(client.getByRole("log").getByText("Bonjour")).toBeVisible();

    // Le pro reste sur la liste, sans ouvrir la conversation.
    const pro = await connecter("pro");
    await pro.goto("/espace/messages");
    const ligne = pro.getByRole("complementary", { name: "Conversations" }).getByRole("link", { name: /Léa Martin/ });
    await expect(ligne).toContainText("Bonjour");

    await champ.pressSequentially("Avez-vous un créneau", { delay: 40 });
    await expect(ligne.getByRole("status")).toHaveText("écrit…");

    await client.getByRole("button", { name: "Envoyer" }).click();
    await expect(ligne.getByText("écrit…")).toHaveCount(0);
    await expect(ligne).toContainText("Avez-vous un créneau");
  });

  test("« écrit… » disparaît de la liste quand le client efface son texte", async ({ connecter, donnees }) => {
    const client = await connecter("client");
    await client.goto(`/pros/${donnees.pro.slug}`);
    await client.getByRole("button", { name: /Écrire/ }).filter({ visible: true }).first().click();
    const champ = client.getByRole("textbox", { name: /Message pour/ });
    await champ.fill("Bonjour");
    await client.getByRole("button", { name: "Envoyer" }).click();

    const pro = await connecter("pro");
    await pro.goto("/espace/messages");
    const ligne = pro.getByRole("complementary", { name: "Conversations" }).getByRole("link", { name: /Léa Martin/ });
    await expect(ligne).toContainText("Bonjour");

    await champ.pressSequentially("Finalement", { delay: 40 });
    await expect(ligne.getByText("écrit…")).toBeVisible();
    await champ.fill("");
    await expect(ligne.getByText("écrit…")).toHaveCount(0);
  });
});
