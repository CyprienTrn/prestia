import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EquipePage } from "@/pages/espace/EquipePage";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { connecter } from "@/tests/outils/authFactice";
import { rendre } from "@/tests/outils/rendu";
import { echec, ok, supabaseFactice as sb, type RequeteTable } from "@/tests/outils/supabaseFactice";

vi.mock("@/lib/supabaseService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabaseService")>()),
  getOrCreateMyPro: vi.fn(),
}));

const tousLesJours = (debut: string, fin: string) =>
  Object.fromEntries(Array.from({ length: 7 }, (_, j) => [String(j), { ouvert: true, plages: [{ debut, fin }] }]));

const ligne = (modifs: Record<string, unknown>) => ({
  id: "x",
  prenom: "X",
  nom: "",
  email: null,
  couleur: "#2F7A6B",
  titulaire: false,
  actif: true,
  reservable: true,
  toutes_prestations: true,
  horaires_semaine: null,
  ordre: 1,
  invitation_cle: null,
  invitation_expire_le: null,
  user_id: null,
  rejoint_le: null,
  created_at: "2026-11-01T10:00:00Z",
  collaborateur_prestations: [],
  ...modifs,
});

const CYP = ligne({ id: "cyp", prenom: "Cyp", nom: "Durand", couleur: "#7A2E4D", titulaire: true, ordre: 0 });
const LEA = ligne({ id: "lea", prenom: "Léa", nom: "Bernard", email: "lea@equipe.fr", horaires_semaine: tousLesJours("13:00", "19:00"), user_id: "u-lea", rejoint_le: "2026-11-20T10:00:00Z" });
const MAE = ligne({ id: "mae", prenom: "Maé", ordre: 2, email: "mae@equipe.fr", toutes_prestations: false, collaborateur_prestations: [{ prestation_id: "p-manucure" }] });

let equipe: unknown[];
let formule: "essentiel" | "signature";

/** Lundi de cette semaine, à l'heure dite. */
const cetteSemaine = (jour: number, h: number) => {
  const d = new Date();
  d.setHours(h, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + jour);
  return d.toISOString();
};

beforeEach(() => {
  connecter("pro");
  equipe = [CYP, LEA];
  formule = "essentiel";
  vi.mocked(getOrCreateMyPro).mockResolvedValue({ id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp", joursOuverts: [1, 2, 3, 4, 5], heureOuverture: 9, heureFermeture: 18 } as never);
  sb.repondreRpc("ma_formule", () => ok({ formule, jusqua: null }));
  sb.repondreTable("collaborateurs", (r: RequeteTable) => (r.action === "select" ? ok(r.operations.some((o) => o.methode === "single") ? { id: "nouveau" } : equipe) : ok({ id: "nouveau" })));
  sb.repondreTable("prestations", ok([
    { id: "p-pose", nom: "Pose gel", duree_minutes: 90, prix_centimes: 5500, visible: true, ordre: 0 },
    { id: "p-manucure", nom: "Manucure", duree_minutes: 30, prix_centimes: 2000, visible: true, ordre: 1 },
  ]));
  sb.repondreTable("pros", ok({ horaires_semaine: tousLesJours("09:00", "18:00"), jours_ouverts: [0, 1, 2, 3, 4, 5, 6], heure_ouverture: 9, heure_fermeture: 18 }));
  sb.repondreTable("exceptions_planning", ok([]));
  sb.repondreTable("rendez_vous", ok([]));
});

async function ouvrir() {
  const vue = rendre(<EquipePage />, { route: "/espace/equipe" });
  await screen.findByRole("heading", { name: "Équipe", level: 1 });
  return vue;
}
const membres = () => within(screen.getByRole("list", { name: "Membres de l'équipe" }));

describe("Équipe : liste et limite", () => {
  it("liste l'équipe, titulaire d'abord, avec l'état de chaque accès", async () => {
    await ouvrir();
    const cartes = membres().getAllByRole("button");
    expect(cartes.map((b) => b.getAttribute("aria-label"))).toEqual(["Cyp (vous) : modifier", "Léa Bernard : modifier"]);
    expect(within(cartes[0]).getByText("Titulaire")).toBeInTheDocument();
    expect(within(cartes[0]).getByText("Horaires du salon")).toBeInTheDocument();
    expect(within(cartes[1]).getByText("Compte relié")).toBeInTheDocument();
    expect(within(cartes[1]).getByText("Présent tous les jours, de 13:00 à 19:00.")).toBeInTheDocument();
    expect(screen.getByText("2 personnes sur 3")).toBeInTheDocument();
  });

  it("Essentiel complet : l'ajout est bloqué et Signature est proposée", async () => {
    equipe = [CYP, LEA, MAE];
    await ouvrir();
    expect(screen.getByText("3 personnes sur 3")).toBeInTheDocument();
    expect(screen.getByText(/Votre équipe est complète/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Signature : équipe sans limite" })).toHaveAttribute("href", "/espace/abonnement");
    for (const b of screen.getAllByRole("button", { name: "Ajouter un collaborateur" })) expect(b).toBeDisabled();
  });

  it("retour en Essentiel avec 4 personnes : la dernière est suspendue", async () => {
    equipe = [CYP, LEA, MAE, ligne({ id: "jade", prenom: "Jade", ordre: 3 })];
    await ouvrir();
    expect(within(membres().getByRole("button", { name: /Jade/ })).getByText("Suspendu")).toBeInTheDocument();
    expect(within(membres().getByRole("button", { name: /Maé/ })).queryByText("Suspendu")).not.toBeInTheDocument();
  });

  it("Signature : sans limite", async () => {
    formule = "signature";
    equipe = [CYP, LEA, MAE];
    await ouvrir();
    expect(screen.getByText("3 personnes actives, sans limite")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Ajouter un collaborateur" })[0]).toBeEnabled();
  });

  it("base non migrée : un message précis", async () => {
    sb.repondreTable("collaborateurs", echec('relation "public.collaborateurs" does not exist', "42P01"));
    rendre(<EquipePage />, { route: "/espace/equipe" });
    expect(await screen.findByText(/exécutez la migration de l'équipe/)).toBeInTheDocument();
  });
});

describe("Équipe : fiche d'un collaborateur", () => {
  it("ajoute un collaborateur avec ses horaires et ses prestations", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getAllByRole("button", { name: "Ajouter un collaborateur" })[0]);
    const fiche = within(await screen.findByRole("dialog", { name: "Nouveau collaborateur" }));
    await utilisateur.click(fiche.getByRole("button", { name: "Ajouter à l'équipe" }));
    expect(fiche.getByText("Indiquez son prénom.")).toBeInTheDocument();

    await utilisateur.type(fiche.getByLabelText("Prénom"), "Maé");
    await utilisateur.type(fiche.getByLabelText(/^E-mail/), "MAE@equipe.fr");
    await utilisateur.click(fiche.getByRole("radio", { name: "Horaires propres" }));
    expect(fiche.getAllByRole("switch", { name: /^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)$/i })).toHaveLength(7);
    await utilisateur.click(fiche.getByRole("switch", { name: /^dimanche$/i }));
    await utilisateur.click(fiche.getByRole("switch", { name: "Toutes les prestations" }));
    await utilisateur.click(fiche.getByRole("button", { name: "Ajouter à l'équipe" }));
    expect(fiche.getByText("Choisissez au moins une prestation.")).toBeInTheDocument();
    await utilisateur.click(fiche.getByRole("checkbox", { name: "Manucure" }));
    await utilisateur.click(fiche.getByRole("button", { name: "Ajouter à l'équipe" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const ajout = sb.requetes("collaborateurs").find((r) => r.action === "insert")!;
    expect(ajout.valeurs).toMatchObject({ pro_id: "pro-1", prenom: "Maé", email: "MAE@equipe.fr", actif: true, toutes_prestations: false, ordre: 2 });
    const horaires = (ajout.valeurs as { horaires_semaine: Record<string, { ouvert: boolean }> }).horaires_semaine;
    expect(horaires["0"].ouvert).toBe(false);
    expect(horaires["1"]).toEqual({ ouvert: true, plages: [{ debut: "09:00", fin: "18:00" }] });
    expect(sb.requetes("collaborateur_prestations").find((r) => r.action === "insert")?.valeurs).toEqual([{ collaborateur_id: "nouveau", prestation_id: "p-manucure" }]);
  });

  it("le titulaire modifie sa fiche : ni e-mail, ni activation, ni retrait", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(membres().getByRole("button", { name: /Cyp/ }));
    const fiche = within(await screen.findByRole("dialog", { name: "Cyp (vous)" }));
    expect(fiche.queryByLabelText(/^E-mail/)).not.toBeInTheDocument();
    expect(fiche.queryByRole("switch", { name: "Actif" })).not.toBeInTheDocument();
    expect(fiche.queryByRole("button", { name: "Retirer de l'équipe" })).not.toBeInTheDocument();
    await utilisateur.click(fiche.getByRole("switch", { name: "Réservable en ligne" }));
    await utilisateur.click(fiche.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(sb.requetes("collaborateurs").find((r) => r.action === "update")?.valeurs).toMatchObject({ reservable: false }));
    expect(sb.requetes("collaborateurs").find((r) => r.action === "update")?.filtres).toEqual({ id: "cyp" });
  });

  it("invite un collaborateur par e-mail, ou copie le lien", async () => {
    equipe = [CYP, MAE];
    sb.repondreRpc("inviter_collaborateur", ok({ cle: "abc123", expire_le: "2026-12-16T10:00:00Z" }));
    const ecrire = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    const { utilisateur } = await ouvrir();
    await utilisateur.click(membres().getByRole("button", { name: /Maé/ }));
    const fiche = within(await screen.findByRole("dialog"));
    await utilisateur.click(fiche.getByRole("button", { name: "Envoyer l'invitation" }));
    expect(await fiche.findByText("Invitation envoyée à mae@equipe.fr.")).toBeInTheDocument();
    expect(sb.appelsRpc("inviter_collaborateur")[0].params).toEqual({ p_collaborateur_id: "mae", p_envoyer: true });

    await utilisateur.click(fiche.getByRole("button", { name: "Copier le lien" }));
    expect(await fiche.findByText("Lien copié. Il est valable 14 jours.")).toBeInTheDocument();
    expect(ecrire).toHaveBeenCalledWith(`${window.location.origin}/rejoindre/abc123`);
  });

  it("sans e-mail, pas d'invitation possible", async () => {
    equipe = [CYP, ligne({ id: "jade", prenom: "Jade" })];
    const { utilisateur } = await ouvrir();
    await utilisateur.click(membres().getByRole("button", { name: /Jade/ }));
    const fiche = within(await screen.findByRole("dialog"));
    expect(fiche.getByText("Ajoutez son adresse e-mail pour l'inviter.")).toBeInTheDocument();
    expect(fiche.queryByRole("button", { name: "Envoyer l'invitation" })).not.toBeInTheDocument();
  });

  it("ajoute des congés à un collaborateur", async () => {
    sb.repondreTable("exceptions_planning", (r: RequeteTable) =>
      r.action === "insert"
        ? ok({ id: "e1", type: "conges", date_debut: "2026-12-24", date_fin: "2026-12-26", heure_debut: null, heure_fin: null, motif: "", collaborateur_id: "lea" })
        : ok([]),
    );
    const { utilisateur } = await ouvrir();
    await utilisateur.click(membres().getByRole("button", { name: /Léa/ }));
    const fiche = within(await screen.findByRole("dialog"));
    expect(fiche.getByText("Compte relié le 20 nov. 2026. Léa voit son agenda et ses clients.")).toBeInTheDocument();
    await utilisateur.click(fiche.getByRole("button", { name: "Ajouter une absence" }));
    await utilisateur.clear(fiche.getByLabelText("Du"));
    await utilisateur.type(fiche.getByLabelText("Du"), "2026-12-24");
    await utilisateur.clear(fiche.getByLabelText("Au"));
    await utilisateur.type(fiche.getByLabelText("Au"), "2026-12-26");
    await utilisateur.click(fiche.getByRole("button", { name: "Ajouter l'absence" }));
    await waitFor(() =>
      expect(sb.requetes("exceptions_planning").find((r) => r.action === "insert")?.valeurs).toMatchObject({
        pro_id: "pro-1",
        collaborateur_id: "lea",
        type: "conges",
        date_debut: "2026-12-24",
        date_fin: "2026-12-26",
      }),
    );
  });

  it("retire un collaborateur après confirmation", async () => {
    sb.repondreRpc("retirer_collaborateur", ok(2));
    const { utilisateur } = await ouvrir();
    await utilisateur.click(membres().getByRole("button", { name: /Léa/ }));
    const fiche = within(await screen.findByRole("dialog"));
    await utilisateur.click(fiche.getByRole("button", { name: "Retirer de l'équipe" }));
    expect(fiche.getByText(/Ses rendez-vous à venir vous reviennent/)).toBeInTheDocument();
    await utilisateur.click(fiche.getByRole("button", { name: "Retirer Léa" }));
    await waitFor(() => expect(sb.appelsRpc("retirer_collaborateur")[0].params).toEqual({ p_collaborateur_id: "lea" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("Équipe : planning de la semaine", () => {
  it("chaque rendez-vous indique sa personne ; on le confie à une autre, en confirmant si elle est prise", async () => {
    sb.repondreTable("rendez_vous", ok([
      { id: "r1", debut: cetteSemaine(2, 10), fin: cetteSemaine(2, 11), cliente_nom: "Inès Petit", prestation_nom: "Pose gel", collaborateur_id: "cyp", statut: "confirme" },
      { id: "r2", debut: cetteSemaine(2, 14), fin: cetteSemaine(2, 15), cliente_nom: "Zoé", prestation_nom: "Manucure", collaborateur_id: "lea", statut: "annule" },
    ]));
    let tentatives = 0;
    sb.repondreRpc("rdv_attribuer", () => (tentatives++ === 0 ? echec("creneau_indisponible", "P0001") : ok(null)));
    const { utilisateur } = await ouvrir();
    const legende = within(screen.getByRole("list", { name: "Rendez-vous de la semaine par personne" }));
    await waitFor(() => expect(legende.getByText("Cyp").parentElement).toHaveTextContent("1 rendez-vous"));
    expect(screen.queryByText("Zoé")).not.toBeInTheDocument();

    const choix = await screen.findByRole("combobox", { name: "Confié à" });
    expect(choix).toHaveValue("cyp");
    await utilisateur.selectOptions(choix, "lea");
    expect(await screen.findByText("Léa a déjà un rendez-vous à ce moment-là.")).toBeInTheDocument();
    await utilisateur.click(screen.getByRole("button", { name: "Confier quand même" }));
    await waitFor(() => expect(sb.appelsRpc("rdv_attribuer")[1].params).toEqual({ p_rendez_vous_id: "r1", p_collaborateur_id: "lea", p_forcer: true }));
    await waitFor(() => expect(screen.queryByText("Léa a déjà un rendez-vous à ce moment-là.")).not.toBeInTheDocument());
  });

  it("change de semaine", async () => {
    const { utilisateur } = await ouvrir();
    await screen.findByText("Aucun rendez-vous cette semaine.");
    const avant = sb.requetes("rendez_vous").length;
    await utilisateur.click(screen.getByRole("button", { name: "Semaine suivante" }));
    await waitFor(() => expect(sb.requetes("rendez_vous").length).toBeGreaterThan(avant));
  });
});
