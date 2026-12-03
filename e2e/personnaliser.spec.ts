import type { SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "./outils/fixtures";
import type { Donnees } from "./outils/donnees";
import { lienDuMenu } from "./outils/menu";

/** Ces tests changent la formule du pro de test : ils s'enchaînent, sans parallélisme. */
test.describe.configure({ mode: "serial" });

async function remettreAZero(admin: SupabaseClient, donnees: Donnees) {
  await admin.from("pages_signature").delete().eq("pro_id", donnees.pro.id);
  await admin.from("demandes_formule").delete().eq("pro_id", donnees.pro.id);
  await admin.from("abonnements").delete().eq("pro_id", donnees.pro.id);
}

async function passerEnSignature(admin: SupabaseClient, donnees: Donnees) {
  const { error } = await admin.from("abonnements").upsert({ pro_id: donnees.pro.id, formule: "signature", jusqua: null });
  expect(error, "activation de Signature").toBeNull();
}

test.beforeEach(async ({ admin, donnees }) => remettreAZero(admin, donnees));
test.afterAll(async ({ admin, donnees }) => remettreAZero(admin, donnees));

test.describe("Page Signature", () => {
  test("en Essentiel, le pro compose sa page, la voit en direct et passe par le paiement pour publier", async ({ connecter, admin, donnees, visiteur }) => {
    const page = await connecter("pro");
    await page.goto("/espace/personnaliser");
    await expect(page.getByRole("heading", { name: "Personnaliser ma page" })).toBeVisible();
    await expect(page.getByText("Formule Essentiel")).toBeVisible();
    await expect(page.getByText("Essai de Signature")).toBeVisible();

    await page.getByRole("tab", { name: "En-tête" }).click();
    await page.getByLabel("Grand titre").fill("Essai e2e de titre");

    // L'aperçu (cadre) reçoit la modification sans enregistrement.
    const apercu = page.frameLocator('iframe[title^="Aperçu de votre page"]');
    await expect(apercu.getByRole("heading", { level: 1, name: "Essai e2e de titre" })).toBeVisible();

    // Le brouillon est enregistré en base.
    await expect(page.getByText("Brouillon enregistré")).toBeVisible();
    await expect
      .poll(async () => {
        const { data } = await admin.from("pages_signature").select("brouillon").eq("pro_id", donnees.pro.id).maybeSingle();
        return (data?.brouillon as { entete?: { titre?: string } } | null)?.entete?.titre ?? null;
      })
      .toBe("Essai e2e de titre");

    // Publier ouvre l'offre, qui mène à la page de paiement.
    await page.getByRole("button", { name: "Publier" }).click();
    await expect(page.getByText("Publiez votre page avec Signature")).toBeVisible();
    await page.getByRole("link", { name: "Choisir Signature" }).click();
    await expect(page).toHaveURL(/\/espace\/abonnement\/paiement\?formule=signature/);

    // Rien n'est publié : la page publique reste la page simple.
    await visiteur.goto(`/pros/${donnees.pro.slug}`);
    await expect(visiteur.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(visiteur.getByText("Essai e2e de titre")).toHaveCount(0);
    await expect(visiteur.locator("[data-signature]")).toHaveCount(0);
  });

  test("en Signature, la page publiée est celle que voit le visiteur, dans l'ordre choisi", async ({ connecter, admin, donnees, visiteur }) => {
    await passerEnSignature(admin, donnees);
    const page = await connecter("pro");
    await page.goto("/espace/personnaliser");
    await expect(page.getByText("Formule Signature")).toBeVisible();

    await page.getByRole("button", { name: "Ajouter une section" }).click();
    await page.getByRole("button", { name: /Questions fréquentes/ }).click();
    // Remonter la FAQ juste sous les prestations.
    for (let i = 0; i < 5; i++) {
      const monter = page.getByRole("button", { name: "Monter Questions fréquentes" });
      if (await monter.isDisabled()) break;
      await monter.click();
    }
    await page.getByRole("tab", { name: "En-tête" }).click();
    await page.getByLabel("Grand titre").fill("Atelier Signature e2e");

    await page.getByRole("button", { name: "Publier" }).click();
    await expect(page.getByText("Votre page est en ligne.")).toBeVisible();
    await expect(page.getByRole("button", { name: "En ligne" })).toBeDisabled();

    await visiteur.goto(`/pros/${donnees.pro.slug}`);
    await expect(visiteur.locator("[data-signature]")).toBeVisible();
    await expect(visiteur.getByRole("heading", { level: 1, name: "Atelier Signature e2e" })).toBeVisible();
    const ordre = await visiteur.locator("[data-signature] [data-section]").evaluateAll((els) =>
      els.map((el) => el.getAttribute("data-section")),
    );
    expect(ordre.slice(0, 2)).toEqual(["prestations", "faq"]);

    // Une modification non publiée ne change pas la page en ligne.
    await page.getByLabel("Grand titre").fill("Pas encore publié");
    await expect(page.getByRole("button", { name: "Publier les changements" })).toBeEnabled();
    await visiteur.reload();
    await expect(visiteur.getByRole("heading", { level: 1, name: "Atelier Signature e2e" })).toBeVisible();
  });

  test("en Signature, un nouvel en-tête, une galerie et un style avancé sont publiés", async ({ connecter, admin, donnees, visiteur }) => {
    await passerEnSignature(admin, donnees);
    const page = await connecter("pro");
    await page.goto("/espace/personnaliser");

    await page.getByRole("button", { name: "Ajouter une section" }).click();
    await page.getByRole("button", { name: /^Appel à réserver/ }).click();
    await page.getByLabel(/Texte de l'encart/).fill("Créneaux de décembre ouverts.");

    await page.getByRole("tab", { name: "En-tête" }).click();
    await page.getByRole("radiogroup", { name: "Disposition de l'en-tête" }).getByRole("radio", { name: "Portrait", exact: true }).click();
    await page.getByRole("radiogroup", { name: "Taille du titre" }).getByRole("radio", { name: "Très grand" }).click();

    await page.getByRole("tab", { name: "Style" }).click();
    await page.getByRole("radiogroup", { name: "Titres de section" }).getByRole("radio", { name: "Numérotés" }).click();
    await page.getByRole("radiogroup", { name: "Entre les sections" }).getByRole("radio", { name: "Un ornement" }).click();

    // L'aperçu reçoit le nouvel en-tête avant même la publication.
    await expect(page.frameLocator('iframe[title^="Aperçu de votre page"]').locator('[data-entete="portrait"]')).toBeVisible();

    await page.getByRole("button", { name: "Publier" }).click();
    await expect(page.getByText("Votre page est en ligne.")).toBeVisible();

    await visiteur.goto(`/pros/${donnees.pro.slug}`);
    const racine = visiteur.locator("[data-signature]");
    await expect(racine).toHaveAttribute("data-titres", "numerote");
    await expect(visiteur.locator('[data-entete="portrait"]')).toBeVisible();
    await expect(visiteur.locator('[data-separateur="ornement"]').first()).toBeAttached();
    await expect(visiteur.getByText("Créneaux de décembre ouverts.")).toBeVisible();
    await expect(visiteur.locator('[data-section="appel"]').getByRole("link", { name: "Réserver" })).toHaveAttribute("href", "#prestations");
  });

  test("l'aperçu téléphone ressemble à un téléphone et tient dans l'écran", async ({ connecter }) => {
    const page = await connecter("pro");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/espace/personnaliser");
    await page.getByRole("radiogroup", { name: "Aperçu" }).getByRole("radio", { name: "Téléphone" }).click();
    const telephone = page.locator("[data-telephone]");
    await expect(telephone).toBeVisible();
    const boite = (await telephone.boundingBox())!;
    // Proportions d'un téléphone (bien plus haut que large) et entièrement visible.
    expect(boite.height / boite.width).toBeGreaterThan(1.9);
    expect(boite.y).toBeGreaterThanOrEqual(0);
    expect(boite.y + boite.height).toBeLessThanOrEqual(800);
    await expect(page.frameLocator('iframe[title="Aperçu de votre page sur téléphone"]').getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("à la fin de Signature, la page simple revient et les réglages sont gardés", async ({ connecter, admin, donnees, visiteur }) => {
    await passerEnSignature(admin, donnees);
    const page = await connecter("pro");
    await page.goto("/espace/personnaliser");
    await page.getByRole("tab", { name: "En-tête" }).click();
    await page.getByLabel("Grand titre").fill("Titre gardé");
    await page.getByRole("button", { name: "Publier" }).click();
    await expect(page.getByText("Votre page est en ligne.")).toBeVisible();

    await admin.from("abonnements").update({ formule: "essentiel" }).eq("pro_id", donnees.pro.id);

    await visiteur.goto(`/pros/${donnees.pro.slug}`);
    await expect(visiteur.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(visiteur.locator("[data-signature]")).toHaveCount(0);

    await page.reload();
    await expect(page.getByText("Formule Essentiel")).toBeVisible();
    await page.getByRole("tab", { name: "En-tête" }).click();
    await expect(page.getByLabel("Grand titre")).toHaveValue("Titre gardé");

    // Réactivé, la dernière version publiée revient sans rien refaire.
    await passerEnSignature(admin, donnees);
    await visiteur.reload();
    await expect(visiteur.getByRole("heading", { level: 1, name: "Titre gardé" })).toBeVisible();
  });

  test("@mobile l'éditeur s'ouvre depuis la navigation de l'espace", async ({ connecter }) => {
    const page = await connecter("pro");
    await page.goto("/espace/agenda");
    const nav = page.getByRole("navigation", { name: "Espace professionnel" });
    const lien = await lienDuMenu(page, "Personnaliser ma page");
    await lien.scrollIntoViewIfNeeded();
    await lien.click();
    await expect(page).toHaveURL(/\/espace\/personnaliser$/);
    await expect(page.getByRole("heading", { name: "Personnaliser ma page" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Personnaliser ma page" })).toHaveAttribute("aria-current", "page");
  });

  test("sur ordinateur, aucun libellé du menu de l'espace ne sort du menu", async ({ connecter }) => {
    const page = await connecter("pro");
    for (const largeur of [1024, 1280, 1440]) {
      await page.setViewportSize({ width: largeur, height: 800 });
      await page.goto("/espace/personnaliser");
      const nav = page.getByRole("navigation", { name: "Espace professionnel" });
      await expect(nav.getByRole("link", { name: "Personnaliser ma page" })).toBeVisible();
      const debordements = await nav.getByRole("link").evaluateAll((liens) =>
        liens.filter((a) => a.scrollWidth > a.clientWidth + 1).map((a) => a.textContent?.trim()),
      );
      expect(debordements, `largeur ${largeur} px`).toEqual([]);
    }
  });

  test("@mobile sur téléphone, l'aperçu s'ouvre en plein écran", async ({ connecter }) => {
    const page = await connecter("pro");
    await page.goto("/espace/personnaliser");
    await page.getByRole("button", { name: "Aperçu" }).click();
    const fenetre = page.getByRole("dialog", { name: /Aperçu/ });
    await expect(fenetre).toBeVisible();
    await expect(fenetre.locator('iframe[title^="Aperçu de votre page"]')).toBeVisible();
    await fenetre.getByRole("button", { name: "Fermer" }).click();
    await expect(fenetre).toHaveCount(0);
  });

  test("un client ne peut ni ouvrir l'éditeur ni l'aperçu", async ({ connecter }) => {
    const page = await connecter("client");
    await page.goto("/espace/personnaliser");
    await expect(page).not.toHaveURL(/\/espace\/personnaliser$/);
    await page.goto("/apercu-signature");
    await expect(page.getByText("L'aperçu est réservé aux comptes professionnels.")).toBeVisible();
  });
});
