import type { SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "./outils/fixtures";
import { simulerStripe } from "./outils/stripeSimule";
import type { Donnees } from "./outils/donnees";
import { lienDuMenu } from "./outils/menu";

/** Ces tests changent la formule du pro de test : ils s'enchaînent, sans parallélisme. */
test.describe.configure({ mode: "serial" });

async function remettreAZero(admin: SupabaseClient, donnees: Donnees) {
  await admin.from("demandes_formule").delete().eq("pro_id", donnees.pro.id);
  await admin.from("commandes").delete().eq("pro_id", donnees.pro.id);
  await admin.from("stripe_clients").delete().eq("pro_id", donnees.pro.id);
  await admin.from("abonnements").delete().eq("pro_id", donnees.pro.id);
  await admin.from("offres_abonnement").delete().like("libelle", "E2E %");
}

test.beforeEach(async ({ admin, donnees }) => remettreAZero(admin, donnees));
test.afterAll(async ({ admin, donnees }) => remettreAZero(admin, donnees));

test.describe("Abonnement", () => {
  test("@mobile un pro compare les formules et commande Signature à l'année", async ({ connecter, admin, donnees, baseURL }) => {
    const page = await connecter("pro");
    await simulerStripe(page, baseURL!);
    await page.goto("/espace/agenda");
    const lien = await lienDuMenu(page, "Abonnement");
    await lien.scrollIntoViewIfNeeded();
    await lien.click();
    await expect(page).toHaveURL(/\/espace\/abonnement$/);

    const signature = page.getByRole("article", { name: "Formule Signature" });
    await expect(page.getByRole("article", { name: "Formule Essentiel" }).getByText("Votre formule")).toBeVisible();
    await expect(signature.getByText("29 €")).toBeVisible();

    await page.getByRole("radiogroup", { name: "Facturation" }).getByRole("radio", { name: /Annuel/ }).click();
    await expect(signature.getByText("290 €")).toBeVisible();
    await signature.getByRole("link", { name: "Passer à Signature" }).click();
    await expect(page).toHaveURL(/\/espace\/abonnement\/paiement\?formule=signature&periode=annuel$/);

    const recap = page.getByRole("complementary", { name: "Récapitulatif" });
    await recap.getByRole("checkbox").check();
    await recap.getByRole("button", { name: /Payer 290/ }).click();
    await expect(page.getByText("Page Stripe simulée : /__stripe-paiement")).toBeVisible();

    const { data } = await admin.from("commandes").select("formule, periode, total_centimes, statut").eq("pro_id", donnees.pro.id);
    expect(data).toEqual([{ formule: "signature", periode: "annuel", total_centimes: 29000, statut: "en_attente" }]);

    // La page des formules rappelle la commande en attente, et propose de la reprendre.
    await page.goto("/espace/abonnement");
    await expect(page.getByRole("region", { name: "Votre abonnement" })).toContainText(/Signature, à l'année, 290.€ : en attente de paiement/);
    await expect(page.getByRole("article", { name: "Formule Signature" }).getByRole("link", { name: "Reprendre ma commande" })).toBeVisible();
  });

  test("une fois Signature activée, la page l'indique et mène à l'éditeur", async ({ connecter, admin, donnees }) => {
    await admin.from("abonnements").upsert({ pro_id: donnees.pro.id, formule: "signature", jusqua: "2027-01-31" });
    const page = await connecter("pro");
    await page.goto("/espace/abonnement");
    const etat = page.getByRole("region", { name: "Votre abonnement" });
    await expect(etat.getByText("Jusqu'au 31 janv. 2027")).toBeVisible();
    const signature = page.getByRole("article", { name: "Formule Signature" });
    await expect(signature.getByText("Votre formule")).toBeVisible();
    await expect(signature.getByRole("link", { name: "Prolonger Signature" })).toBeVisible();
    await etat.getByRole("link", { name: "Personnaliser ma page" }).click();
    await expect(page).toHaveURL(/\/espace\/personnaliser$/);
    await expect(page.getByText("Formule Signature")).toBeVisible();
  });

  test("@mobile une offre du moment : prix barré, durée, et prix de l'offre enregistré", async ({ connecter, admin, donnees, baseURL }) => {
    const fin = new Date(Date.now() + 10 * 86_400_000).toISOString();
    const { error } = await admin.from("offres_abonnement").insert({
      formule: "signature", periode: "mensuel", prix_centimes: 1900, libelle: "E2E Offre de lancement", cycles: 3, fin,
    });
    expect(error, "offre de test").toBeNull();

    const page = await connecter("pro");
    await simulerStripe(page, baseURL!);
    await page.goto("/espace/abonnement");
    const offres = page.getByRole("region", { name: "Offres du moment" });
    await expect(offres.getByText("E2E Offre de lancement")).toBeVisible();
    await expect(offres).toContainText(/Signature à 19.€ au lieu de 29.€ par mois, les 3 premiers mois\./);
    await expect(offres).toContainText(/plus que (9|10) jours/);

    const signature = page.getByRole("article", { name: "Formule Signature" });
    await expect(signature.locator("[data-prix-offre] s")).toHaveText(/29.€/);
    await expect(page.getByRole("article", { name: "Formule Essentiel" }).locator("[data-prix-offre]")).toHaveCount(0);

    await offres.getByRole("link", { name: "En profiter" }).click();
    await expect(page).toHaveURL(/\/espace\/abonnement\/paiement\?formule=signature&periode=mensuel$/);
    const recap = page.getByRole("complementary", { name: "Récapitulatif" });
    await expect(recap.locator("s")).toHaveText(/29.€/);
    await expect(recap.getByText(/E2E Offre de lancement · les 3 premiers mois/)).toBeVisible();
    await expect(recap.getByText(/Puis 19.€ par mois pendant 2 mois, et 29.€ ensuite\./)).toBeVisible();

    await recap.getByRole("checkbox").check();
    await recap.getByRole("button", { name: /Payer 19/ }).click();
    await expect(page.getByText("Page Stripe simulée : /__stripe-paiement")).toBeVisible();

    const { data } = await admin.from("commandes").select("prix_base_centimes, prix_centimes, total_centimes, offre_libelle, cycles_offre").eq("pro_id", donnees.pro.id);
    expect(data).toEqual([{ prix_base_centimes: 2900, prix_centimes: 1900, total_centimes: 1900, offre_libelle: "E2E Offre de lancement", cycles_offre: 3 }]);
  });

  test("une offre terminée ne s'affiche plus, le prix habituel revient", async ({ connecter, admin }) => {
    const ilYa = (jours: number) => new Date(Date.now() - jours * 86_400_000).toISOString();
    await admin.from("offres_abonnement").insert({
      formule: "signature", periode: "mensuel", prix_centimes: 1900, libelle: "E2E Offre passée", debut: ilYa(20), fin: ilYa(1),
    });
    const page = await connecter("pro");
    await page.goto("/espace/abonnement");
    await expect(page.getByRole("article", { name: "Formule Signature" }).getByText("29 €")).toBeVisible();
    await expect(page.getByRole("region", { name: "Offres du moment" })).toHaveCount(0);
    await expect(page.getByText("E2E Offre passée")).toHaveCount(0);
  });

  test("depuis l'éditeur en Essentiel, l'essai mène aux prix", async ({ connecter }) => {
    const page = await connecter("pro");
    await page.goto("/espace/personnaliser");
    await page.getByRole("link", { name: "Voir les formules et les prix" }).click();
    await expect(page).toHaveURL(/\/espace\/abonnement$/);
  });

  test("un client n'accède pas à l'abonnement pro", async ({ connecter }) => {
    const page = await connecter("client");
    await page.goto("/espace/abonnement");
    await expect(page).not.toHaveURL(/\/espace\/abonnement$/);
  });
});
