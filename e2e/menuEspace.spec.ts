import { expect, test } from "./outils/fixtures";

/** Menu de l'espace pro rangé en catégories : téléphone (bouton Menu) et ordinateur (catégories repliables). */
test.describe("Menu de l'espace pro", () => {
  test("@mobile sur téléphone, le menu s'ouvre, mène à la page choisie et se referme", async ({ connecter }) => {
    const page = await connecter("pro");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/espace/agenda");
    const nav = page.getByRole("navigation", { name: "Espace professionnel" });
    const bouton = nav.getByRole("button", { name: /^Menu/ });
    await expect(bouton).toContainText("Agenda");
    await expect(nav.getByRole("link", { name: "Studio", exact: true })).toBeHidden();

    await bouton.click();
    await expect(nav.getByRole("region", { name: "Votre vitrine" })).toBeVisible();
    await nav.getByRole("link", { name: "Studio", exact: true }).click();
    await expect(page).toHaveURL(/\/espace\/studio$/);
    await expect(bouton).toHaveAttribute("aria-expanded", "false");
    await expect(bouton).toContainText("Studio");
  });

  test("sur ordinateur, une catégorie repliée le reste ; celle de la page ouverte se déplie", async ({ connecter }) => {
    const page = await connecter("pro");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/espace/agenda");
    const nav = page.getByRole("navigation", { name: "Espace professionnel" });
    await expect(nav.getByRole("button", { name: /^Menu/ })).toBeHidden();

    await nav.getByRole("button", { name: "Votre offre" }).click();
    await expect(nav.getByRole("link", { name: "Prestations", exact: true })).toHaveCount(0);
    await page.reload();
    await expect(nav.getByRole("button", { name: "Votre offre" })).toHaveAttribute("aria-expanded", "false");

    await page.goto("/espace/horaires");
    await expect(nav.getByRole("link", { name: "Horaires et congés" })).toHaveAttribute("aria-current", "page");
    await page.goto("/espace/agenda");
    await nav.getByRole("button", { name: "Votre offre" }).click();
    await expect(nav.getByRole("link", { name: "Prestations", exact: true })).toBeVisible();
  });
});
