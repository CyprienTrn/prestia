import { expect, test } from "./outils/fixtures";
import { clientPublic } from "./outils/supabaseLocal";

/**
 * Marketplace : recherche, fiches, carte des pros (adresse précise ou zone approximative), logo et icônes.
 * Le pro de test est placé à Tours le temps des tests, puis remis dans son état d'origine.
 */
test.describe.configure({ mode: "serial" });

type Reglages = Record<string, unknown>;
let avant: Reglages;
let nomAtelier = "";

test.beforeAll(async ({ admin, donnees }) => {
  const { data } = await admin
    .from("reglages_pro")
    .select("nom_atelier, ville, code_postal, adresse, afficher_adresse, visible_annuaire, description")
    .eq("pro_id", donnees.pro.id)
    .single();
  avant = data as Reglages;
  nomAtelier = String(avant.nom_atelier);
  const { error } = await admin
    .from("reglages_pro")
    .update({ ville: "Tours", code_postal: "37000", adresse: "12 rue Nationale", afficher_adresse: true, visible_annuaire: true })
    .eq("pro_id", donnees.pro.id);
  expect(error).toBeNull();
  // Position posée comme le ferait la fonction geocoder-pros.
  const { data: file, error: erreurFile } = await admin.rpc("geo_a_traiter", { p_limite: 100 });
  expect(erreurFile, "migration 20261212090000_marketplace.sql appliquée ?").toBeNull();
  const ligne = (file as Array<{ pro_id: string; cle: string }>).find((l) => l.pro_id === donnees.pro.id)!;
  const { error: erreurGeo } = await admin.rpc("geo_enregistrer", { p_pro_id: donnees.pro.id, p_cle: ligne.cle, p_lat: 47.3941, p_lng: 0.6848, p_precision: "adresse" });
  expect(erreurGeo).toBeNull();
});

test.afterAll(async ({ admin, donnees }) => {
  await admin.from("reglages_pro").update(avant).eq("pro_id", donnees.pro.id);
});

test("rechercher une ville et ouvrir la page d'un pro", async ({ visiteur, donnees }) => {
  await visiteur.goto("/");
  await expect(visiteur.getByRole("heading", { level: 1, name: /Des ongles qui vous ressemblent/ })).toBeVisible();
  await visiteur.getByRole("searchbox", { name: "Ville, code postal ou nom du salon" }).fill("Tours");
  await visiteur.getByRole("button", { name: "Rechercher" }).click();
  await expect(visiteur).toHaveURL(/\?q=Tours$/);
  await expect(visiteur.getByRole("heading", { level: 2, name: "À Tours et alentours" })).toBeVisible();
  await visiteur.locator("#resultats").getByRole("link", { name: nomAtelier, exact: true }).click();
  await expect(visiteur).toHaveURL(new RegExp(`/pros/${donnees.pro.slug}$`));
});

test("filtrer par lieu, puis tout revoir", async ({ visiteur }) => {
  await visiteur.goto("/?q=Tours");
  const filtres = visiteur.getByRole("group", { name: "Filtrer les professionnels" });
  await filtres.getByRole("button", { name: "Se déplace" }).click();
  await expect(visiteur).toHaveURL(/lieu=deplacement/);
  await expect(visiteur.locator("#resultats").getByRole("link", { name: nomAtelier, exact: true })).toHaveCount(0);
  await filtres.getByRole("button", { name: "Se déplace" }).click();
  await expect(visiteur.locator("#resultats").getByRole("link", { name: nomAtelier, exact: true })).toBeVisible();
});

test("la carte place le salon et ouvre sa fiche", async ({ visiteur, donnees }) => {
  await visiteur.setViewportSize({ width: 1440, height: 900 });
  await visiteur.goto("/?q=Tours");
  const carte = visiteur.getByRole("region", { name: "Carte des professionnels" });
  await expect(carte).toBeVisible();
  // Sans WebGL ou sans accès au fond de carte, la carte le dit : le reste de la page est testé ailleurs.
  const indisponible = carte.getByText(/La carte ne peut pas s'afficher/);
  const repere = carte.getByRole("button", { name: new RegExp(`^${nomAtelier.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}, dès`) });
  await expect(indisponible.or(repere)).toBeVisible({ timeout: 15_000 });
  test.skip(await indisponible.isVisible(), "Carte indisponible dans ce navigateur de test.");
  await expect(repere).toHaveAccessibleName(/Adresse du salon, Tours/);
  await repere.click();
  const fiche = carte.getByRole("article");
  await expect(fiche.getByRole("heading", { name: nomAtelier })).toBeVisible();
  await fiche.getByRole("link", { name: `Voir la page de ${nomAtelier}` }).click();
  await expect(visiteur).toHaveURL(new RegExp(`/pros/${donnees.pro.slug}$`));
});

test("adresse masquée : la position précise disparaît aussitôt de l'annuaire", async ({ admin, donnees }) => {
  await admin.from("reglages_pro").update({ afficher_adresse: false }).eq("pro_id", donnees.pro.id);
  const { data, error } = await clientPublic().rpc("marketplace_annuaire");
  expect(error).toBeNull();
  const ligne = (data as Array<Record<string, unknown>>).find((l) => l.slug === donnees.pro.slug)!;
  expect(ligne.position, "plus de point précis avant le prochain géocodage (à la commune)").toBeNull();
  expect(JSON.stringify(data)).not.toContain("12 rue Nationale");
  await admin.from("reglages_pro").update({ afficher_adresse: true }).eq("pro_id", donnees.pro.id);
});

test("@mobile la liste et la carte se partagent l'écran", async ({ visiteur }) => {
  await visiteur.setViewportSize({ width: 390, height: 844 });
  await visiteur.goto("/");
  const affichage = visiteur.getByRole("group", { name: "Affichage" });
  await affichage.getByRole("button", { name: "Carte" }).click();
  await expect(visiteur.getByRole("region", { name: "Carte des professionnels" })).toBeVisible();
  await expect(visiteur.locator("#resultats article").first()).toBeHidden();
  await affichage.getByRole("button", { name: "Liste" }).click();
  await expect(visiteur.locator("#resultats article").first()).toBeVisible();
});

test("« Créer ma page » ouvre l'inscription en tant que prothésiste", async ({ visiteur }) => {
  await visiteur.goto("/");
  await visiteur.getByRole("link", { name: "Créer ma page" }).first().click();
  await expect(visiteur).toHaveURL(/\/register\?role=pro$/);
  await expect(visiteur.getByRole("radio", { name: /Prothésiste/ })).toBeChecked();
});

test("logo, icônes et manifeste sont servis", async ({ visiteur }) => {
  await visiteur.goto("/");
  await expect(visiteur.getByRole("contentinfo").getByRole("link", { name: "Prestia, accueil" })).toBeVisible();
  for (const fichier of ["/favicon.svg", "/favicon.ico", "/apple-touch-icon.png", "/icone-512.png", "/logo-email.png", "/og-prestia.jpg"]) {
    expect((await visiteur.request.get(fichier)).status(), fichier).toBe(200);
  }
  const manifeste = await (await visiteur.request.get("/site.webmanifest")).json();
  expect(manifeste).toMatchObject({ name: "Prestia", theme_color: "#7A2E4D" });
});
