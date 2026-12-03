import type { Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Donnees } from "./outils/donnees";
import { expect, test } from "./outils/fixtures";

/** Ces tests changent la formule et les commandes du pro de test : ils s'enchaînent, sans parallélisme. */
test.describe.configure({ mode: "serial" });

const CODES = ["E2E-MOITIE", "E2E-OFFERT", "E2E-FINI"];

async function remettreAZero(admin: SupabaseClient, donnees: Donnees) {
  await admin.from("commandes").delete().eq("pro_id", donnees.pro.id);
  await admin.from("abonnements").delete().eq("pro_id", donnees.pro.id);
  await admin.from("codes_promo_essais").delete().eq("pro_id", donnees.pro.id);
  await admin.from("codes_promo").delete().in("code", CODES);
}

test.beforeEach(async ({ admin, donnees }) => {
  await remettreAZero(admin, donnees);
  const dans = (jours: number) => new Date(Date.now() + jours * 86_400_000).toISOString();
  const { error } = await admin.from("codes_promo").insert([
    { code: "E2E-MOITIE", libelle: "Moitié prix", type: "pourcentage", valeur: 50, cycles: 3, fin: dans(30) },
    { code: "E2E-OFFERT", libelle: "Offert", type: "pourcentage", valeur: 100, cycles: 1, fin: dans(30), formules: ["signature"] },
    { code: "E2E-FINI", type: "pourcentage", valeur: 20, debut: dans(-20), fin: dans(-1) },
  ]);
  expect(error, "codes promo de test").toBeNull();
});
test.afterAll(async ({ admin, donnees }) => remettreAZero(admin, donnees));

const recap = (page: Page) => page.getByRole("complementary", { name: "Récapitulatif" });

async function saisirCode(page: Page, code: string) {
  await recap(page).getByRole("button", { name: "J'ai un code promo" }).click();
  await recap(page).getByLabel("Code promo").fill(code);
  await recap(page).getByRole("button", { name: "Appliquer" }).click();
}

test.describe("Paiement de l'abonnement", () => {
  test("@mobile un code valable réduit le prix, la base garde la remise", async ({ connecter, admin, donnees }) => {
    const page = await connecter("pro");
    await page.goto("/espace/abonnement/paiement?formule=signature&periode=mensuel");
    await expect(recap(page).getByText("29 €").last()).toBeVisible();

    await saisirCode(page, "e2e-moitie");
    await expect(recap(page).getByText("−50 % sur les 3 premiers mois")).toBeVisible();
    await expect(recap(page).getByText(/Puis 14,50.€ par mois pendant 2 mois, et 29.€ ensuite\./)).toBeVisible();

    await recap(page).getByRole("checkbox").check();
    await recap(page).getByRole("button", { name: /Valider ma commande · 14,50/ }).click();
    await expect(page.getByRole("heading", { name: "Commande enregistrée" })).toBeVisible();

    const { data } = await admin.from("commandes").select("code_promo, prix_centimes, remise_centimes, total_centimes, cycles_remise, statut").eq("pro_id", donnees.pro.id);
    expect(data).toEqual([{ code_promo: "E2E-MOITIE", prix_centimes: 2900, remise_centimes: 1450, total_centimes: 1450, cycles_remise: 3, statut: "en_attente" }]);
    const { data: formule } = await admin.from("abonnements").select("formule").eq("pro_id", donnees.pro.id).maybeSingle();
    expect(formule, "rien n'est activé avant le paiement").toBeNull();
  });

  test("un code expiré, ou pour une autre formule, est refusé avec son motif", async ({ connecter }) => {
    const page = await connecter("pro");
    await page.goto("/espace/abonnement/paiement?formule=essentiel&periode=mensuel");
    await saisirCode(page, "E2E-FINI");
    await expect(recap(page).getByText("Ce code a expiré.")).toBeVisible();
    await recap(page).getByLabel("Code promo").fill("E2E-OFFERT");
    await recap(page).getByLabel("Code promo").press("Enter");
    await expect(recap(page).getByText("Ce code ne s'applique pas à cette formule.")).toBeVisible();

    // En passant à Signature, le même code devient valable.
    await page.getByRole("radiogroup", { name: "Formule" }).getByRole("radio", { name: /Signature/ }).click();
    await expect(recap(page).getByText("−100 % sur le premier mois")).toBeVisible();
  });

  test("un code à 100 % active Signature tout de suite", async ({ connecter, admin, donnees }) => {
    const page = await connecter("pro");
    await page.goto("/espace/abonnement/paiement?formule=signature&periode=mensuel");
    await saisirCode(page, "E2E-OFFERT");
    await expect(page.getByText("Rien à régler")).toBeVisible();
    await recap(page).getByRole("checkbox").check();
    await recap(page).getByRole("button", { name: "Activer ma formule" }).click();
    await expect(page.getByRole("heading", { name: "Votre formule Signature est active" })).toBeVisible();

    const { data } = await admin.from("abonnements").select("formule").eq("pro_id", donnees.pro.id).single();
    expect(data!.formule).toBe("signature");

    await page.getByRole("link", { name: "Personnaliser ma page" }).click();
    await expect(page.getByText("Formule Signature")).toBeVisible();

    // Le même code ne sert qu'une fois.
    await page.goto("/espace/abonnement/paiement?formule=signature&periode=mensuel");
    await saisirCode(page, "E2E-OFFERT");
    await expect(recap(page).getByText("Vous avez déjà profité de ce code.")).toBeVisible();
  });
});
