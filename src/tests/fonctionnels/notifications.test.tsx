import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Cloche } from "@/components/notifications/Cloche";
import { connecter } from "@/tests/outils/authFactice";
import { ligneNotification } from "@/tests/outils/fabriques";
import { rendre } from "@/tests/outils/rendu";
import { ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

function notifications(...lignes: Array<Record<string, unknown>>) {
  sb.repondreRpc("mes_notifications", ok(lignes));
}

const boutonCloche = () => screen.getByRole("button", { name: /^Notifications/ });

describe("Cloche des notifications", () => {
  it("n'apparaît pas sans session", () => {
    rendre(<Cloche />);
    expect(screen.queryByRole("button", { name: /Notifications/ })).not.toBeInTheDocument();
  });

  it("la pastille ne compte que les notifications importantes non lues", async () => {
    connecter("pro");
    notifications(
      ligneNotification({ titre: "Nouvelle réservation" }),
      ligneNotification({ type: "pro_annulation", titre: "Rendez-vous annulé" }),
      ligneNotification({ type: "pro_message", niveau: "discret", titre: "Nouveau message de Léa" }),
      ligneNotification({ titre: "Ancienne réservation", lu_at: new Date().toISOString() }),
    );
    rendre(<Cloche />);
    await waitFor(() => expect(boutonCloche()).toHaveAccessibleName("Notifications, 2 importantes non lues"));
    expect(boutonCloche()).toHaveTextContent("2");
  });

  it("au-delà de 9, la pastille affiche 9+", async () => {
    connecter("pro");
    notifications(...Array.from({ length: 12 }, () => ligneNotification()));
    rendre(<Cloche />);
    await waitFor(() => expect(boutonCloche()).toHaveTextContent("9+"));
  });

  it("sépare les nouvelles des déjà lues, et filtre les non lues", async () => {
    connecter("pro");
    notifications(
      ligneNotification({ titre: "Nouvelle réservation" }),
      ligneNotification({ type: "pro_message", niveau: "discret", titre: "Nouveau message de Léa" }),
      ligneNotification({ titre: "Réservation de lundi", lu_at: new Date().toISOString() }),
    );
    const { utilisateur } = rendre(<Cloche />);
    await waitFor(() => expect(boutonCloche()).toHaveAccessibleName(/1 importante/));
    await utilisateur.click(boutonCloche());

    const panneau = screen.getByRole("dialog", { name: "Notifications" });
    expect(within(panneau).getByText("Nouvelles")).toBeInTheDocument();
    expect(within(panneau).getByText("Déjà lues")).toBeInTheDocument();
    expect(within(panneau).getByText("Réservation de lundi")).toBeInTheDocument();
    expect(within(panneau).getByLabelText("Importante, non lue")).toBeInTheDocument();
    expect(within(panneau).getByLabelText("Non lue")).toBeInTheDocument();

    const filtres = within(panneau).getByRole("group", { name: "Filtrer" });
    const nonLues = within(filtres).getAllByRole("button").find((b) => /non lue/i.test(b.textContent ?? ""))!;
    await utilisateur.click(nonLues);
    expect(nonLues).toHaveAttribute("aria-pressed", "true");
    expect(within(panneau).queryByText("Réservation de lundi")).not.toBeInTheDocument();
    expect(within(panneau).getByText("Nouvelle réservation")).toBeInTheDocument();
  });

  it("ouvrir une notification la marque comme lue et suit son lien", async () => {
    connecter("pro");
    const n = ligneNotification({ titre: "Nouvelle réservation", lien: "/espace/agenda" });
    notifications(n);
    const { utilisateur, adresse } = rendre(<Cloche />, { route: "/" });
    await waitFor(() => expect(boutonCloche()).toHaveAccessibleName(/1 importante/));
    await utilisateur.click(boutonCloche());
    await utilisateur.click(screen.getByText("Nouvelle réservation"));

    expect(adresse()).toBe("/espace/agenda");
    expect(sb.appelsRpc("notifications_marquer_lues")[0].params).toEqual({ p_ids: [n.id] });
    expect(boutonCloche()).toHaveAccessibleName("Notifications");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("tout marquer comme lu éteint la pastille sans attendre le serveur", async () => {
    connecter("pro");
    notifications(ligneNotification(), ligneNotification());
    const { utilisateur } = rendre(<Cloche />);
    await waitFor(() => expect(boutonCloche()).toHaveAccessibleName(/2 importantes/));
    await utilisateur.click(boutonCloche());
    await utilisateur.click(screen.getByRole("button", { name: /Tout (marquer comme )?lu/ }));
    expect(boutonCloche()).toHaveAccessibleName("Notifications");
    expect(sb.appelsRpc("notifications_marquer_lues")[0].params).toEqual({ p_ids: null });
  });

  it("masquer retire la notification de la liste", async () => {
    connecter("pro");
    const n = ligneNotification({ titre: "Rendez-vous annulé" });
    notifications(n);
    const { utilisateur } = rendre(<Cloche />);
    await waitFor(() => expect(boutonCloche()).toHaveAccessibleName(/1 importante/));
    await utilisateur.click(boutonCloche());
    await utilisateur.click(screen.getByRole("button", { name: "Masquer « Rendez-vous annulé »" }));
    expect(screen.queryByText("Rendez-vous annulé")).not.toBeInTheDocument();
    expect(sb.appelsRpc("notification_masquer")[0].params).toEqual({ p_id: n.id });
    expect(screen.getByText("Vous êtes à jour")).toBeInTheDocument();
  });

  it("se met à jour en temps réel quand une notification arrive", async () => {
    connecter("pro");
    let lignes = [ligneNotification({ lu_at: new Date().toISOString() })];
    sb.repondreRpc("mes_notifications", () => ok(lignes));
    rendre(<Cloche />);
    await waitFor(() => expect(sb.appelsRpc("mes_notifications").length).toBeGreaterThan(0));
    expect(boutonCloche()).toHaveAccessibleName("Notifications");

    lignes = [ligneNotification({ titre: "Nouvelle réservation" }), ...lignes];
    sb.emettre("notifications");
    await waitFor(() => expect(boutonCloche()).toHaveAccessibleName("Notifications, 1 importante non lue"));
    // L'abonnement ne concerne que les notifications de l'utilisateur connecté.
    const canal = sb.canaux.find((c) => c.nom.startsWith("notifications:"));
    expect(canal?.nom).toBe("notifications:a97564a4-27b6-4466-bf98-1c3379656575");
  });

  it("propose de réessayer si le chargement échoue", async () => {
    connecter("client");
    let essais = 0;
    sb.repondreRpc("mes_notifications", () => (++essais === 1 ? { data: null, error: { message: "Failed to fetch" } } : ok([])));
    const { utilisateur } = rendre(<Cloche />);
    await utilisateur.click(boutonCloche());
    await screen.findByText("Les notifications n'ont pas pu être chargées.");
    await utilisateur.click(screen.getByRole("button", { name: /Réessayer/i }));
    await screen.findByText("Vous êtes à jour");
  });
});

describe("Réglages des notifications", () => {
  async function ouvrirReglages() {
    const vue = rendre(<Cloche />);
    await vue.utilisateur.click(boutonCloche());
    await vue.utilisateur.click(screen.getByRole("button", { name: "Régler mes notifications" }));
    await screen.findByText("Mes notifications");
    return vue;
  }

  it("un pro règle son activité ; ses réservations chez d'autres sont repliées", async () => {
    connecter("pro");
    notifications();
    sb.repondreTable("notification_preferences", ok(null));
    const { utilisateur } = await ouvrirReglages();

    expect(screen.getByText("Votre activité")).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Nouvelles réservations" })).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Rappels" })).not.toBeInTheDocument();
    await utilisateur.click(screen.getByRole("button", { name: /Quand vous réservez chez un autre/ }));
    expect(screen.getByRole("radiogroup", { name: "Rappels" })).toBeInTheDocument();
  });

  it("les valeurs par défaut sont cochées, et un choix est enregistré", async () => {
    connecter("pro");
    notifications();
    sb.repondreTable("notification_preferences", (r) => (r.action === "select" ? ok({ reglages: { pro_message: "off" } }) : ok(null)));
    const { utilisateur } = await ouvrirReglages();

    const reservations = await screen.findByRole("radiogroup", { name: "Nouvelles réservations" });
    expect(within(reservations).getByRole("radio", { name: "Important" })).toHaveAttribute("aria-checked", "true");
    const messages = screen.getByRole("radiogroup", { name: "Nouveaux messages" });
    await waitFor(() => expect(within(messages).getByRole("radio", { name: "Jamais" })).toHaveAttribute("aria-checked", "true"));

    await utilisateur.click(within(reservations).getByRole("radio", { name: "Discret" }));
    await utilisateur.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(screen.queryByText("Mes notifications")).not.toBeInTheDocument());
    const ecriture = sb.requetes("notification_preferences").find((r) => r.action === "upsert");
    expect(ecriture?.valeurs).toMatchObject({
      user_id: "a97564a4-27b6-4466-bf98-1c3379656575",
      reglages: { pro_message: "off", pro_reservation: "discret" },
    });
  });

  it("« Valeurs par défaut » efface les choix", async () => {
    connecter("client");
    notifications();
    sb.repondreTable("notification_preferences", (r) => (r.action === "select" ? ok({ reglages: { client_rappel: "off" } }) : ok(null)));
    const { utilisateur } = await ouvrirReglages();
    const rappels = await screen.findByRole("radiogroup", { name: "Rappels" });
    await waitFor(() => expect(within(rappels).getByRole("radio", { name: "Jamais" })).toHaveAttribute("aria-checked", "true"));
    await utilisateur.click(screen.getByRole("button", { name: "Valeurs par défaut" }));
    expect(within(rappels).getByRole("radio", { name: "Important" })).toHaveAttribute("aria-checked", "true");
    // Un client n'a pas de section « Votre activité ».
    expect(screen.queryByText("Votre activité")).not.toBeInTheDocument();
  });

  it("affiche l'erreur si l'enregistrement échoue", async () => {
    connecter("client");
    notifications();
    sb.repondreTable("notification_preferences", (r) =>
      r.action === "select" ? ok(null) : { data: null, error: { message: "Failed to fetch" } },
    );
    const { utilisateur } = await ouvrirReglages();
    await screen.findByRole("radiogroup", { name: "Rappels" });
    await utilisateur.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/connexion a échoué/);
    expect(screen.getByText("Mes notifications")).toBeInTheDocument();
  });
});
