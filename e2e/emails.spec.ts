import type { SupabaseClient } from "@supabase/supabase-js";
import { COMPTES, SCHEMA, type Donnees } from "./outils/donnees";
import { creerRendezVous, dansJours, expect, test } from "./outils/fixtures";

/** Ces tests partagent les préférences e-mail des comptes de test : ils s'enchaînent, sans parallélisme. */
test.describe.configure({ mode: "serial" });

const EMAIL_CLIENT = "emails.e2e@prestia.test";
const adresses = [EMAIL_CLIENT, COMPTES.pro.email, COMPTES.client.email];

async function remettreAZero(admin: SupabaseClient, donnees: Donnees) {
  await admin.from(SCHEMA.rendezVous).delete().eq(SCHEMA.colonnesRdv.email, EMAIL_CLIENT);
  await admin.from("emails").delete().in("destinataire", adresses);
  await admin.from("emails").delete().eq("pro_id", donnees.pro.id);
  await admin.from("emails_preferences").delete().in("email", adresses);
}

test.beforeEach(async ({ admin, donnees }) => remettreAZero(admin, donnees));
test.afterAll(async ({ admin, donnees }) => remettreAZero(admin, donnees));

const emailsDe = async (admin: SupabaseClient, filtre: { rendezVous?: string; destinataire?: string }) => {
  let requete = admin.from("emails").select("type, destinataire, statut, programme_pour, cle_groupe");
  if (filtre.rendezVous) requete = requete.eq("rendez_vous_id", filtre.rendezVous);
  if (filtre.destinataire) requete = requete.eq("destinataire", filtre.destinataire);
  const { data, error } = await requete;
  expect(error).toBeNull();
  return data ?? [];
};

test.describe("E-mails", () => {
  test("une réservation en ligne prépare la confirmation, le rappel de la veille et l'annonce au pro", async ({ admin, donnees }) => {
    const debut = dansJours(3, 10);
    const rdv = await creerRendezVous(admin, donnees, { email: EMAIL_CLIENT, nom: "Inès Roux", debut, enLigne: true });
    const emails = await emailsDe(admin, { rendezVous: rdv });
    expect(emails.map((e) => e.type).sort()).toEqual(["client_confirmation", "client_rappel", "pro_reservation"]);
    const rappel = emails.find((e) => e.type === "client_rappel")!;
    expect(new Date(rappel.programme_pour).getTime()).toBe(debut.getTime() - 24 * 3600_000);
    expect(emails.find((e) => e.type === "pro_reservation")!.destinataire).toBe(COMPTES.pro.email);

    // Annulé par le pro avant l'envoi de la confirmation : plus rien ne part.
    await admin.from(SCHEMA.rendezVous).delete().eq("id", rdv);
    const apres = await emailsDe(admin, { rendezVous: rdv });
    expect(apres.every((e) => e.statut === "annule")).toBe(true);
  });

  test("le lien « Gérer mes e-mails » permet de régler et de tout couper, sans compte", async ({ admin, visiteur }) => {
    const { data, error } = await admin.from("emails_preferences").insert({ email: EMAIL_CLIENT }).select("jeton").single();
    expect(error).toBeNull();

    await visiteur.goto(`/emails?jeton=${data!.jeton}`);
    await expect(visiteur.getByRole("heading", { name: "Choisissez ce que vous recevez" })).toBeVisible();
    await expect(visiteur.getByText("e•••@prestia.test")).toBeVisible();

    await visiteur.getByRole("switch", { name: "Rappels" }).click();
    await visiteur.getByRole("button", { name: "Enregistrer mes choix" }).click();
    await expect(visiteur.getByText("Vos choix sont enregistrés.")).toBeVisible();
    await expect
      .poll(async () => (await admin.from("emails_preferences").select("choix").eq("email", EMAIL_CLIENT).single()).data?.choix)
      .toEqual({ client_rappel: false });

    await visiteur.getByRole("button", { name: "Ne plus recevoir aucun e-mail" }).click();
    await expect(visiteur.getByText("C'est fait : vous ne recevrez plus d'e-mail de Prestia.")).toBeVisible();
    await expect
      .poll(async () => (await admin.from("emails_preferences").select("choix").eq("email", EMAIL_CLIENT).single()).data?.choix)
      .toMatchObject({ tous: false });

    await visiteur.goto("/emails?jeton=00000000-0000-4000-8000-000000000000");
    await expect(visiteur.getByText("Ce lien n'est plus valable")).toBeVisible();
  });

  test("le pro demande son programme du lendemain depuis ses réglages", async ({ connecter, admin }) => {
    const pro = await connecter("pro");
    await pro.goto("/espace/agenda");
    await pro.getByRole("button", { name: /^Notifications/ }).filter({ visible: true }).first().click();
    await pro.getByRole("button", { name: "Régler mes notifications" }).click();
    const programme = pro.getByRole("switch", { name: "Programme du lendemain" });
    await expect(programme).toHaveAttribute("aria-checked", "false");
    await programme.click();
    await pro.getByRole("button", { name: "Enregistrer" }).click();
    await expect
      .poll(async () => (await admin.from("emails_preferences").select("choix").eq("email", COMPTES.pro.email).maybeSingle()).data?.choix)
      .toMatchObject({ pro_demain: true });
  });
});
