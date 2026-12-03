import type { SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "./outils/fixtures";
import type { Donnees } from "./outils/donnees";

/** Ces tests changent la formule et la page du pro de test : ils s'enchaînent, sans parallélisme. */
test.describe.configure({ mode: "serial" });

async function remettreAZero(admin: SupabaseClient, donnees: Donnees) {
  await admin.from("pages_signature").delete().eq("pro_id", donnees.pro.id);
  await admin.from("abonnements").delete().eq("pro_id", donnees.pro.id);
}

async function passerEnSignature(admin: SupabaseClient, donnees: Donnees) {
  const { error } = await admin.from("abonnements").upsert({ pro_id: donnees.pro.id, formule: "signature", jusqua: null });
  expect(error, "activation de Signature").toBeNull();
}

async function brouillon(admin: SupabaseClient, donnees: Donnees) {
  const { data } = await admin.from("pages_signature").select("brouillon").eq("pro_id", donnees.pro.id).maybeSingle();
  return (data?.brouillon as { grille?: Record<string, unknown> } | null)?.grille ?? null;
}

test.beforeEach(async ({ admin, donnees }) => remettreAZero(admin, donnees));
test.afterAll(async ({ admin, donnees }) => remettreAZero(admin, donnees));

test.describe("Grille de réservation (Signature)", () => {
  test("le pro règle sa grille, la voit dans l'aperçu, la publie, et le client la retrouve", async ({ connecter, admin, donnees, visiteur }) => {
    await passerEnSignature(admin, donnees);
    const pro = await connecter("pro");
    await pro.setViewportSize({ width: 1440, height: 900 });
    await pro.goto("/espace/personnaliser");
    await pro.getByRole("tab", { name: "Réservation" }).click();

    await pro.getByRole("radiogroup", { name: "Modèles de grille" }).getByRole("radio", { name: /Nuit/ }).click();
    await pro.getByRole("radio", { name: "À gauche" }).click();
    await pro.getByLabel(/Titre du panneau/).fill("Mes prochains créneaux");
    await pro.getByLabel(/Texte du bouton de réservation/).fill("Je réserve");

    // L'aperçu reçoit les réglages et descend jusqu'à la grille.
    const apercu = pro.frameLocator('iframe[title^="Aperçu de votre page"]');
    const cadreApercu = apercu.locator('[data-grille-cadre="panneau"]');
    await expect(cadreApercu).toHaveAttribute("data-grille-fond", "sombre");
    await expect(cadreApercu.getByText("Mes prochains créneaux")).toBeInViewport();

    await expect.poll(() => brouillon(admin, donnees)).toMatchObject({ fond: "sombre", cote: "gauche", titre: "Mes prochains créneaux", bouton: "Je réserve" });

    await pro.getByRole("button", { name: /^Publier/ }).click();
    await expect(pro.getByText("Votre page est en ligne.")).toBeVisible();

    // Côté client : panneau à gauche, fond sombre, textes choisis.
    await visiteur.setViewportSize({ width: 1440, height: 900 });
    await visiteur.goto(`/pros/${donnees.pro.slug}`);
    const panneau = visiteur.getByRole("complementary", { name: "Votre réservation" });
    await expect(panneau).toBeVisible();
    await expect(panneau.locator("[data-grille-cadre]")).toHaveAttribute("data-grille-fond", "sombre");
    await expect(panneau.getByText("Mes prochains créneaux")).toBeVisible();
    const panneauBoite = (await panneau.boundingBox())!;
    const prestationsBoite = (await visiteur.getByRole("heading", { name: "Prestations", level: 2 }).boundingBox())!;
    expect(panneauBoite.x).toBeLessThan(prestationsBoite.x);

    // Le créneau mis en avant mène au parcours de réservation, créneau déjà choisi.
    const plusTot = panneau.locator("[data-plus-tot]");
    await expect(plusTot).toBeVisible();
    await plusTot.click();
    await expect(visiteur).toHaveURL(/\/reserver\?prestation=.+&creneau=/);
  });

  test("en section, la grille s'étale sous les prestations sur ordinateur", async ({ connecter, admin, donnees, visiteur }) => {
    await passerEnSignature(admin, donnees);
    const pro = await connecter("pro");
    await pro.goto("/espace/personnaliser");
    await pro.getByRole("tab", { name: "Réservation" }).click();
    await pro.getByRole("radio", { name: "Section" }).click();
    await pro.getByRole("radio", { name: "Liste" }).click();
    await expect.poll(() => brouillon(admin, donnees)).toMatchObject({ emplacement: "section", jours: "liste" });
    await pro.getByRole("button", { name: /^Publier/ }).click();
    await expect(pro.getByText("Votre page est en ligne.")).toBeVisible();

    await visiteur.setViewportSize({ width: 1440, height: 900 });
    await visiteur.goto(`/pros/${donnees.pro.slug}`);
    await expect(visiteur.getByRole("heading", { name: "Prestations", level: 2 })).toBeVisible();
    await expect(visiteur.getByRole("complementary", { name: "Votre réservation" })).toHaveCount(0);
    const section = visiteur.locator('[data-grille-cadre="section"]');
    await expect(section).toBeVisible();
    await expect(section.getByRole("list", { name: "Jours disponibles" })).toBeVisible();
  });

  test("sur téléphone, la grille garde ses réglages dans la section Disponibilités", async ({ connecter, admin, donnees, visiteur }) => {
    await passerEnSignature(admin, donnees);
    const pro = await connecter("pro");
    await pro.goto("/espace/personnaliser");
    await pro.getByRole("tab", { name: "Réservation" }).click();
    await pro.getByRole("radiogroup", { name: "Modèles de grille" }).getByRole("radio", { name: /Douceur/ }).click();
    await expect.poll(() => brouillon(admin, donnees)).toMatchObject({ forme: "pilule", fond: "teinte" });
    await pro.getByRole("button", { name: /^Publier/ }).click();
    await expect(pro.getByText("Votre page est en ligne.")).toBeVisible();

    await visiteur.setViewportSize({ width: 390, height: 844 });
    await visiteur.goto(`/pros/${donnees.pro.slug}`);
    const section = visiteur.locator('[data-grille-cadre="section"]');
    await section.scrollIntoViewIfNeeded();
    await expect(section).toHaveAttribute("data-grille-fond", "teinte");
    await expect(section.locator("[data-grille]")).toHaveAttribute("data-forme", "pilule");
    // Le bandeau des jours reste dans le bloc teinté.
    const bloc = (await section.boundingBox())!;
    const bandeau = (await section.getByRole("group", { name: "Choisir un jour" }).boundingBox())!;
    expect(bandeau.x).toBeGreaterThanOrEqual(bloc.x);
    expect(bandeau.x + bandeau.width).toBeLessThanOrEqual(bloc.x + bloc.width + 1);
  });
});
