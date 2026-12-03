import { creerRendezVous, expect, test, viderActivite } from "./outils/fixtures";
import { COMPTES } from "./outils/donnees";

test.describe("Programme de fidélité", () => {
  test.beforeEach(async ({ admin, donnees }) => viderActivite(admin, donnees));

  test("le pro active son programme, le client cumule et utilise une récompense", async ({ connecter, admin, donnees }) => {
    test.setTimeout(90_000);

    /* ---------- Le pro active le programme et crée une récompense ---------- */
    const pro = await connecter("pro");
    await pro.goto("/espace/fidelite");
    await pro.getByRole("switch", { name: /Programme en pause/ }).click();
    await pro.getByRole("button", { name: "Enregistrer le programme" }).click();
    await expect(pro.getByText("Programme actif").first()).toBeVisible();

    await pro.getByRole("button", { name: /^Ajouter/ }).click();
    await pro.getByLabel("Montant de la remise").fill("5");
    await pro.getByLabel("Débloquée à partir de").fill("50");
    await pro.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(pro.getByText("5 € de réduction")).toBeVisible();

    // Les rendez-vous comptent à partir d'aujourd'hui : on recule la date de départ pour le rendez-vous d'hier.
    await admin.from("fidelite_programmes").update({ date_depart: "2026-01-01" }).eq("pro_id", donnees.pro.id);
    const hier = new Date(Date.now() - 26 * 3_600_000);
    await creerRendezVous(admin, donnees, { email: COMPTES.client.email, nom: COMPTES.client.nom, debut: hier, enLigne: false });

    /* ---------- Le client voit sa carte créditée ---------- */
    const client = await connecter("client");
    await client.goto("/fidelite");
    await expect(client.getByRole("img", { name: /Atelier Camille.*Léa Martin : 55 pts/ })).toBeVisible();
    const recompenses = client.getByRole("region", { name: "Vos récompenses" });
    await recompenses.getByRole("button", { name: "Utiliser" }).click();
    await client.getByRole("button", { name: "Obtenir mon bon" }).click();
    await expect(client.getByText(/Votre bon est prêt/)).toBeVisible();
    await expect(client.getByRole("img", { name: /: 5 pts/ })).toBeVisible();

    const { data: bon } = await admin.from("fidelite_bons").select("code, statut, titre").single();
    expect(bon).toMatchObject({ statut: "actif", titre: "5 € de réduction" });
    await expect(client.getByText(bon!.code).filter({ visible: true })).toBeVisible();

    /* ---------- Le pro est prévenu ---------- */
    await pro.goto("/espace/agenda");
    await pro.getByRole("button", { name: /^Notifications/ }).filter({ visible: true }).first().click();
    const panneau = pro.getByRole("dialog", { name: "Notifications" });
    await expect(panneau.getByText("Récompense activée")).toBeVisible();
    await expect(panneau.getByText(new RegExp(`code ${bon!.code}`))).toBeVisible();
  });

  test("@mobile un client sans carte voit l'état vide", async ({ connecter }) => {
    const client = await connecter("client2");
    await client.goto("/fidelite");
    await expect(client.getByText("Pas encore de carte")).toBeVisible();
  });

  test("un visiteur est invité à se connecter", async ({ visiteur }) => {
    await visiteur.goto("/fidelite");
    await expect(visiteur.getByText("Connectez-vous pour voir vos cartes")).toBeVisible();
  });
});
