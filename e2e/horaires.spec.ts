import { expect, test } from "./outils/fixtures";

test.describe("Horaires d'ouverture par jour", () => {
  test.beforeEach(async ({ admin, donnees }) => {
    // Point de départ connu : du mardi au samedi, 9 h – 19 h, sans détail par jour.
    await admin
      .from("pros")
      .update({ jours_ouverts: [2, 3, 4, 5, 6], heure_ouverture: 9, heure_fermeture: 19, horaires_semaine: null })
      .eq("id", donnees.pro.id);
  });

  test("le pro ouvre le lundi, ferme plus tôt le samedi, et retrouve ses réglages", async ({ connecter, admin, donnees }) => {
    const page = await connecter("pro");
    await page.goto("/espace/horaires");

    const jours = page.getByRole("group", { name: "Jours d'ouverture" });
    await jours.getByRole("button", { name: "Lundi : fermé" }).click();
    await expect(jours.getByRole("button", { name: "Lundi : ouvert" })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("radio", { name: /Différents selon les jours/ }).click();
    await page.getByRole("combobox", { name: "Samedi, fermeture" }).selectOption({ label: "16:00" });
    await expect(page.getByText("Modifications non enregistrées")).toBeVisible();
    await page.getByRole("button", { name: "Enregistrer les horaires" }).click();
    await expect(page.getByText("Horaires enregistrés.")).toBeVisible();

    const { data } = await admin.from("pros").select("horaires_semaine, jours_ouverts").eq("id", donnees.pro.id).single();
    expect(data!.jours_ouverts).toEqual([1, 2, 3, 4, 5, 6]);
    expect(data!.horaires_semaine["6"]).toEqual({ ouvert: true, plages: [{ debut: "09:00", fin: "16:00" }] });

    await page.reload();
    await expect(page.getByRole("radio", { name: /Différents selon les jours/ })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("combobox", { name: "Samedi, fermeture" })).toHaveValue(String(16 * 60));
  });

  test("@mobile une pause à midi se règle pour tous les jours", async ({ connecter, admin, donnees }) => {
    const page = await connecter("pro");
    await page.goto("/espace/horaires");
    await page.getByRole("button", { name: /Ajouter une pause/ }).click();
    await page.getByRole("button", { name: "Enregistrer les horaires" }).click();
    await expect(page.getByText("Horaires enregistrés.")).toBeVisible();

    const { data } = await admin.from("pros").select("horaires_semaine").eq("id", donnees.pro.id).single();
    expect(data!.horaires_semaine["3"].plages).toEqual([
      { debut: "09:00", fin: "12:30" },
      { debut: "13:30", fin: "19:00" },
    ]);
  });

  test("la page publique ne propose pas de créneau pendant la pause", async ({ connecter, visiteur, donnees }) => {
    const page = await connecter("pro");
    await page.goto("/espace/horaires");
    await page.getByRole("button", { name: /Ajouter une pause/ }).click();
    await page.getByRole("button", { name: "Enregistrer les horaires" }).click();
    await expect(page.getByText("Horaires enregistrés.")).toBeVisible();

    await visiteur.goto(`/pros/${donnees.pro.slug}#disponibilites`);
    const creneaux = visiteur.getByRole("button", { name: /^Réserver .* à \d{2}:\d{2}$/ });
    await expect(creneaux.first()).toBeVisible();
    const heures = (await creneaux.evaluateAll((boutons) => boutons.map((b) => b.getAttribute("aria-label") ?? ""))).map(
      (libelle) => libelle.slice(-5),
    );
    // Pose complète (1 h 30) : rien ne commence entre 11:30 et 13:00, la pause va de 12:30 à 13:30.
    for (const interdite of ["11:30", "12:00", "12:30", "13:00"]) expect(heures).not.toContain(interdite);
    expect(heures.some((h) => h >= "13:30")).toBe(true);
  });
});
