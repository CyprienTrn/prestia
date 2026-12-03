import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HorairesPage } from "@/pages/espace/HorairesPage";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { connecter } from "@/tests/outils/authFactice";
import { rendre } from "@/tests/outils/rendu";
import { echec, ok, supabaseFactice as sb, type RequeteTable } from "@/tests/outils/supabaseFactice";

vi.mock("@/lib/supabaseService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabaseService")>()),
  getOrCreateMyPro: vi.fn(),
}));

type JsonSemaine = Record<string, { ouvert: boolean; plages: Array<{ debut: string; fin: string }> }>;

/** Du mardi au samedi, 9 h – 19 h. */
function semaineType(modifs: Partial<JsonSemaine> = {}): JsonSemaine {
  const json: JsonSemaine = {};
  for (let j = 0; j < 7; j++) json[String(j)] = { ouvert: j >= 2 && j <= 6, plages: [{ debut: "09:00", fin: "19:00" }] };
  return { ...json, ...modifs } as JsonSemaine;
}

let enBase: JsonSemaine;
let erreurEcriture: ReturnType<typeof echec> | null;

beforeEach(() => {
  connecter("pro");
  enBase = semaineType();
  erreurEcriture = null;
  vi.mocked(getOrCreateMyPro).mockResolvedValue({
    id: "pro-1",
    nom: "Atelier Cyp",
    slug: "atelier-cyp",
    teinte: "#7A2E4D",
    joursOuverts: [2, 3, 4, 5, 6],
    heureOuverture: 9,
    heureFermeture: 19,
  } as never);
  sb.repondreTable("pros", (r: RequeteTable) => {
    if (r.action === "update") {
      if (erreurEcriture) return erreurEcriture;
      enBase = (r.valeurs as { horaires_semaine: JsonSemaine }).horaires_semaine;
      return ok(null);
    }
    return ok({ horaires_semaine: enBase, jours_ouverts: [2, 3, 4, 5, 6], heure_ouverture: 9, heure_fermeture: 19 });
  });
  sb.repondreTable("exceptions_planning", ok([]));
  sb.repondreTable("rendez_vous", ok([]));
  sb.repondreRpc("mes_notifications", ok([]));
});

const enregistrer = () => screen.getByRole("button", { name: "Enregistrer les horaires" });
const derniereEcriture = () => sb.requetes("pros").filter((r) => r.action === "update").at(-1)?.valeurs as Record<string, unknown> | undefined;

async function ouvrirPage() {
  const vue = rendre(<HorairesPage />, { route: "/espace/horaires" });
  await screen.findByRole("group", { name: "Jours d'ouverture" });
  return vue;
}

describe("Horaires d'ouverture", () => {
  it("affiche les jours ouverts et le résumé de la semaine", async () => {
    await ouvrirPage();
    const jours = screen.getByRole("group", { name: "Jours d'ouverture" });
    expect(within(jours).getByRole("button", { name: "Mardi : ouvert" })).toHaveAttribute("aria-pressed", "true");
    expect(within(jours).getByRole("button", { name: "Lundi : fermé" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getAllByText("Ouvert du mardi au samedi, de 09:00 à 19:00.").length).toBeGreaterThan(0);
    // Rien n'a changé : rien à enregistrer.
    expect(enregistrer()).toBeDisabled();
  });

  it("ouvrir le lundi reprend les horaires des autres jours et s'enregistre", async () => {
    const { utilisateur } = await ouvrirPage();
    await utilisateur.click(screen.getByRole("button", { name: "Lundi : fermé" }));
    expect(screen.getByText("Modifications non enregistrées")).toBeInTheDocument();
    await utilisateur.click(enregistrer());

    expect(await screen.findByText("Horaires enregistrés.")).toBeInTheDocument();
    expect(derniereEcriture()).toMatchObject({
      jours_ouverts: [1, 2, 3, 4, 5, 6],
      heure_ouverture: 9,
      heure_fermeture: 19,
      horaires_semaine: { "1": { ouvert: true, plages: [{ debut: "09:00", fin: "19:00" }] } },
    });
  });

  it("un raccourci règle tous les jours d'un coup", async () => {
    const { utilisateur } = await ouvrirPage();
    await utilisateur.click(within(screen.getByRole("group", { name: "Raccourcis" })).getByRole("button", { name: /Du lundi au vendredi/ }));
    const jours = screen.getByRole("group", { name: "Jours d'ouverture" });
    expect(within(jours).getByRole("button", { name: "Lundi : ouvert" })).toBeInTheDocument();
    expect(within(jours).getByRole("button", { name: "Samedi : fermé" })).toBeInTheDocument();
  });

  it("refuse une semaine sans aucun jour d'ouverture", async () => {
    const { utilisateur } = await ouvrirPage();
    for (const jour of ["Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"]) {
      await utilisateur.click(screen.getByRole("button", { name: `${jour} : ouvert` }));
    }
    expect(screen.getByText("Choisissez au moins un jour d'ouverture.")).toBeInTheDocument();
    expect(enregistrer()).toBeDisabled();
  });

  it("ajoute une pause à midi pour tous les jours", async () => {
    const { utilisateur } = await ouvrirPage();
    await utilisateur.click(screen.getByRole("button", { name: /Ajouter une pause/ }));
    expect(screen.getByRole("combobox", { name: "Tous les jours, début de pause" })).toHaveDisplayValue("12:30");
    expect(screen.getByRole("combobox", { name: "Tous les jours, reprise" })).toHaveDisplayValue("13:30");
    await utilisateur.click(enregistrer());
    await screen.findByText("Horaires enregistrés.");
    expect((derniereEcriture()!.horaires_semaine as JsonSemaine)["3"].plages).toEqual([
      { debut: "09:00", fin: "12:30" },
      { debut: "13:30", fin: "19:00" },
    ]);
  });

  it("des horaires différents selon les jours : le samedi ferme à 16 h", async () => {
    const { utilisateur } = await ouvrirPage();
    await utilisateur.click(screen.getByRole("radio", { name: /Différents selon les jours/ }));
    await utilisateur.selectOptions(screen.getByRole("combobox", { name: "Samedi, fermeture" }), "16:00");
    expect(screen.getAllByText(/Ouvert du mardi au samedi, avec des horaires propres à chaque jour\./).length).toBeGreaterThan(0);
    await utilisateur.click(enregistrer());
    await screen.findByText("Horaires enregistrés.");

    const ecrit = derniereEcriture()!.horaires_semaine as JsonSemaine;
    expect(ecrit["6"].plages).toEqual([{ debut: "09:00", fin: "16:00" }]);
    expect(ecrit["5"].plages).toEqual([{ debut: "09:00", fin: "19:00" }]);
  });

  it("ouvre directement en mode jour par jour quand les horaires diffèrent déjà", async () => {
    enBase = semaineType({ "6": { ouvert: true, plages: [{ debut: "09:00", fin: "16:00" }] } });
    await ouvrirPage();
    expect(screen.getByRole("radio", { name: /Différents selon les jours/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("combobox", { name: "Samedi, fermeture" })).toHaveDisplayValue("16:00");
  });

  it("revenir aux mêmes horaires applique ceux du premier jour ouvert, avec un message", async () => {
    enBase = semaineType({ "6": { ouvert: true, plages: [{ debut: "09:00", fin: "16:00" }] } });
    const { utilisateur } = await ouvrirPage();
    await utilisateur.click(screen.getByRole("radio", { name: /Les mêmes chaque jour/ }));
    expect(screen.getByText("Les horaires du mardi s'appliquent désormais à tous vos jours.")).toBeInTheDocument();
  });

  it("copie les horaires d'un jour sur tous les autres", async () => {
    enBase = semaineType({ "6": { ouvert: true, plages: [{ debut: "10:00", fin: "16:00" }] } });
    const { utilisateur } = await ouvrirPage();
    const samedi = screen.getByRole("combobox", { name: "Samedi, ouverture" }).closest("li")!;
    await utilisateur.click(within(samedi).getByRole("button", { name: /Copier sur tous les jours/ }));
    expect(screen.getByText("Les horaires du samedi ont été copiés sur tous les jours.")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Mardi, ouverture" })).toHaveDisplayValue("10:00");
  });

  it("annuler rétablit les horaires enregistrés", async () => {
    const { utilisateur } = await ouvrirPage();
    await utilisateur.click(screen.getByRole("button", { name: "Lundi : fermé" }));
    await utilisateur.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.getByRole("button", { name: "Lundi : fermé" })).toBeInTheDocument();
    expect(enregistrer()).toBeDisabled();
  });

  it("explique l'échec quand la base n'est pas encore migrée", async () => {
    erreurEcriture = echec("Could not find the 'horaires_semaine' column of 'pros'", "PGRST204");
    const { utilisateur } = await ouvrirPage();
    await utilisateur.click(screen.getByRole("button", { name: "Lundi : fermé" }));
    await utilisateur.click(enregistrer());
    expect(await screen.findByText(/La base n'est pas encore prête pour les horaires par jour/)).toBeInTheDocument();
  });

  it("met à jour la fiche pro partagée avec l'agenda après l'enregistrement", async () => {
    const { utilisateur, queryClient } = await ouvrirPage();
    await utilisateur.click(screen.getByRole("button", { name: "Lundi : fermé" }));
    await utilisateur.click(enregistrer());
    await screen.findByText("Horaires enregistrés.");
    await waitFor(() =>
      expect(queryClient.getQueryData(["my-pro", "a97564a4-27b6-4466-bf98-1c3379656575"])).toMatchObject({ joursOuverts: [1, 2, 3, 4, 5, 6] }),
    );
  });
});
