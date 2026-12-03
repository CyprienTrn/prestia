import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Cloche } from "@/components/notifications/Cloche";
import { PreferencesEmailsPage } from "@/pages/PreferencesEmailsPage";
import { connecter } from "@/tests/outils/authFactice";
import { rendre } from "@/tests/outils/rendu";
import { echec, ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

const JETON = "4f2c7c1e-0000-4000-8000-000000000001";
const interrupteur = (nom: string | RegExp, dans?: HTMLElement) => (dans ? within(dans) : screen).getByRole("switch", { name: nom });

/* ================================================================== */
/* Réglages du compte                                                  */
/* ================================================================== */

describe("Réglages du compte : e-mails", () => {
  async function ouvrirReglages() {
    sb.repondreRpc("mes_notifications", ok([]));
    sb.repondreTable("notification_preferences", ok(null));
    const vue = rendre(<Cloche />);
    await vue.utilisateur.click(screen.getByRole("button", { name: /^Notifications/ }));
    await vue.utilisateur.click(screen.getByRole("button", { name: "Régler mes notifications" }));
    await screen.findByText("Mes notifications");
    return vue;
  }

  it("le pro règle ses e-mails, avec les valeurs par défaut", async () => {
    connecter("pro");
    sb.repondreRpc("emails_mes_preferences", ok({ email: "cyp@atelier.fr", choix: { pro_message: false } }));
    const { utilisateur } = await ouvrirReglages();

    expect(await screen.findByText(/Envoyés à cyp@atelier.fr/)).toBeInTheDocument();
    expect(interrupteur("Réservations en ligne")).toHaveAttribute("aria-checked", "true");
    expect(interrupteur("Programme du lendemain")).toHaveAttribute("aria-checked", "false");
    await waitFor(() => expect(interrupteur("Messages restés non lus")).toHaveAttribute("aria-checked", "false"));
    expect(interrupteur("Confirmer aux clients les rendez-vous que je saisis")).toHaveAttribute("aria-checked", "true");

    await utilisateur.click(interrupteur("Programme du lendemain"));
    await utilisateur.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(screen.queryByText("Mes notifications")).not.toBeInTheDocument());
    expect(sb.appelsRpc("emails_regler_mes_preferences")[0].params).toEqual({ p_choix: { pro_message: false, pro_demain: true } });
  });

  it("le client règle ses rappels ; sans changement, rien n'est réécrit", async () => {
    connecter("client");
    sb.repondreRpc("emails_mes_preferences", ok({ email: "lea@exemple.fr", choix: {} }));
    const { utilisateur } = await ouvrirReglages();
    await screen.findByText(/Envoyés à lea@exemple.fr/);
    expect(screen.queryByRole("switch", { name: "Réservations en ligne" })).not.toBeInTheDocument();
    expect(interrupteur("Rappels")).toHaveAttribute("aria-checked", "true");

    await utilisateur.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(screen.queryByText("Mes notifications")).not.toBeInTheDocument());
    expect(sb.appelsRpc("emails_regler_mes_preferences")).toHaveLength(0);
  });

  it("sans la migration des e-mails, la partie e-mails ne s'affiche pas", async () => {
    connecter("client");
    sb.repondreRpc("emails_mes_preferences", echec("function emails_mes_preferences() does not exist", "42883"));
    await ouvrirReglages();
    await screen.findByRole("radiogroup", { name: "Rappels" });
    expect(screen.queryByText("Par e-mail")).not.toBeInTheDocument();
  });
});

/* ================================================================== */
/* Page « Gérer mes e-mails »                                          */
/* ================================================================== */

describe("Page « Gérer mes e-mails »", () => {
  const ouvrir = (jeton = JETON) => rendre(<PreferencesEmailsPage />, { route: `/emails?jeton=${jeton}`, chemin: "/emails" });

  it("un lien invalide ou inconnu l'annonce", async () => {
    ouvrir("abime");
    expect(await screen.findByText("Ce lien n'est plus valable")).toBeInTheDocument();
    expect(sb.appelsRpc("emails_preferences_par_jeton")).toHaveLength(0);
  });

  it("un client sans compte règle ses e-mails", async () => {
    sb.repondreRpc("emails_preferences_par_jeton", ok({ email: "l•••@exemple.fr", choix: {}, pro: false }));
    sb.repondreRpc("emails_regler_par_jeton", ok({}));
    const { utilisateur } = ouvrir();
    expect(await screen.findByRole("heading", { name: "Choisissez ce que vous recevez" })).toBeInTheDocument();
    expect(screen.getByText("l•••@exemple.fr")).toBeInTheDocument();
    expect(screen.queryByText("Votre activité")).not.toBeInTheDocument();

    await utilisateur.click(interrupteur("Rappels"));
    await utilisateur.click(screen.getByRole("button", { name: "Enregistrer mes choix" }));
    expect(await screen.findByText("Vos choix sont enregistrés.")).toBeInTheDocument();
    expect(sb.appelsRpc("emails_regler_par_jeton")[0].params).toEqual({ p_jeton: JETON, p_choix: { client_rappel: false } });
  });

  it("une adresse de pro voit aussi les e-mails de son activité", async () => {
    sb.repondreRpc("emails_preferences_par_jeton", ok({ email: "c•••@atelier.fr", choix: { pro_demain: true }, pro: true }));
    ouvrir();
    await screen.findByRole("heading", { name: "Votre activité" });
    expect(interrupteur("Programme du lendemain")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("heading", { name: "Quand vous réservez" })).toBeInTheDocument();
  });

  it("« Ne plus recevoir aucun e-mail », puis retour en arrière", async () => {
    sb.repondreRpc("emails_preferences_par_jeton", ok({ email: "l•••@exemple.fr", choix: {}, pro: false }));
    sb.repondreRpc("emails_regler_par_jeton", ok({}));
    const { utilisateur } = ouvrir();
    await utilisateur.click(await screen.findByRole("button", { name: "Ne plus recevoir aucun e-mail" }));
    expect(await screen.findByText("C'est fait : vous ne recevrez plus d'e-mail de Prestia.")).toBeInTheDocument();
    expect(sb.appelsRpc("emails_regler_par_jeton")[0].params).toEqual({ p_jeton: JETON, p_choix: { tous: false } });

    await utilisateur.click(screen.getByRole("button", { name: "Finalement, recevoir à nouveau les e-mails" }));
    expect(await screen.findByText("Vos choix sont enregistrés.")).toBeInTheDocument();
    expect(sb.appelsRpc("emails_regler_par_jeton")[1].params).toEqual({ p_jeton: JETON, p_choix: { tous: true } });
    expect(interrupteur("Rappels")).toHaveAttribute("aria-checked", "true");
  });

  it("affiche l'erreur si l'enregistrement échoue", async () => {
    sb.repondreRpc("emails_preferences_par_jeton", ok({ email: "l•••@exemple.fr", choix: {}, pro: false }));
    sb.repondreRpc("emails_regler_par_jeton", echec("jeton_inconnu", "P0001"));
    const { utilisateur } = ouvrir();
    await utilisateur.click(await screen.findByRole("button", { name: "Enregistrer mes choix" }));
    expect(await screen.findByText(/Ce lien n'est plus valable/)).toBeInTheDocument();
  });
});
