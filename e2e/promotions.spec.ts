import type { Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "./outils/fixtures";
import { SCHEMA, type Donnees } from "./outils/donnees";

/** Ces tests partagent les promotions du pro de test : ils s'enchaînent, sans parallélisme. */
test.describe.configure({ mode: "serial" });

const EMAIL_CLIENT = "promo.e2e@prestia.test";

async function remettreAZero(admin: SupabaseClient, donnees: Donnees) {
  await admin.from("promotions").delete().eq("pro_id", donnees.pro.id);
  await admin.from(SCHEMA.rendezVous).delete().eq(SCHEMA.colonnesRdv.email, EMAIL_CLIENT);
}

test.beforeEach(async ({ admin, donnees }) => remettreAZero(admin, donnees));
test.afterAll(async ({ admin, donnees }) => remettreAZero(admin, donnees));

async function creerPromotion(page: Page, options: { motif: string; pourcentage: string }) {
  await page.goto("/espace/prestations");
  await page.getByRole("tab", { name: /Promotions/ }).click();
  await page.getByRole("button", { name: "Créer une promotion" }).first().click();
  const panneau = page.getByRole("dialog");
  await panneau.getByLabel("Motif", { exact: true }).fill(options.motif);
  await panneau.getByLabel("Pourcentage de réduction").fill(options.pourcentage);
  await panneau.getByRole("button", { name: "Créer la promotion" }).click();
  await expect(panneau).toHaveCount(0);
}

/** Réserve le premier créneau libre de la semaine prochaine. */
async function reserver(page: Page, slug: string, prestationId: string) {
  await page.goto(`/pros/${slug}/reserver?prestation=${prestationId}`);
  await page.getByRole("button", { name: "→" }).click();
  const creneau = page.getByRole("group", { name: /Créneaux du/ }).locator("button:not([disabled])").first();
  await creneau.click();
  await page.getByRole("button", { name: "Continuer" }).click();
}

test.describe("Promotions", () => {
  test("le pro crée une promotion, le client la voit et la paie, la base garde le prix réduit", async ({ connecter, admin, donnees, visiteur }) => {
    const pro = await connecter("pro");
    await creerPromotion(pro, { motif: "Noël", pourcentage: "20" });
    await expect(pro.getByRole("listitem", { name: "Promotion Noël" }).getByText("En cours", { exact: true })).toBeVisible();

    // Page publique : prix barré, prix réduit, motif.
    await visiteur.goto(`/pros/${donnees.pro.slug}`);
    const pose = visiteur.getByText("Pose complète gel").first();
    await expect(pose).toBeVisible();
    await expect(visiteur.locator("[data-promo]").first()).toContainText("Noël −20 %");
    await expect(visiteur.getByText("44 €").first()).toBeVisible();
    await expect(visiteur.locator("s", { hasText: "55 €" }).first()).toBeVisible();

    // Réservation : le récapitulatif montre le prix réduit avant de confirmer.
    await reserver(visiteur, donnees.pro.slug, donnees.prestations.pose);
    await expect(visiteur.getByText("44 €")).toBeVisible();
    // Champs repérés par leur exemple : le libellé du composant Field n'est pas relié à son champ.
    await visiteur.getByPlaceholder("Ex : Léa").fill("Inès");
    await visiteur.getByPlaceholder("Ex : Martin").fill("Promo");
    await visiteur.getByPlaceholder("vous@example.com").fill(EMAIL_CLIENT);
    await visiteur.getByPlaceholder("06 12 34 56 78").fill("0612345678");
    await visiteur.getByRole("button", { name: "Confirmer le rendez-vous" }).click();
    await expect(visiteur.getByRole("heading", { name: "Rendez-vous confirmé" })).toBeVisible();

    const { data } = await admin
      .from(SCHEMA.rendezVous)
      .select("prix_centimes, prix_initial_centimes, promotion_motif")
      .eq(SCHEMA.colonnesRdv.email, EMAIL_CLIENT)
      .single();
    expect(data).toEqual({ prix_centimes: 4400, prix_initial_centimes: 5500, promotion_motif: "Noël" });
  });

  test("arrêtée à la main, la promotion disparaît aussitôt pour les clients", async ({ connecter, donnees, visiteur }) => {
    const pro = await connecter("pro");
    await creerPromotion(pro, { motif: "Offre de lancement", pourcentage: "10" });
    await visiteur.goto(`/pros/${donnees.pro.slug}`);
    await expect(visiteur.locator("[data-promo]").first()).toContainText("Offre de lancement");

    const carte = pro.getByRole("listitem", { name: "Promotion Offre de lancement" });
    await carte.getByRole("button", { name: "Arrêter maintenant" }).click();
    await carte.getByRole("button", { name: "Arrêter", exact: true }).click();
    await expect(carte.getByText("Arrêtée", { exact: true })).toBeVisible();

    await visiteur.reload();
    await expect(visiteur.getByText("Pose complète gel").first()).toBeVisible();
    await expect(visiteur.locator("[data-promo]")).toHaveCount(0);
  });

  test("une promotion programmée n'est pas encore visible, et un prix envoyé par le navigateur est ignoré", async ({ admin, donnees, visiteur }) => {
    const debut = new Date(Date.now() + 3 * 864e5).toISOString();
    await admin.from("promotions").insert({ pro_id: donnees.pro.id, motif: "Soldes", type: "pourcentage", valeur: 50, debut });
    await visiteur.goto(`/pros/${donnees.pro.slug}`);
    await expect(visiteur.getByText("Pose complète gel").first()).toBeVisible();
    await expect(visiteur.locator("[data-promo]")).toHaveCount(0);

    // Promotion active : même un rendez-vous inséré avec un prix choisi suit le calcul de la base.
    await admin.from("promotions").insert({ pro_id: donnees.pro.id, motif: "Vingt", type: "pourcentage", valeur: 20 });
    const { data } = await admin
      .from(SCHEMA.rendezVous)
      .insert({
        pro_id: donnees.pro.id,
        prestation_id: donnees.prestations.remplissage,
        prestation_nom: "Remplissage gel",
        debut: new Date(Date.now() + 5 * 864e5).toISOString(),
        fin: new Date(Date.now() + 5 * 864e5 + 75 * 60_000).toISOString(),
        [SCHEMA.colonnesRdv.nom]: "Inès Promo",
        [SCHEMA.colonnesRdv.email]: EMAIL_CLIENT,
        en_ligne: true,
        prix_centimes: 100,
      })
      .select("prix_centimes, promotion_motif")
      .single();
    // Le prix fourni (1 €) est ignoré : 42 € − 20 % = 33,60 €.
    expect(data).toEqual({ prix_centimes: 3360, promotion_motif: "Vingt" });
  });
});
