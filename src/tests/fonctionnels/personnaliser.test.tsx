import { act, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MESSAGE_CONFIG, MESSAGE_PRET } from "@/components/signature/ApercuCadre";
import { PersonnaliserPage } from "@/pages/espace/PersonnaliserPage";
import { configParDefaut, type ConfigSignature } from "@/lib/pageSignature";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { connecter } from "@/tests/outils/authFactice";
import { donneesPagePublique } from "@/tests/outils/pagePubliqueFactice";
import { rendre } from "@/tests/outils/rendu";
import { echec, ok, supabaseFactice as sb, type RequeteTable } from "@/tests/outils/supabaseFactice";

vi.mock("@/lib/supabaseService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabaseService")>()),
  getOrCreateMyPro: vi.fn(),
}));

const CONTEXTE = { nomAtelier: "Atelier Cyp", description: "Poses gel et nail art minimaliste.", teinte: "#7A2E4D" };

/** Base simulée : formule, brouillon et version publiée. */
let formule: "essentiel" | "signature";
let ligne: { brouillon: ConfigSignature; publie: ConfigSignature | null; publie_at: string | null } | null;

beforeEach(() => {
  connecter("pro");
  formule = "essentiel";
  ligne = null;
  vi.mocked(getOrCreateMyPro).mockResolvedValue({ id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp", teinte: "#7A2E4D" } as never);
  sb.repondreRpc("ma_formule", () => ok({ formule, jusqua: null }));
  sb.repondreRpc("page_publique", ok(donneesPagePublique()));
  sb.repondreTable("pages_signature", (r: RequeteTable) => {
    if (r.action === "upsert") {
      const { brouillon } = r.valeurs as { brouillon: ConfigSignature };
      ligne = { publie: null, publie_at: null, ...ligne, brouillon };
      return ok(null);
    }
    return ok(ligne);
  });
  sb.repondreRpc("publier_page_signature", () => {
    if (formule !== "signature") return echec("formule_signature_requise");
    if (!ligne) return echec("brouillon_introuvable");
    ligne = { ...ligne, publie: ligne.brouillon, publie_at: "2026-11-22T10:00:00Z" };
    return ok("2026-11-22T10:00:00Z");
  });
  sb.repondreRpc("retirer_page_signature", () => {
    if (ligne) ligne = { ...ligne, publie: null, publie_at: null };
    return ok(null);
  });
  sb.repondreRpc("demander_formule", ok("2026-11-22T10:00:00Z"));
});

async function ouvrir() {
  const vue = rendre(<PersonnaliserPage />, { route: "/espace/personnaliser" });
  await screen.findByRole("heading", { name: "Personnaliser ma page" });
  return vue;
}

const brouillonEnregistre = () => waitFor(() => expect(sb.requetes("pages_signature").some((r) => r.action === "upsert")).toBe(true), { timeout: 2500 });
const listeSections = () => within(screen.getByRole("list", { name: "Sections de la page" }));
const ordre = () => listeSections().getAllByRole("listitem").map((li) => li.getAttribute("data-section"));

describe("Éditeur : formule Essentiel (essai)", () => {
  it("affiche la formule, l'essai et la page en ligne", async () => {
    await ouvrir();
    expect(screen.getByText("Formule Essentiel")).toBeInTheDocument();
    expect(screen.getByText("Essai de Signature")).toBeInTheDocument();
    expect(screen.getByText(/En ligne : votre page simple/)).toBeInTheDocument();
    expect(ordre()).toEqual(["prestations", "disponibilites", "fidelite", "realisations", "infos"]);
  });

  it("enregistre automatiquement le brouillon, même en Essentiel", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("tab", { name: "En-tête" }));
    await utilisateur.type(screen.getByLabelText("Grand titre"), "L'atelier de Cyp");
    await brouillonEnregistre();
    await waitFor(() => expect(ligne?.brouillon.entete.titre).toBe("L'atelier de Cyp"), { timeout: 2500 });
    expect(await screen.findByText("Brouillon enregistré")).toBeInTheDocument();
    const ecriture = sb.requetes("pages_signature").find((r) => r.action === "upsert");
    expect(ecriture?.valeurs).toMatchObject({ pro_id: "pro-1" });
  });

  it("« Publier » ouvre l'offre Signature, qui mène au paiement", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("button", { name: "Publier" }));
    expect(screen.getByText("Publiez votre page avec Signature")).toBeInTheDocument();
    expect(screen.getByText("Votre ordre, vos sections")).toBeInTheDocument();
    expect(sb.appelsRpc("publier_page_signature")).toHaveLength(0);
    expect(screen.getByRole("link", { name: "Choisir Signature" })).toHaveAttribute("href", "/espace/abonnement/paiement?formule=signature&periode=mensuel");
    expect(screen.getByText(/Un code promo \? Vous pourrez le saisir/)).toBeInTheDocument();
    await utilisateur.click(screen.getByRole("button", { name: "Plus tard" }));
    expect(screen.queryByText("Publiez votre page avec Signature")).not.toBeInTheDocument();
  });

  it("rappelle une commande en attente de paiement", async () => {
    sb.repondreRpc("ma_formule", () =>
      ok({ formule, jusqua: null, demande: null, commande: { id: "c1", formule: "signature", periode: "mensuel", prix_centimes: 2900, total_centimes: 2900, statut: "en_attente", created_at: "2026-11-22T10:00:00Z" } }),
    );
    await ouvrir();
    expect(screen.getByText("Commande du 22 nov. 2026 en attente de paiement.")).toBeInTheDocument();
  });

  it("l'essai mène aux formules et aux prix, et rappelle une demande en attente", async () => {
    sb.repondreRpc("ma_formule", () => ok({ formule, jusqua: null, demande: { formule: "signature", periode: "annuel", le: "2026-11-21T09:00:00Z" } }));
    await ouvrir();
    expect(screen.getByRole("link", { name: "Voir les formules et les prix" })).toHaveAttribute("href", "/espace/abonnement");
    expect(screen.getByText("Demande d'activation envoyée le 21 nov. 2026.")).toBeInTheDocument();
  });

  it("l'offre affiche le prix et renvoie vers le comparatif", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("button", { name: "Publier" }));
    expect(screen.getByText("29 €")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Comparer les formules et les prix" })).toHaveAttribute("href", "/espace/abonnement");
  });

  it("le lien « Découvrir Signature » ouvre aussi l'offre", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("button", { name: "Découvrir Signature" }));
    expect(screen.getByText("Publiez votre page avec Signature")).toBeInTheDocument();
  });
});

describe("Éditeur : sections", () => {
  it("déplace, masque et réaffiche les sections", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("button", { name: "Monter Infos pratiques" }));
    expect(ordre().slice(-2)).toEqual(["infos", "realisations"]);

    const masquer = screen.getByRole("button", { name: "Masquer Réalisations" });
    await utilisateur.click(masquer);
    expect(screen.getByRole("button", { name: "Afficher Réalisations" })).toHaveAttribute("aria-pressed", "true");
    // Les prestations ne se masquent pas.
    expect(screen.getByRole("button", { name: "Prestations : toujours affichée" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Monter Prestations" })).toBeDisabled();
  });

  it("renomme une section existante", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(listeSections().getByRole("button", { name: "Prestations" }));
    await utilisateur.type(screen.getByLabelText("Titre"), "Ma carte");
    expect(listeSections().getByRole("button", { name: "Prestations · Ma carte" })).toBeInTheDocument();
    await waitFor(() => expect(ligne?.brouillon.sections[0].titre).toBe("Ma carte"), { timeout: 2500 });
  });

  it("ajoute une section « Questions fréquentes », la remplit, la duplique et la supprime", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("button", { name: "Ajouter une section" }));
    await utilisateur.click(screen.getByRole("button", { name: /Questions fréquentes/ }));
    expect(ordre().at(-1)).toBe("faq");

    await utilisateur.type(screen.getByLabelText("Réponse 1"), "Trois à quatre semaines.");
    await utilisateur.click(screen.getByRole("button", { name: "Ajouter une question" }));
    expect(screen.getByLabelText("Question 3")).toBeInTheDocument();
    await utilisateur.click(screen.getByRole("button", { name: "Retirer la question 3" }));
    expect(screen.queryByLabelText("Question 3")).not.toBeInTheDocument();

    await utilisateur.click(screen.getByRole("button", { name: "Dupliquer" }));
    expect(ordre().filter((t) => t === "faq")).toHaveLength(2);
    await utilisateur.click(screen.getByRole("button", { name: /Supprimer la section/ }));
    expect(ordre().filter((t) => t === "faq")).toHaveLength(1);

    await waitFor(() => {
      const faq = ligne?.brouillon.sections.find((s) => s.type === "faq");
      expect(faq?.type === "faq" && faq.questions[0].reponse).toBe("Trois à quatre semaines.");
    }, { timeout: 2500 });
  });

  it("signale une adresse de lien invalide", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("button", { name: "Ajouter une section" }));
    await utilisateur.click(screen.getByRole("button", { name: /^Liens/ }));
    await utilisateur.type(screen.getByLabelText("Adresse du lien 1"), "javascript:alert(1)");
    expect(screen.getByText(/Cette adresse n'est pas valide/)).toBeInTheDocument();
    await utilisateur.clear(screen.getByLabelText("Adresse du lien 1"));
    await utilisateur.type(screen.getByLabelText("Adresse du lien 1"), "instagram.com/atelier");
    expect(screen.queryByText(/Cette adresse n'est pas valide/)).not.toBeInTheDocument();
  });

  it("réaffiche une section masquée depuis la bibliothèque", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("button", { name: "Masquer Infos pratiques" }));
    await utilisateur.click(screen.getByRole("button", { name: "Ajouter une section" }));
    await utilisateur.click(screen.getByRole("button", { name: /Infos pratiques\s*Réafficher/ }));
    expect(screen.getByRole("button", { name: "Masquer Infos pratiques" })).toBeInTheDocument();
  });
});

describe("Éditeur : en-tête et style", () => {
  it("change la disposition et active le bandeau d'annonce", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("tab", { name: "En-tête" }));
    await utilisateur.click(screen.getByRole("radio", { name: /^Épuré/ }));
    expect(screen.getByRole("radio", { name: /^Épuré/ })).toHaveAttribute("aria-checked", "true");
    await utilisateur.click(screen.getByRole("switch", { name: /bandeau en haut de la page/ }));
    await utilisateur.type(screen.getByLabelText("Texte du bandeau"), "Congés du 24 au 31");
    await utilisateur.click(screen.getByRole("radio", { name: "Sombre" }));
    await waitFor(
      () => expect(ligne?.brouillon.annonce).toEqual({ active: true, texte: "Congés du 24 au 31", style: "sombre" }),
      { timeout: 2500 },
    );
    expect(ligne?.brouillon.entete.disposition).toBe("epuree");
  });

  it("une ambiance règle couleur, fond, police et en-tête d'un coup", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("tab", { name: "Style" }));
    const ambiances = screen.getByRole("radiogroup", { name: "Ambiances" });
    await utilisateur.click(within(ambiances).getByRole("radio", { name: /Terracotta/ }));
    expect(within(ambiances).getByRole("radio", { name: /Terracotta/ })).toHaveAttribute("aria-checked", "true");
    expect(within(screen.getByRole("radiogroup", { name: "Fond de page" })).getByRole("radio", { name: "Sable" })).toHaveAttribute("aria-checked", "true");
    expect(within(screen.getByRole("radiogroup", { name: "Police des titres" })).getByRole("radio", { name: /Poppins/ })).toHaveAttribute("aria-checked", "true");
    await waitFor(() => expect(ligne?.brouillon.style.teinte).toBe("#C0603F"), { timeout: 2500 });
    expect(ligne?.brouillon.entete.disposition).toBe("couverture");
  });

  it("prévient quand la couleur est trop claire pour les boutons", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("tab", { name: "Style" }));
    const code = screen.getByLabelText("Code couleur");
    await utilisateur.clear(code);
    await utilisateur.type(code, "#F2E6E0");
    expect(screen.getByRole("alert")).toHaveTextContent(/trop claire/);
    expect(screen.getByText(/La couleur principale est trop claire/)).toBeInTheDocument();
  });

  it("« Repartir de la page simple » remet la configuration de départ", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("button", { name: "Masquer Infos pratiques" }));
    await utilisateur.click(screen.getByText("Autres actions"));
    await utilisateur.click(screen.getByRole("button", { name: "Repartir de la page simple" }));
    expect(screen.getByRole("button", { name: "Masquer Infos pratiques" })).toBeInTheDocument();
  });
});

describe("Éditeur : formule Signature", () => {
  it("publie : la page passe en ligne et le bouton indique qu'elle est à jour", async () => {
    formule = "signature";
    const { utilisateur } = await ouvrir();
    expect(screen.getByText("Formule Signature")).toBeInTheDocument();
    expect(screen.queryByText("Essai de Signature")).not.toBeInTheDocument();

    await utilisateur.click(screen.getByRole("button", { name: "Publier" }));
    expect(await screen.findByText("Votre page est en ligne.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "En ligne" })).toBeDisabled();
    // Le brouillon est enregistré avant publication, pour publier exactement ce qui est à l'écran.
    const actions = sb.journal.map((j) => (j.type === "rpc" ? j.nom : `${j.nom}:${j.requete.action}`));
    expect(actions.indexOf("pages_signature:upsert")).toBeLessThan(actions.indexOf("publier_page_signature"));

    await utilisateur.click(screen.getByRole("button", { name: "Masquer Infos pratiques" }));
    expect(screen.getByRole("button", { name: "Publier les changements" })).toBeEnabled();
  });

  it("revient à la version en ligne, ou remet la page en mode simple", async () => {
    formule = "signature";
    const publie = configParDefaut(CONTEXTE);
    ligne = { brouillon: { ...publie, entete: { ...publie.entete, titre: "Brouillon en cours" } }, publie, publie_at: "2026-11-20T10:00:00Z" };
    const { utilisateur } = await ouvrir();
    expect(screen.getByText(/En ligne : votre page Signature, publiée le 20 nov\. 2026/)).toBeInTheDocument();

    await utilisateur.click(screen.getByText("Autres actions"));
    await utilisateur.click(screen.getByRole("button", { name: "Revenir à la version en ligne" }));
    expect(screen.getByRole("button", { name: "En ligne" })).toBeDisabled();

    await utilisateur.click(screen.getByRole("button", { name: "Remettre ma page en mode simple" }));
    expect(await screen.findByText(/Votre page publique est revenue en mode simple/)).toBeInTheDocument();
    expect(sb.appelsRpc("retirer_page_signature")).toHaveLength(1);
    expect(screen.getByText(/En ligne : votre page simple/)).toBeInTheDocument();
  });

  it("explique un refus de publication (formule échue entre-temps)", async () => {
    formule = "signature";
    const { utilisateur } = await ouvrir();
    formule = "essentiel";
    await utilisateur.click(screen.getByRole("button", { name: "Publier" }));
    expect(await screen.findByText("La publication est réservée à la formule Signature.")).toBeInTheDocument();
  });
});

describe("Éditeur : aperçu en direct", () => {
  it("envoie chaque modification au cadre d'aperçu, dès qu'il est prêt", async () => {
    const { utilisateur } = await ouvrir();
    const cadre = screen.getByTitle("Aperçu de votre page sur ordinateur") as HTMLIFrameElement;
    expect(cadre).toHaveAttribute("src", "/apercu-signature");
    const fenetre = cadre.contentWindow!;
    const envoyer = vi.spyOn(fenetre, "postMessage");

    act(() => {
      window.dispatchEvent(new MessageEvent("message", { data: { type: MESSAGE_PRET }, origin: window.location.origin, source: fenetre }));
    });
    await waitFor(() => expect(envoyer).toHaveBeenCalled());

    await utilisateur.click(screen.getByRole("button", { name: "Monter Infos pratiques" }));
    await waitFor(() => {
      const dernier = envoyer.mock.calls.at(-1)![0] as { type: string; config: ConfigSignature };
      expect(dernier.type).toBe(MESSAGE_CONFIG);
      expect(dernier.config.sections.map((s) => s.type).slice(-2)).toEqual(["infos", "realisations"]);
    });
    expect(envoyer.mock.calls.at(-1)![1]).toBe(window.location.origin);
  });

  it("ignore les messages venus d'ailleurs", async () => {
    await ouvrir();
    const cadre = screen.getByTitle("Aperçu de votre page sur ordinateur") as HTMLIFrameElement;
    const envoyer = vi.spyOn(cadre.contentWindow!, "postMessage");
    act(() => {
      window.dispatchEvent(new MessageEvent("message", { data: { type: MESSAGE_PRET }, origin: "https://pirate.example", source: cadre.contentWindow }));
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(envoyer).not.toHaveBeenCalled();
    expect(screen.getByText("Préparation de l'aperçu…")).toBeInTheDocument();
  });

  it("passe en aperçu téléphone", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getAllByRole("radio", { name: "Téléphone" })[0]);
    expect(screen.getByTitle("Aperçu de votre page sur téléphone")).toBeInTheDocument();
  });
});

describe("Éditeur : erreurs", () => {
  it("annonce une base non migrée", async () => {
    sb.repondreRpc("ma_formule", echec("Could not find the function public.ma_formule", "PGRST202"));
    rendre(<PersonnaliserPage />, { route: "/espace/personnaliser" });
    expect(await screen.findByText("L'éditeur n'a pas pu s'ouvrir")).toBeInTheDocument();
    expect(screen.getByText(/migration de la page Signature/)).toBeInTheDocument();
  });
});

const PHOTOS = [1, 2, 3].map((n) => ({
  id: `photo-${n}`,
  chemin: `p${n}.webp`,
  chemin_vignette: `p${n}-v.webp`,
  largeur: 1200,
  hauteur: 1500,
  couleur: "#C99AA9",
  legende: `Création ${n}`,
  prestation_id: null,
  a_la_une: n === 1,
  cree_le: "2026-10-01T10:00:00Z",
}));
const disposition = () => within(screen.getByRole("radiogroup", { name: "Disposition de l'en-tête" }));
const brouillon = () => ligne?.brouillon;

describe("Éditeur : modèles d'en-tête", () => {
  it("propose neuf dispositions, décrit celle choisie et n'affiche que ses réglages", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("tab", { name: "En-tête" }));
    expect(disposition().getAllByRole("radio")).toHaveLength(9);
    expect(screen.getByText("Le texte d'un côté, une photo de l'autre.")).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Côté de la photo" })).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Hauteur" })).not.toBeInTheDocument();

    await utilisateur.click(disposition().getByRole("radio", { name: "Grande photo" }));
    expect(screen.getByRole("radiogroup", { name: "Hauteur" })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Assombrir la photo" })).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Côté de la photo" })).not.toBeInTheDocument();

    await utilisateur.click(disposition().getByRole("radio", { name: "Épuré" }));
    expect(screen.queryByText("Photo de l'en-tête")).not.toBeInTheDocument();
  });

  it("le portrait passe la photo en cercle ; les réglages sont enregistrés", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("tab", { name: "En-tête" }));
    await utilisateur.click(disposition().getByRole("radio", { name: "Portrait" }));
    expect(within(screen.getByRole("radiogroup", { name: "Forme de la photo" })).getByRole("radio", { name: "Cercle" })).toHaveAttribute("aria-checked", "true");
    expect(screen.queryByRole("radiogroup", { name: "Alignement du texte" })).not.toBeInTheDocument();
    await utilisateur.click(within(screen.getByRole("radiogroup", { name: "Forme de la photo" })).getByRole("radio", { name: "Arche" }));
    await utilisateur.click(within(screen.getByRole("radiogroup", { name: "Taille du titre" })).getByRole("radio", { name: "Très grand" }));
    await waitFor(() => expect(brouillon()?.entete).toMatchObject({ disposition: "portrait", formePhoto: "arche", tailleTitre: "xl" }), { timeout: 2500 });
  });

  it("le second bouton : texte et section visée", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("tab", { name: "En-tête" }));
    await utilisateur.click(screen.getByRole("switch", { name: /Ajouter un second bouton/ }));
    const texte = screen.getByLabelText("Texte du second bouton");
    await utilisateur.clear(texte);
    await utilisateur.type(texte, "Mes horaires");
    await utilisateur.selectOptions(screen.getByLabelText("Le second bouton mène à"), "Infos pratiques");
    await waitFor(
      () => expect(brouillon()?.entete.boutonSecondaire).toEqual({ actif: true, texte: "Mes horaires", cible: "infos" }),
      { timeout: 2500 },
    );
    // Les prestations ne sont pas proposées : c'est le rôle du premier bouton.
    expect(within(screen.getByLabelText("Le second bouton mène à")).queryByRole("option", { name: "Prestations" })).not.toBeInTheDocument();
  });
});

describe("Éditeur : style avancé", () => {
  it("couleur d'accent, police du texte, largeur, boutons, titres, séparateurs et ombres", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("tab", { name: "Style" }));
    const choisir = (groupe: string, option: string | RegExp) => utilisateur.click(within(screen.getByRole("radiogroup", { name: groupe })).getByRole("radio", { name: option }));

    await utilisateur.click(screen.getByRole("switch", { name: /Une couleur d'accent différente/ }));
    const code = screen.getByLabelText("Code de la couleur d'accent");
    await utilisateur.clear(code);
    await utilisateur.type(code, "#A8875A");
    await choisir("Police du texte", /Lora/);
    await choisir("Largeur de la page", "Large");
    await choisir("Boutons", /Carrés/);
    await choisir("Titres de section", "Numérotés");
    await utilisateur.click(screen.getByRole("switch", { name: /Titres de section dans ma couleur principale/ }));
    await choisir("Entre les sections", "Un ornement");
    await choisir("Ombres", "Marquées");

    await waitFor(
      () =>
        expect(brouillon()?.style).toMatchObject({
          accent: "#A8875A",
          policeTexte: "lora",
          largeur: "large",
          formeBoutons: "carre",
          styleTitres: "numerote",
          titresEnCouleur: true,
          separateurs: "ornement",
          ombres: "marquees",
        }),
      { timeout: 2500 },
    );
    // La couleur d'accent n'a pas d'alerte de lisibilité : seule la couleur des boutons en a une.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("l'ambiance Studio règle aussi l'en-tête moitié-moitié en plein écran", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("tab", { name: "Style" }));
    await utilisateur.click(within(screen.getByRole("radiogroup", { name: "Ambiances" })).getByRole("radio", { name: /Studio/ }));
    expect(within(screen.getByRole("radiogroup", { name: "Ambiances" })).getByRole("radio", { name: /Studio/ })).toHaveAttribute("aria-checked", "true");
    await waitFor(() => expect(brouillon()?.entete).toMatchObject({ disposition: "scindee", hauteur: "ecran" }), { timeout: 2500 });
    expect(brouillon()?.style).toMatchObject({ police: "bodoni", accent: "#B4456B" });
  });
});

describe("Éditeur : nouvelles sections et fonds", () => {
  it("chaque section a son fond", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(listeSections().getByRole("button", { name: "Infos pratiques" }));
    await utilisateur.click(within(screen.getByRole("radiogroup", { name: "Fond de la section" })).getByRole("radio", { name: "Teinté" }));
    await waitFor(() => expect(brouillon()?.sections.find((s) => s.type === "infos")?.fond).toBe("teinte"), { timeout: 2500 });
  });

  it("la bibliothèque propose huit sections libres", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("button", { name: "Ajouter une section" }));
    for (const nom of ["À propos", "Galerie", "Appel à réserver", "Chiffres clés", "Engagements", "Questions fréquentes", "Texte libre", "Liens"]) {
      expect(screen.getByRole("button", { name: new RegExp(`^${nom}`) })).toBeInTheDocument();
    }
  });

  it("galerie : choisir des photos dans l'ordre, puis revenir aux photos à la une", async () => {
    sb.repondreRpc("page_publique", ok(donneesPagePublique({ realisations: PHOTOS })));
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("button", { name: "Ajouter une section" }));
    await utilisateur.click(screen.getByRole("button", { name: /^Galerie/ }));
    expect(screen.getByText(/Sans sélection, vos photos à la une/)).toBeInTheDocument();
    await utilisateur.click(screen.getByRole("button", { name: "Choisir : Création 3" }));
    await utilisateur.click(screen.getByRole("button", { name: "Choisir : Création 1" }));
    expect(screen.getByRole("button", { name: "Choisir : Création 3" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("2 photos choisies, dans l'ordre de vos clics.")).toBeInTheDocument();
    await utilisateur.click(within(screen.getByRole("radiogroup", { name: "Mise en page" })).getByRole("radio", { name: "Bande défilante" }));
    await waitFor(() => {
      const g = brouillon()?.sections.find((s) => s.type === "galerie");
      expect(g?.type === "galerie" && { photos: g.photos, disposition: g.disposition }).toEqual({ photos: ["photo-3", "photo-1"], disposition: "bande" });
    }, { timeout: 2500 });
    await utilisateur.click(screen.getByRole("button", { name: "Revenir aux photos à la une" }));
    expect(screen.getByRole("button", { name: "Choisir : Création 3" })).toHaveAttribute("aria-pressed", "false");
  });

  it("chiffres clés : remplir, ajouter, retirer", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("button", { name: "Ajouter une section" }));
    await utilisateur.click(screen.getByRole("button", { name: /^Chiffres clés/ }));
    await utilisateur.type(screen.getByLabelText("Chiffre 1"), "8 ans");
    await utilisateur.type(screen.getByLabelText("Légende 1"), "d'expérience");
    await utilisateur.click(screen.getByRole("button", { name: "Ajouter un chiffre" }));
    expect(screen.getByLabelText("Chiffre 4")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ajouter un chiffre" })).not.toBeInTheDocument();
    await utilisateur.click(screen.getByRole("button", { name: "Retirer le chiffre 4" }));
    await waitFor(() => {
      const c = brouillon()?.sections.find((s) => s.type === "chiffres");
      expect(c?.type === "chiffres" && c.points).toEqual([
        { valeur: "8 ans", libelle: "d'expérience" },
        { valeur: "", libelle: "" },
        { valeur: "", libelle: "" },
      ]);
    }, { timeout: 2500 });
  });

  it("appel à réserver : texte, bouton et style", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("button", { name: "Ajouter une section" }));
    await utilisateur.click(screen.getByRole("button", { name: /^Appel à réserver/ }));
    await utilisateur.type(screen.getByLabelText(/Texte de l'encart/), "Créneaux de décembre ouverts.");
    const bouton = screen.getByLabelText("Texte du bouton de l'encart");
    await utilisateur.clear(bouton);
    await utilisateur.tab();
    expect(bouton).toHaveValue("Réserver");
    await utilisateur.click(within(screen.getByRole("radiogroup", { name: "Style de l'encart" })).getByRole("radio", { name: "Encadré" }));
    await waitFor(() => {
      const a = brouillon()?.sections.find((s) => s.type === "appel");
      expect(a?.type === "appel" && { texte: a.texte, bouton: a.bouton, style: a.style }).toEqual({ texte: "Créneaux de décembre ouverts.", bouton: "Réserver", style: "encadre" });
    }, { timeout: 2500 });
  });
});

describe("Éditeur : aperçu téléphone", () => {
  it("le téléphone est dessiné à taille réelle (écran de 390 × 844)", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getAllByRole("radio", { name: "Téléphone" })[0]);
    const telephone = document.querySelector<HTMLElement>("[data-telephone]")!;
    expect(telephone).not.toBeNull();
    expect(telephone.style.width).toBe("414px");
    expect(telephone.style.height).toBe("868px");
    expect(within(telephone).getByTitle("Aperçu de votre page sur téléphone")).toBeInTheDocument();
  });

  it("sur un vrai téléphone, l'aperçu s'ouvre en plein écran, sans cadre ni choix d'appareil", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("button", { name: "Aperçu" }));
    const fenetre = screen.getByRole("dialog", { name: "Aperçu de votre page" });
    expect(within(fenetre).getByTitle("Aperçu de votre page sur téléphone")).toBeInTheDocument();
    expect(within(fenetre).queryByRole("radiogroup", { name: "Aperçu" })).not.toBeInTheDocument();
    expect(fenetre.querySelector("[data-telephone]")).toBeNull();
  });
});
