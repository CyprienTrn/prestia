import { creerRendezVous, dansJours, expect, test, viderActivite } from "./outils/fixtures";
import { COMPTES } from "./outils/donnees";
import type { Page } from "@playwright/test";

const cloche = (page: Page) => page.getByRole("button", { name: /^Notifications/ }).filter({ visible: true }).first();

test.describe("Notifications", () => {
  test.beforeEach(async ({ admin, donnees }) => viderActivite(admin, donnees));

  test("@mobile une réservation en ligne allume la cloche du pro en direct", async ({ connecter, admin, donnees }) => {
    const pro = await connecter("pro");
    await pro.goto("/espace/agenda");
    await expect(cloche(pro)).toHaveAccessibleName("Notifications");

    await creerRendezVous(admin, donnees, { email: COMPTES.client.email, nom: COMPTES.client.nom, debut: dansJours(3) });

    await expect(cloche(pro)).toHaveAccessibleName("Notifications, 1 importante non lue");
    await cloche(pro).click();
    const panneau = pro.getByRole("dialog", { name: "Notifications" });
    await expect(panneau.getByText("Nouvelle réservation")).toBeVisible();
    await expect(panneau.getByText(/Léa Martin · Pose complète gel/)).toBeVisible();

    // Le panneau reste entièrement visible à l'écran, au-dessus du contenu de la page.
    const boite = await panneau.boundingBox();
    const ecran = pro.viewportSize()!;
    expect(boite!.x).toBeGreaterThanOrEqual(0);
    expect(boite!.x + boite!.width).toBeLessThanOrEqual(ecran.width + 1);
    const centre = { x: boite!.x + boite!.width / 2, y: boite!.y + Math.min(boite!.height / 2, 120) };
    const dessus = await pro.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('[role="dialog"]'), centre);
    expect(dessus).toBe(true);

    await panneau.getByText("Nouvelle réservation").click();
    await expect(pro).toHaveURL(/\/espace\/agenda$/);
    await expect(cloche(pro)).toHaveAccessibleName("Notifications");
  });

  test("le client reçoit la confirmation, et les réservations suivantes se regroupent chez le pro", async ({ connecter, admin, donnees }) => {
    await creerRendezVous(admin, donnees, { email: COMPTES.client.email, nom: COMPTES.client.nom, debut: dansJours(3) });
    await creerRendezVous(admin, donnees, { email: COMPTES.client2.email, nom: COMPTES.client2.nom, debut: dansJours(4) });

    const client = await connecter("client");
    await client.goto("/");
    await cloche(client).click();
    await expect(client.getByRole("dialog", { name: "Notifications" }).getByText("Rendez-vous confirmé")).toBeVisible();

    const pro = await connecter("pro");
    await pro.goto("/espace/agenda");
    await expect(cloche(pro)).toHaveAccessibleName("Notifications, 1 importante non lue");
    await cloche(pro).click();
    await expect(pro.getByRole("dialog", { name: "Notifications" }).getByText("2 nouvelles réservations")).toBeVisible();
  });

  test("les messages restent discrets : dans la liste, sans pastille", async ({ connecter, donnees }) => {
    const client = await connecter("client");
    await client.goto(`/pros/${donnees.pro.slug}`);
    await client.getByRole("button", { name: /Écrire/ }).filter({ visible: true }).first().click();
    await client.getByRole("textbox", { name: /Message pour/ }).fill("Bonjour");
    await client.getByRole("button", { name: "Envoyer" }).click();
    await expect(client.getByRole("log").getByText("Bonjour")).toBeVisible();

    const pro = await connecter("pro");
    await pro.goto("/espace/agenda");
    await expect(cloche(pro)).toHaveAccessibleName("Notifications");
    await cloche(pro).click();
    await expect(pro.getByRole("dialog", { name: "Notifications" }).getByText("Nouveau message de Léa Martin")).toBeVisible();
  });

  test("le pro coupe les notifications de réservation", async ({ connecter, admin, donnees }) => {
    const pro = await connecter("pro");
    await pro.goto("/espace/agenda");
    await cloche(pro).click();
    await pro.getByRole("button", { name: "Régler mes notifications" }).click();
    await pro.getByRole("radiogroup", { name: "Nouvelles réservations" }).getByRole("radio", { name: "Jamais" }).click();
    await pro.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(pro.getByText("Mes notifications")).toHaveCount(0);

    const { data } = await admin.from("notification_preferences").select("reglages").eq("user_id", donnees.utilisateurs.pro).single();
    expect(data!.reglages).toMatchObject({ pro_reservation: "off" });

    await creerRendezVous(admin, donnees, { email: COMPTES.client.email, nom: COMPTES.client.nom, debut: dansJours(5) });
    await pro.reload();
    await expect(cloche(pro)).toHaveAccessibleName("Notifications");
    const { count } = await admin
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", donnees.utilisateurs.pro)
      .eq("type", "pro_reservation");
    expect(count).toBe(0);
  });

  test("un rappel apparaît la veille du rendez-vous", async ({ connecter, admin, donnees }) => {
    const demain = new Date(Date.now() + 20 * 3_600_000);
    await creerRendezVous(admin, donnees, { email: COMPTES.client.email, nom: COMPTES.client.nom, debut: demain, enLigne: false });
    const client = await connecter("client");
    await client.goto("/");
    await cloche(client).click();
    await expect(client.getByRole("dialog", { name: "Notifications" }).getByText(/^Rappel : rendez-vous (aujourd'hui|demain)$/)).toBeVisible();
  });
});
