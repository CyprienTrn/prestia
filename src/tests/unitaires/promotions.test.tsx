import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BookingFlow } from "@/components/booking/BookingFlow";
import { ProCard } from "@/components/marketplace/ProCard";
import { dateSaisie } from "@/lib/promotions";
import { promotionsPubliques } from "@/lib/promotionsService";
import { getOrCreateMyPro, getPro } from "@/lib/supabaseService";
import type { Pro } from "@/lib/types";
import { PrestationsPage } from "@/pages/espace/PrestationsPage";
import { PagePublique } from "@/pages/public/PagePublique";
import { connecter } from "@/tests/outils/authFactice";
import { donneesPagePublique } from "@/tests/outils/pagePubliqueFactice";
import { rendre } from "@/tests/outils/rendu";
import { echec, ok, supabaseFactice as sb, type RequeteTable } from "@/tests/outils/supabaseFactice";

vi.mock("@/lib/supabaseService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabaseService")>()),
  getOrCreateMyPro: vi.fn(),
}));

const jour = (decalage: number) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + decalage);
  return d;
};
const iso = (decalage: number) => jour(decalage).toISOString();

const prestationLigne = (id: string, nom: string, prix: number, modif: Record<string, unknown> = {}) => ({
  id,
  categorie: "Gel",
  nom,
  description: "",
  duree_minutes: 60,
  prix_centimes: prix,
  pause_minutes: 0,
  visible: true,
  ordre: 0,
  options: [],
  acompte_type: "aucun",
  acompte_valeur: 0,
  relance_semaines: null,
  ...modif,
});

/* ================================================================== */
/* Espace pro                                                          */
/* ================================================================== */

type LignePromo = Record<string, unknown> & { id: string };
let promos: LignePromo[];

function tablePromotions(r: RequeteTable) {
  if (r.action === "insert") {
    const ligne = { id: `promo-${promos.length + 1}`, arretee_at: null, created_at: new Date().toISOString(), ...(r.valeurs as object) } as LignePromo;
    promos = [ligne, ...promos];
    return ok(ligne);
  }
  if (r.action === "update") {
    promos = promos.map((p) => (p.id === r.filtres.id ? { ...p, ...(r.valeurs as object) } : p));
    return ok(promos.find((p) => p.id === r.filtres.id) ?? null);
  }
  if (r.action === "delete") {
    promos = promos.filter((p) => p.id !== r.filtres.id);
    return ok(null);
  }
  return ok(promos);
}

const promoEnCours = (modif: Partial<LignePromo> = {}): LignePromo => ({
  id: "noel",
  motif: "Noël",
  type: "pourcentage",
  valeur: 20,
  toutes_prestations: true,
  prestations: [],
  debut: iso(-2),
  fin: iso(8),
  arretee_at: null,
  created_at: iso(-3),
  ...modif,
});

async function ouvrirEspace() {
  const vue = rendre(<PrestationsPage />, { route: "/espace/prestations" });
  await screen.findByRole("heading", { name: "Prestations", level: 1 });
  return vue;
}

const ongletPromotions = () => screen.getByRole("tab", { name: /Promotions/ });

describe("Promotions : espace pro", () => {
  beforeEach(() => {
    connecter("pro");
    promos = [];
    vi.mocked(getOrCreateMyPro).mockResolvedValue({ id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp" } as never);
    sb.repondreTable("prestations", ok([prestationLigne("pose", "Pose complète gel", 5500), prestationLigne("manucure", "Manucure", 2000, { categorie: "Manucure" })]));
    sb.repondreTable("categories_prestations", ok([]));
    sb.repondreTable("options_prestations", ok([]));
    sb.repondreTable("promotions", tablePromotions);
  });

  it("sans promotion : onglet à 0 et invitation à en créer une", async () => {
    const { utilisateur } = await ouvrirEspace();
    expect(ongletPromotions()).toHaveTextContent("0");
    await utilisateur.click(ongletPromotions());
    expect(screen.getByRole("heading", { name: "Aucune promotion pour le moment" })).toBeInTheDocument();
    // Le bouton « Ajouter une prestation » laisse la place à celui de l'onglet.
    expect(screen.queryByRole("button", { name: "Ajouter une prestation" })).not.toBeInTheDocument();
  });

  it("crée une promotion de Noël sur deux prestations, avec l'aperçu du prix", async () => {
    const { utilisateur } = await ouvrirEspace();
    await utilisateur.click(ongletPromotions());
    await utilisateur.click(screen.getByRole("button", { name: "Créer une promotion" }));
    const panneau = within(screen.getByRole("dialog"));

    await utilisateur.click(panneau.getByRole("button", { name: "Noël" }));
    expect(panneau.getByLabelText("Motif")).toHaveValue("Noël");
    await utilisateur.type(panneau.getByLabelText("Pourcentage de réduction"), "20");
    await utilisateur.click(panneau.getByRole("switch", { name: /Toute la carte/ }));
    await utilisateur.click(panneau.getByRole("checkbox", { name: /Pose complète gel/ }));
    expect(panneau.getByRole("checkbox", { name: /Pose complète gel/ })).toHaveTextContent("");
    expect(within(panneau.getByRole("region", { name: "Aperçu sur votre page" })).getByText("44 €")).toBeInTheDocument();

    await utilisateur.click(panneau.getByRole("button", { name: "Créer la promotion" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const ecriture = sb.requetes("promotions").find((r) => r.action === "insert")!;
    expect(ecriture.valeurs).toMatchObject({ pro_id: "pro-1", motif: "Noël", type: "pourcentage", valeur: 20, toutes_prestations: false, prestations: ["pose"] });
    const valeurs = ecriture.valeurs as { debut: string; fin: string };
    expect(new Date(valeurs.debut).getTime()).toBeLessThanOrEqual(Date.now());
    expect(valeurs.fin).toBe(iso(7));

    const carte = await screen.findByRole("listitem", { name: "Promotion Noël" });
    expect(within(carte).getByText("En cours")).toBeInTheDocument();
    expect(within(carte).getByText("Pose complète gel")).toBeInTheDocument();
    expect(ongletPromotions()).toHaveTextContent("1");
  });

  it("refuse une saisie incomplète ou un montant qui rendrait une prestation gratuite", async () => {
    const { utilisateur } = await ouvrirEspace();
    await utilisateur.click(ongletPromotions());
    await utilisateur.click(screen.getByRole("button", { name: "Créer une promotion" }));
    const panneau = within(screen.getByRole("dialog"));
    await utilisateur.click(panneau.getByRole("button", { name: "Créer la promotion" }));
    expect(panneau.getByText("Indiquez le motif, par exemple Noël.")).toBeInTheDocument();
    expect(panneau.getByText("Vérifiez les champs signalés.")).toBeInTheDocument();

    await utilisateur.type(panneau.getByLabelText("Motif"), "Lancement");
    await utilisateur.click(panneau.getByRole("radio", { name: "Montant en euros" }));
    await utilisateur.type(panneau.getByLabelText("Montant retiré"), "25");
    expect(panneau.getByText(/rendrait « Manucure » gratuite/)).toBeInTheDocument();
    expect(sb.requetes("promotions").some((r) => r.action === "insert")).toBe(false);
  });

  it("programme une promotion sans date de fin", async () => {
    const { utilisateur } = await ouvrirEspace();
    await utilisateur.click(ongletPromotions());
    await utilisateur.click(screen.getByRole("button", { name: "Créer une promotion" }));
    const panneau = within(screen.getByRole("dialog"));
    await utilisateur.click(panneau.getByRole("button", { name: "Offre de lancement" }));
    await utilisateur.type(panneau.getByLabelText("Pourcentage de réduction"), "15");
    const debut = panneau.getByLabelText("Premier jour");
    await utilisateur.clear(debut);
    await utilisateur.type(debut, dateSaisie(jour(3)));
    await utilisateur.click(panneau.getByRole("switch", { name: /Sans date de fin/ }));
    expect(panneau.queryByLabelText("Dernier jour")).not.toBeInTheDocument();
    await utilisateur.click(panneau.getByRole("button", { name: "Créer la promotion" }));

    const carte = await screen.findByRole("listitem", { name: "Promotion Offre de lancement" });
    expect(within(carte).getByText("Programmée")).toBeInTheDocument();
    expect(within(carte).getByText(/sans date de fin/)).toBeInTheDocument();
    expect(sb.requetes("promotions").find((r) => r.action === "insert")!.valeurs).toMatchObject({ debut: iso(3), fin: null });
    expect(within(carte).getByRole("button", { name: "Annuler" })).toBeInTheDocument();
  });

  it("arrête une promotion en cours, puis la réutilise", async () => {
    promos = [promoEnCours()];
    const { utilisateur } = await ouvrirEspace();
    await utilisateur.click(ongletPromotions());
    const carte = () => within(screen.getByRole("listitem", { name: "Promotion Noël" }));
    await utilisateur.click(carte().getByRole("button", { name: "Arrêter maintenant" }));
    expect(carte().getByRole("alert")).toHaveTextContent("Les prochaines réservations seront au prix habituel.");
    await utilisateur.click(carte().getByRole("button", { name: "Arrêter" }));

    await waitFor(() => expect(carte().getByText("Arrêtée")).toBeInTheDocument());
    const arret = sb.requetes("promotions").find((r) => r.action === "update")!;
    expect(arret.filtres).toEqual({ id: "noel" });
    expect(Object.keys(arret.valeurs as object)).toEqual(["arretee_at"]);
    expect(screen.getByRole("heading", { name: "Terminées" })).toBeInTheDocument();

    await utilisateur.click(carte().getByRole("button", { name: "Réutiliser" }));
    const panneau = within(screen.getByRole("dialog"));
    expect(panneau.getByRole("heading", { name: "Nouvelle promotion" })).toBeInTheDocument();
    expect(panneau.getByLabelText("Motif")).toHaveValue("Noël");
    expect(panneau.getByLabelText("Pourcentage de réduction")).toHaveValue("20");
    expect(panneau.getByLabelText("Premier jour")).toHaveValue(dateSaisie(jour(0)));
  });

  it("modifie une promotion en cours sans toucher à son début", async () => {
    promos = [promoEnCours()];
    const { utilisateur } = await ouvrirEspace();
    await utilisateur.click(ongletPromotions());
    await utilisateur.click(within(screen.getByRole("listitem", { name: "Promotion Noël" })).getByRole("button", { name: /Modifier/ }));
    const panneau = within(screen.getByRole("dialog"));
    expect(panneau.getByLabelText("Premier jour")).toBeDisabled();
    const valeur = panneau.getByLabelText("Pourcentage de réduction");
    await utilisateur.clear(valeur);
    await utilisateur.type(valeur, "25");
    await utilisateur.click(panneau.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const maj = sb.requetes("promotions").find((r) => r.action === "update")!;
    expect(maj.filtres).toEqual({ id: "noel" });
    expect(maj.valeurs).toMatchObject({ valeur: 25, debut: iso(-2), fin: iso(8) });
  });

  it("supprime une promotion après confirmation", async () => {
    promos = [promoEnCours()];
    const { utilisateur } = await ouvrirEspace();
    await utilisateur.click(ongletPromotions());
    await utilisateur.click(screen.getByRole("button", { name: "Supprimer Noël" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Les rendez-vous déjà pris gardent leur prix.");
    await utilisateur.click(screen.getByRole("button", { name: "Supprimer" }));
    await waitFor(() => expect(screen.queryByRole("listitem", { name: "Promotion Noël" })).not.toBeInTheDocument());
    expect(sb.requetes("promotions").find((r) => r.action === "delete")!.filtres).toEqual({ id: "noel" });
  });

  it("sur la carte, les prestations en promotion montrent le prix barré et le badge", async () => {
    promos = [promoEnCours({ toutes_prestations: false, prestations: ["pose"] })];
    await ouvrirEspace();
    const pose = (await screen.findByText("Pose complète gel")).closest("li")!;
    expect(within(pose).getByText("55 €").closest("s")).not.toBeNull();
    expect(within(pose).getByText("44 €")).toBeInTheDocument();
    expect(pose.querySelector("[data-promo]")).toHaveTextContent(/Noël −20 %/);
    const manucure = screen.getByText("Manucure", { selector: "span" }).closest("li")!;
    expect(manucure.querySelector("[data-promo]")).toBeNull();
  });

  it("sans la migration, la carte reste utilisable et l'onglet explique le problème", async () => {
    sb.repondreTable("promotions", echec('relation "public.promotions" does not exist', "42P01"));
    const { utilisateur } = await ouvrirEspace();
    expect(screen.getByText("Pose complète gel")).toBeInTheDocument();
    await utilisateur.click(ongletPromotions());
    expect(await screen.findByText(/appliquez la migration des promotions/)).toBeInTheDocument();
  });
});

/* ================================================================== */
/* Côté client                                                         */
/* ================================================================== */

const PROMO_POSE = { pro_id: "pro-1", prestation_id: "presta-1", prix_initial: 5500, prix: 4400, motif: "Noël", type: "pourcentage", valeur: 20, fin: iso(8) };

describe("Promotions : page publique", () => {
  beforeEach(() => {
    vi.mocked(getOrCreateMyPro).mockResolvedValue({ id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp" } as never);
    sb.repondreRpc("page_signature_publique", ok(null));
    sb.repondreRpc("fidelite_publique", ok(null));
    sb.repondreTable("realisations", ok([]));
  });

  it("prix barré, prix réduit et badge du motif", async () => {
    const donnees = donneesPagePublique();
    donnees.prestations[0] = { ...donnees.prestations[0], prix_centimes: 5500 };
    sb.repondreRpc("page_publique", ok(donnees));
    sb.repondreRpc("promotions_publiques", ok([PROMO_POSE]));
    rendre(<PagePublique />, { route: "/pros/atelier-cyp", chemin: "/pros/:slug" });
    const prix = await screen.findAllByText("44 €");
    expect(prix.length).toBeGreaterThan(0);
    expect(screen.getAllByText("55 €").some((e) => e.closest("s"))).toBe(true);
    expect(document.querySelector("[data-promo]")).toHaveTextContent(/Noël −20 % · jusqu'au/);
    expect(sb.appelsRpc("promotions_publiques")[0].params).toEqual({ p_pro_ids: ["pro-1"] });
  });

  it("si les promotions ne répondent pas, la page s'affiche au prix habituel", async () => {
    sb.repondreRpc("page_publique", ok(donneesPagePublique()));
    sb.repondreRpc("promotions_publiques", echec("Could not find the function public.promotions_publiques", "PGRST202"));
    rendre(<PagePublique />, { route: "/pros/atelier-cyp", chemin: "/pros/:slug" });
    expect((await screen.findAllByText("Pose complète gel")).length).toBeGreaterThan(0);
    expect(document.querySelector("[data-promo]")).toBeNull();
  });
});

describe("Promotions : réservation et marketplace", () => {
  const PRO: Pro = {
    id: "pro-1",
    slug: "atelier-cyp",
    nom: "Atelier Cyp",
    initiale: "A",
    metier: "Prothésiste ongulaire",
    zone: "Tours Nord",
    ville: "Tours",
    lieu: "domicile",
    specialites: ["Gel"],
    bio: "",
    horairesLabel: "",
    politiqueAnnulation: "Annulation gratuite jusqu'à 24 h avant.",
    joursOuverts: [0, 1, 2, 3, 4, 5, 6],
    heureOuverture: 9,
    heureFermeture: 19,
    prochainCreneauLabel: "demain 10:00",
    teinte: "#7A2E4D",
    options: [],
    realisations: [],
    prestations: [
      { id: "pose", nom: "Pose complète gel", dureeMin: 90, prix: 4400, promo: { prixInitialCentimes: 5500, prixCentimes: 4400, motif: "Noël", type: "pourcentage", valeur: 20, fin: iso(8) } },
      { id: "remplissage", nom: "Remplissage", dureeMin: 75, prix: 3400, promo: { prixInitialCentimes: 4200, prixCentimes: 3400, motif: "Lancement", type: "montant", valeur: 800, fin: null } },
    ],
  };

  it("le récapitulatif montre le prix réduit avant de confirmer ; le navigateur n'envoie aucun prix", async () => {
    sb.repondreRpc("get_creneaux_libres", ok([{ heure: "10:00", libre: true }, { heure: "14:00", libre: true }]));
    sb.repondreRpc("reserver_creneau", ok("rdv-1"));
    const { utilisateur } = rendre(<BookingFlow pro={PRO} prestation={PRO.prestations[0]} />, { route: "/pros/atelier-cyp/reserver" });
    await utilisateur.click(await screen.findByRole("button", { name: "10:00" }));
    await utilisateur.click(screen.getByRole("button", { name: "Continuer" }));

    expect(screen.getByText("55 €").closest("s")).not.toBeNull();
    expect(screen.getByText("44 €")).toBeInTheDocument();
    expect(document.querySelector("[data-promo]")).toHaveTextContent(/Noël −20 %/);

    // Champs repérés par leur exemple : le libellé du composant Field n'est pas relié à son champ.
    await utilisateur.type(screen.getByPlaceholderText("Ex : Léa"), "Léa");
    await utilisateur.type(screen.getByPlaceholderText("Ex : Martin"), "Martin");
    await utilisateur.type(screen.getByPlaceholderText("vous@example.com"), "lea@exemple.fr");
    await utilisateur.type(screen.getByPlaceholderText("06 12 34 56 78"), "0612345678");
    await utilisateur.click(screen.getByRole("button", { name: "Confirmer le rendez-vous" }));
    await screen.findByRole("heading", { name: "Rendez-vous confirmé" });
    // Le prix est calculé par la base à l'enregistrement du rendez-vous.
    const params = sb.appelsRpc("reserver_creneau")[0].params!;
    expect(Object.keys(params).some((cle) => cle.includes("prix"))).toBe(false);
  });

  it("la carte de la marketplace met en avant la promotion la plus forte", () => {
    rendre(<ProCard pro={PRO} />);
    // Pose : −11 € ; remplissage : −8 €.
    expect(document.querySelector("[data-promo]")).toHaveTextContent(/Noël −20 %/);
    expect(screen.getByText("dès 34 €")).toBeInTheDocument();
  });

  it("sans promotion, pas de badge", () => {
    rendre(<ProCard pro={{ ...PRO, prestations: [{ id: "x", nom: "Pose", dureeMin: 90, prix: 4800 }] }} />);
    expect(document.querySelector("[data-promo]")).toBeNull();
  });

  it("getPro applique les prix réduits renvoyés par la base", async () => {
    sb.repondreTable("pros", ok({ id: "pro-1", slug: "atelier-cyp", nom: "Atelier Cyp", specialites: [], jours_ouverts: [], teinte: "#7A2E4D" }));
    sb.repondreTable("prestations", ok([{ id: "presta-1", pro_id: "pro-1", nom: "Pose", description: null, duree_min: null, duree_minutes: 90, prix: null, prix_centimes: 5500, created_at: iso(-10) }]));
    sb.repondreTable("realisations", ok([]));
    sb.repondreRpc("promotions_publiques", ok([PROMO_POSE]));
    const pro = await getPro("atelier-cyp");
    expect(pro!.prestations[0]).toMatchObject({ prix: 4400, promo: { prixInitialCentimes: 5500, motif: "Noël" } });
  });

  it("promotionsPubliques : rien en cas d'erreur, ni sans professionnel", async () => {
    sb.repondreRpc("promotions_publiques", echec("boum"));
    expect((await promotionsPubliques(["pro-1"])).size).toBe(0);
    expect((await promotionsPubliques([])).size).toBe(0);
    expect(sb.appelsRpc("promotions_publiques")).toHaveLength(1);
  });
});
