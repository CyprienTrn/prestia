import type { Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DECOUVERTE_DISCRETE, type Donnees } from "./outils/donnees";
import { expect, test } from "./outils/fixtures";

/** Ces tests partagent la progression du pro de test : ils s'enchaînent, sans parallélisme. */
test.describe.configure({ mode: "serial" });

const nouveauPro = (admin: SupabaseClient, donnees: Donnees) => admin.from("decouverte").delete().eq("user_id", donnees.utilisateurs.pro);

async function progression(admin: SupabaseClient, donnees: Donnees) {
  const { data } = await admin.from("decouverte").select("*").eq("user_id", donnees.utilisateurs.pro).maybeSingle();
  return data as Record<string, unknown> | null;
}

const gloss = (page: Page) => page.getByRole("button", { name: /^Gloss : astuces, visites guidées et aide/ });

test.beforeEach(async ({ admin, donnees }) => {
  await nouveauPro(admin, donnees);
});

// Les autres tests retrouvent un espace sans accueil ni bulle.
test.afterAll(async ({ admin, donnees }) => {
  await admin.from("decouverte").upsert(DECOUVERTE_DISCRETE(donnees.utilisateurs.pro), { onConflict: "user_id" });
});

test.describe("Découverte de l'espace pro", () => {
  test("un nouveau pro est accueilli par Gloss et peut remettre la visite à plus tard", async ({ connecter, admin, donnees }) => {
    const pro = await connecter("pro");
    await pro.goto("/espace/agenda");
    const accueil = pro.getByRole("dialog", { name: "Bonjour, je suis Gloss" });
    await expect(accueil).toBeVisible();
    await expect(accueil.getByRole("button", { name: /Visite complète/ })).toBeVisible();
    await expect(accueil.getByRole("button", { name: /Visite express/ })).toBeVisible();

    await accueil.getByRole("button", { name: "Plus tard" }).click();
    await expect(accueil).toHaveCount(0);
    await expect(gloss(pro)).toBeVisible();
    await expect.poll(async () => (await progression(admin, donnees))?.proposee_at).not.toBeNull();

    // L'accueil ne revient pas.
    await pro.reload();
    await expect(gloss(pro)).toBeVisible();
    await expect(pro.getByRole("dialog", { name: "Bonjour, je suis Gloss" })).toHaveCount(0);
  });

  test("la visite express ouvre chaque page et met en lumière l'élément expliqué", async ({ connecter, admin, donnees }) => {
    const pro = await connecter("pro");
    await pro.goto("/espace/agenda");
    await pro.getByRole("button", { name: /Visite express/ }).click();

    await expect(pro.getByText("Étape 1 sur 7")).toBeVisible();
    await pro.getByRole("button", { name: "C'est parti" }).click();
    await expect(pro.getByText("Étape 2 sur 7")).toBeVisible();
    await expect(pro).toHaveURL(/\/espace\/prestations$/);
    await expect(pro.locator("[data-projecteur]")).toBeVisible();

    // La progression suit le pro : après un rechargement, la visite reprend au même endroit.
    await expect.poll(async () => (await progression(admin, donnees))?.etape).toBe(1);
    await pro.reload();
    await expect(pro.getByText("Étape 2 sur 7")).toBeVisible();

    for (let i = 3; i <= 7; i++) {
      await pro.getByRole("button", { name: "Suivant" }).click();
      await expect(pro.getByText(`Étape ${i} sur 7`)).toBeVisible();
    }
    await pro.getByRole("button", { name: "Créer mes prestations" }).click();
    await expect(pro).toHaveURL(/\/espace\/prestations$/);
    await expect(pro.getByText(/Étape \d+ sur/)).toHaveCount(0);
    await expect.poll(async () => (await progression(admin, donnees))?.terminee_at).not.toBeNull();
  });

  test("la visite complète se rejoue depuis Gloss, au clavier", async ({ connecter, admin, donnees }) => {
    await admin.from("decouverte").upsert({ ...DECOUVERTE_DISCRETE(donnees.utilisateurs.pro), terminee_at: "2026-11-01T10:00:00Z" });
    const pro = await connecter("pro");
    await pro.goto("/espace/horaires");
    await gloss(pro).click();
    await pro.getByRole("region", { name: "Gloss, votre compagnon" }).getByRole("button", { name: /Visite complète/ }).click();

    await expect(pro.getByText("Étape 1 sur 20")).toBeVisible();
    await pro.keyboard.press("ArrowRight");
    await expect(pro.getByText("Étape 2 sur 20")).toBeVisible();
    await pro.keyboard.press("ArrowLeft");
    await expect(pro.getByText("Étape 1 sur 20")).toBeVisible();
    await pro.keyboard.press("Escape");
    await expect(pro.getByText(/sur 20/)).toHaveCount(0);
    await expect(gloss(pro)).toBeVisible();
  });

  test("une astuce s'affiche d'elle-même en arrivant sur une page, une seule fois", async ({ connecter, admin, donnees }) => {
    await admin.from("decouverte").upsert({ ...DECOUVERTE_DISCRETE(donnees.utilisateurs.pro), astuces_auto: true });
    const pro = await connecter("pro");
    await pro.goto("/espace/prestations");
    const bulle = pro.getByRole("region", { name: "Astuce de Gloss" });
    await expect(bulle).toBeVisible();
    await expect(bulle.getByText("La durée décide des créneaux")).toBeVisible();

    await bulle.getByRole("button", { name: "Me montrer" }).click();
    const montree = pro.getByRole("dialog", { name: "Astuce : La durée décide des créneaux" });
    await expect(montree).toBeVisible();
    await expect(pro.locator("[data-projecteur]")).toBeVisible();
    await montree.getByRole("button", { name: "Compris" }).click();

    await expect.poll(async () => (await progression(admin, donnees))?.astuces_vues).toEqual(["prestations-duree"]);
    await pro.reload();
    await expect(pro.getByRole("region", { name: "Astuce de Gloss" }).getByText("Masquer sans supprimer")).toBeVisible();
  });

  test("le pro peut couper les bulles automatiques", async ({ connecter, admin, donnees }) => {
    await admin.from("decouverte").upsert({ ...DECOUVERTE_DISCRETE(donnees.utilisateurs.pro), astuces_auto: true });
    const pro = await connecter("pro");
    await pro.goto("/espace/agenda");
    await pro.getByRole("region", { name: "Astuce de Gloss" }).getByRole("button", { name: "Ne plus afficher" }).click();
    await expect.poll(async () => (await progression(admin, donnees))?.astuces_auto).toBe(false);

    await pro.goto("/espace/prestations");
    await expect(gloss(pro)).toBeVisible();
    await pro.waitForTimeout(1500);
    await expect(pro.getByRole("region", { name: "Astuce de Gloss" })).toHaveCount(0);
  });

  test("Gloss reste à portée de main sur téléphone", async ({ connecter }) => {
    const pro = await connecter("pro");
    await pro.setViewportSize({ width: 390, height: 844 });
    await pro.goto("/espace/agenda");
    await pro.getByRole("button", { name: /Visite express/ }).click();
    await pro.getByRole("button", { name: "C'est parti" }).click();
    const bulle = pro.getByRole("dialog", { name: /^Visite express/ });
    await expect(bulle).toBeVisible();
    const boite = (await bulle.boundingBox())!;
    expect(boite.x).toBeGreaterThanOrEqual(0);
    expect(boite.x + boite.width).toBeLessThanOrEqual(390);
    expect(boite.y + boite.height).toBeLessThanOrEqual(844);
  });
});
