import type { SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "./outils/fixtures";
import { COMPTES, SCHEMA, type Donnees } from "./outils/donnees";

/**
 * Équipe : le pro ajoute un collaborateur et l'invite ; le collaborateur relie son compte (client2),
 * un visiteur réserve avec lui, et il retrouve le rendez-vous dans son agenda.
 * Ces tests changent l'équipe du pro de test : ils s'enchaînent, sans parallélisme.
 */
test.describe.configure({ mode: "serial" });

const EMAIL_CLIENT = "equipe.e2e@prestia.test";

async function remettreAZero(admin: SupabaseClient, donnees: Donnees) {
  await admin.from(SCHEMA.rendezVous).delete().eq(SCHEMA.colonnesRdv.email, EMAIL_CLIENT);
  await admin.from("exceptions_planning").delete().eq("pro_id", donnees.pro.id).not("collaborateur_id", "is", null);
  await admin.from("collaborateurs").delete().eq("pro_id", donnees.pro.id).eq("titulaire", false);
  await admin.from("emails").delete().eq("type", "equipe_invitation");
  await admin.from("abonnements").delete().eq("pro_id", donnees.pro.id);
}

test.beforeAll(async ({ admin, donnees }) => remettreAZero(admin, donnees));
test.afterAll(async ({ admin, donnees }) => remettreAZero(admin, donnees));

test.describe("Équipe", () => {
  test("le pro ajoute un collaborateur et l'invite par e-mail", async ({ connecter, admin, donnees }) => {
    const pro = await connecter("pro");
    await pro.goto("/espace/equipe");
    await expect(pro.getByRole("heading", { name: "Équipe", level: 1 })).toBeVisible();
    await expect(pro.getByText("1 personne sur 3")).toBeVisible();

    await pro.getByRole("button", { name: "Ajouter un collaborateur" }).first().click();
    const fiche = pro.getByRole("dialog", { name: "Nouveau collaborateur" });
    await fiche.getByLabel("Prénom").fill("Zoé");
    await fiche.getByLabel(/^E-mail/).fill(COMPTES.client2.email);
    await fiche.getByRole("button", { name: "Ajouter à l'équipe" }).click();
    await expect(fiche).toBeHidden();
    await expect(pro.getByText("2 personnes sur 3")).toBeVisible();

    await pro.getByRole("list", { name: "Membres de l'équipe" }).getByRole("button", { name: /Zoé/ }).click();
    await pro.getByRole("dialog").getByRole("button", { name: "Envoyer l'invitation" }).click();
    await expect(pro.getByRole("dialog").getByText(`Invitation envoyée à ${COMPTES.client2.email}.`)).toBeVisible();

    const { data: email } = await admin.from("emails").select("destinataire, donnees").eq("type", "equipe_invitation").single();
    expect(email?.destinataire).toBe(COMPTES.client2.email);
  });

  test("le collaborateur relie son compte avec le lien reçu", async ({ connecter, admin, donnees }) => {
    const { data } = await admin.from("collaborateurs").select("invitation_cle").eq("pro_id", donnees.pro.id).eq("prenom", "Zoé").single();
    const zoe = await connecter("client2");
    await zoe.goto(`/rejoindre/${data!.invitation_cle}`);
    await expect(zoe.getByRole("heading", { name: /Rejoignez l'équipe de/ })).toBeVisible();
    await zoe.getByRole("button", { name: "Rejoindre l'équipe" }).click();
    await expect(zoe).toHaveURL(/\/collaborateur$/);
    await expect(zoe.getByRole("heading", { name: "Bonjour Zoé" })).toBeVisible();
    await expect(zoe.getByText("Aucun rendez-vous cette semaine.").or(zoe.getByRole("heading", { level: 3 }).first())).toBeVisible();
  });

  test("un visiteur réserve avec Zoé, qui retrouve le rendez-vous et la fiche du client", async ({ connecter, visiteur, donnees }) => {
    await visiteur.goto(`/pros/${donnees.pro.slug}/reserver?prestation=${donnees.prestations.pose}`);
    await expect(visiteur.getByRole("heading", { name: "Avec qui ?" })).toBeVisible();
    await visiteur.getByRole("radiogroup", { name: "Avec qui" }).getByRole("radio", { name: /Zoé/ }).click();
    await expect(visiteur).toHaveURL(/avec=/);
    await visiteur.getByRole("group", { name: /Créneaux du/ }).first().getByRole("button").first().click();
    await visiteur.getByRole("button", { name: "Continuer" }).first().click();
    await visiteur.getByLabel("Prénom").fill("Inès");
    await visiteur.getByLabel("Nom", { exact: true }).fill("Équipe");
    await visiteur.getByLabel("E-mail").fill(EMAIL_CLIENT);
    await visiteur.getByLabel("Téléphone").fill("06 12 34 56 78");
    await visiteur.getByRole("button", { name: "Confirmer le rendez-vous" }).first().click();
    await expect(visiteur.getByRole("status")).toContainText("avec Zoé");

    const zoe = await connecter("client2");
    await zoe.goto("/collaborateur");
    // Le rendez-vous peut tomber la semaine suivante : on avance jusqu'à le trouver.
    for (let i = 0; i < 9 && !(await zoe.getByRole("link", { name: "Inès Équipe" }).isVisible()); i++) {
      await zoe.getByRole("button", { name: "Semaine suivante" }).click();
    }
    await zoe.getByRole("link", { name: "Inès Équipe" }).click();
    await expect(zoe.getByRole("heading", { name: "Inès Équipe" })).toBeVisible();
    await expect(zoe.getByRole("region", { name: "Vos rendez-vous avec ce client" })).toContainText("Pose complète gel");
  });

  test("le menu du compte mène à l'espace équipe", async ({ connecter }) => {
    const zoe = await connecter("client2");
    await zoe.goto("/");
    await zoe.getByRole("button", { name: /^Ouvrir les actions du compte/ }).first().click();
    await zoe.getByRole("menuitem", { name: /Mon espace équipe/ }).click();
    await expect(zoe).toHaveURL(/\/collaborateur$/);
  });

  test("formule Essentiel : trois personnes au plus ; Signature : sans limite", async ({ connecter, admin, donnees }) => {
    await admin.from("collaborateurs").insert({ pro_id: donnees.pro.id, prenom: "Jade", ordre: 5 });
    const pro = await connecter("pro");
    await pro.goto("/espace/equipe");
    await expect(pro.getByText("3 personnes sur 3")).toBeVisible();
    await expect(pro.getByRole("button", { name: "Ajouter un collaborateur" }).first()).toBeDisabled();

    await admin.from("abonnements").upsert({ pro_id: donnees.pro.id, formule: "signature", jusqua: null });
    await pro.reload();
    await expect(pro.getByText("3 personnes actives, sans limite")).toBeVisible();
    await expect(pro.getByRole("button", { name: "Ajouter un collaborateur" }).first()).toBeEnabled();
  });
});
