import type { Page } from "@playwright/test";

/**
 * Lien du menu de l'espace pro. Sur téléphone, le menu est replié derrière le bouton « Menu » :
 * on l'ouvre d'abord. Sur ordinateur, le lien est directement visible.
 */
export async function lienDuMenu(page: Page, nom: string | RegExp) {
  const nav = page.getByRole("navigation", { name: "Espace professionnel" });
  const bouton = nav.getByRole("button", { name: /^Menu/ });
  if ((await bouton.isVisible()) && (await bouton.getAttribute("aria-expanded")) !== "true") await bouton.click();
  return nav.getByRole("link", typeof nom === "string" ? { name: nom, exact: true } : { name: nom });
}
