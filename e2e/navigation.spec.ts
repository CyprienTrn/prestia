import { expect, test } from "./outils/fixtures";

test.describe("Accès à l'espace et page publique", () => {
  test("@mobile un pro rejoint son espace depuis l'en-tête", async ({ connecter }) => {
    const page = await connecter("pro");
    await page.goto("/");
    const monEspace = page.getByRole("link", { name: /^Mon espace/ });
    await expect(monEspace).toBeVisible();
    await expect(page.getByRole("button", { name: /^Notifications/ })).toBeVisible();
    await monEspace.click();
    await expect(page).toHaveURL(/\/espace\/agenda$/);
    await expect(page.getByRole("navigation", { name: "Espace professionnel" })).toBeVisible();
  });

  test("le menu du compte d'un pro propose les raccourcis de l'espace", async ({ connecter, donnees }) => {
    const page = await connecter("pro");
    await page.goto("/");
    await page.getByRole("button", { name: /Ouvrir les actions du compte/ }).click();
    const raccourcis = page.getByRole("group", { name: "Mon espace professionnel" });
    await expect(raccourcis.getByRole("menuitem", { name: /Agenda/ })).toBeVisible();
    await expect(raccourcis.getByRole("menuitem", { name: /Ma page publique/ })).toHaveAttribute("href", `/pros/${donnees.pro.slug}`);
    await raccourcis.getByRole("menuitem", { name: /Fidélité/ }).click();
    await expect(page).toHaveURL(/\/espace\/fidelite$/);
  });

  test("@mobile depuis la bulle, « Mon espace pro » et chaque raccourci ouvrent le bon écran", async ({ connecter, donnees }) => {
    const page = await connecter("pro");
    const raccourcis: Array<[RegExp, RegExp]> = [
      [/^Mon espace pro$/, /\/espace\/agenda$/],
      [/Agenda/, /\/espace\/agenda$/],
      [/Messages/, /\/espace\/messages$/],
      [/Fidélité/, /\/espace\/fidelite$/],
      [/Ma page publique/, new RegExp(`/pros/${donnees.pro.slug}$`)],
    ];
    for (const [nom, adresse] of raccourcis) {
      await page.goto("/compte");
      await page.getByRole("button", { name: /Ouvrir les actions du compte/ }).click();
      const lien = page.getByRole("menu").getByRole("menuitem", { name: nom });
      await expect(lien).toHaveAttribute("href", /\//);
      await lien.click();
      await expect(page).toHaveURL(adresse);
    }
    // Arrivé dans l'espace, on y reste : pas de renvoi vers la page de départ.
    await page.goto("/");
    await page.getByRole("link", { name: /^Mon espace/ }).click();
    await expect(page).toHaveURL(/\/espace\/agenda$/);
    await page.waitForTimeout(1_000);
    await expect(page).toHaveURL(/\/espace\/agenda$/);
    await expect(page.getByRole("navigation", { name: "Espace professionnel" })).toBeVisible();
  });

  test("@mobile au rechargement, « Mon espace » reste affiché pour un pro et n'apparaît jamais pour un client", async ({ connecter }) => {
    const pro = await connecter("pro");
    await pro.goto("/");
    const bouton = pro.getByRole("link", { name: /^Mon espace/ });
    await expect(bouton).toBeVisible();
    for (let i = 0; i < 3; i++) {
      await pro.reload();
      await expect(bouton).toBeVisible();
      await pro.waitForTimeout(1_500);
      await expect(bouton).toBeVisible();
    }

    const client = await connecter("client");
    // Relevé de la présence du bouton toutes les 50 ms pendant le chargement.
    await client.addInitScript(() => {
      const releves: boolean[] = [];
      (window as unknown as { releves: boolean[] }).releves = releves;
      const minuteur = setInterval(() => {
        releves.push(!!Array.from(document.querySelectorAll("a")).find((a) => (a.getAttribute("aria-label") ?? "").startsWith("Mon espace")));
      }, 50);
      setTimeout(() => clearInterval(minuteur), 4_000);
    });
    await client.goto("/");
    await client.waitForTimeout(4_200);
    const releves = await client.evaluate(() => (window as unknown as { releves: boolean[] }).releves);
    expect(releves.length).toBeGreaterThan(20);
    expect(releves.some(Boolean)).toBe(false);
  });

  test("un client qui ouvre l'adresse de l'espace est renvoyé vers « accès interdit »", async ({ connecter }) => {
    const page = await connecter("client");
    await page.goto("/espace/agenda");
    await expect(page).toHaveURL(/\/acces-interdit$/);
  });

  test("@mobile un client n'a pas d'accès pro, mais ses messages et ses cartes", async ({ connecter }) => {
    const page = await connecter("client");
    await page.goto("/");
    const bulle = page.getByRole("button", { name: /Ouvrir les actions du compte/ });
    await expect(bulle).toHaveText(/L/);
    await expect(page.getByRole("link", { name: /^Mon espace/ })).toHaveCount(0);
    await bulle.click();
    await expect(page.getByRole("menuitem", { name: /Mes cartes de fidélité/ })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: /Messages/ })).toBeVisible();
  });

  test("ouvrir l'espace en tant que client ne crée jamais de fiche pro", async ({ connecter, admin, donnees }) => {
    const page = await connecter("client");
    await page.goto("/espace/agenda");
    // Laisse aux requêtes de la page le temps de partir (une création de fiche serait immédiate).
    await page.waitForTimeout(2_500);
    const { data } = await admin.from("pros").select("id").eq("user_id", donnees.utilisateurs.client);
    expect(data).toEqual([]);
  });

  test("le pro ouvre sa page publique depuis l'espace et y revient", async ({ connecter, donnees }) => {
    const page = await connecter("pro");
    await page.goto("/espace/fidelite");
    await page.getByRole("navigation", { name: "Espace professionnel" }).getByRole("link", { name: "Ma page publique" }).click();
    await expect(page).toHaveURL(new RegExp(`/pros/${donnees.pro.slug}$`));
    await expect(page.getByText("Votre page publique")).toBeVisible();
    // Sur sa propre page, pas de bouton pour s'écrire à soi-même.
    await expect(page.getByRole("button", { name: /Écrire/ })).toHaveCount(0);

    await page.getByRole("button", { name: "Retour à mon espace" }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/espace\/fidelite$/);
  });

  test("@mobile un visiteur arrivé par un lien partagé peut voir tous les professionnels", async ({ visiteur, donnees }) => {
    await visiteur.goto(`/pros/${donnees.pro.slug}`);
    await expect(visiteur.getByRole("heading", { name: donnees.pro.nom }).first()).toBeVisible();
    await visiteur.getByRole("link", { name: "Voir tous les professionnels" }).filter({ visible: true }).first().click();
    await expect(visiteur).toHaveURL(/\/$/);
  });

  test("depuis une conversation, le bouton retour de la page publique ramène à la conversation", async ({ connecter, admin, donnees }) => {
    await admin.from("conversations").delete().eq("pro_id", donnees.pro.id);
    const page = await connecter("client");
    await page.goto(`/pros/${donnees.pro.slug}`);
    await page.getByRole("button", { name: /Écrire/ }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
    const conversation = new URL(page.url()).pathname;

    await page.getByRole("button", { name: "Plus d'actions" }).click();
    await page.getByRole("menuitem", { name: "Voir sa page" }).click();
    await expect(page).toHaveURL(new RegExp(`/pros/${donnees.pro.slug}$`));
    await page.getByRole("button", { name: "Revenir à la page précédente" }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`${conversation}$`));
  });
});
