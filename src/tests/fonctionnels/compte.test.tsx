import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountMenu } from "@/components/AccountMenu";
import { Avatar } from "@/components/messagerie/outils";
import { ComptePage } from "@/pages/ComptePage";
import { authFactice, COMPTES, connecter } from "@/tests/outils/authFactice";
import { rendre } from "@/tests/outils/rendu";
import { echec, ok, supabaseFactice as sb, type RequeteTable } from "@/tests/outils/supabaseFactice";

// Le recadrage utilise un canvas, absent de jsdom : on garde le fichier tel quel.
vi.mock("@/lib/images", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/images")>()),
  recadrerCarre: vi.fn(async (fichier: File) => fichier),
}));

const LEA = COMPTES.client;
type LigneProfil = { id: string; full_name: string | null; avatar_path: string | null; role: string; landing_page: string | null };

let profilEnBase: LigneProfil | null;
let ecritureBloquee: boolean;

/** Table profiles simulée : lecture, mise à jour (zéro ligne si bloquée) et création. */
function tableProfils() {
  sb.repondreTable("profiles", (r: RequeteTable) => {
    if (r.action === "select") return ok(profilEnBase);
    if (r.action === "update") {
      if (ecritureBloquee || !profilEnBase) return ok([]);
      profilEnBase = { ...profilEnBase, ...(r.valeurs as object) };
      return ok([profilEnBase]);
    }
    if (r.action === "insert") {
      if (ecritureBloquee) return echec("new row violates row-level security policy", "42501");
      profilEnBase = { id: LEA.id, full_name: null, avatar_path: null, role: "client", landing_page: null, ...(r.valeurs as object) };
      return ok(profilEnBase);
    }
    return ok(null);
  });
}

beforeEach(() => {
  profilEnBase = { id: LEA.id, full_name: "Léa Martin", avatar_path: null, role: "client", landing_page: null };
  ecritureBloquee = false;
  tableProfils();
  sb.repondreRpc("mes_notifications", ok([]));
  sb.repondreRpc("mes_conversations", ok([]));
  URL.createObjectURL = vi.fn(() => "blob:apercu");
  URL.revokeObjectURL = vi.fn();
});

/** La page de compte et la bulle de l'en-tête, comme dans l'application. */
function ouvrirCompte() {
  return rendre(
    <>
      <AccountMenu />
      <ComptePage />
    </>,
    { route: "/compte" },
  );
}

async function choisirPhoto(utilisateur: ReturnType<typeof rendre>["utilisateur"]) {
  const fichier = new File(["photo"], "portrait.jpg", { type: "image/jpeg" });
  await utilisateur.upload(screen.getByLabelText("Changer la photo"), fichier);
  await utilisateur.click(screen.getByRole("button", { name: "Utiliser cette photo" }));
}

const bulle = () => screen.getByRole("button", { name: /Ouvrir les actions du compte/ });

describe("Page de compte : préremplissage", () => {
  it("affiche l'e-mail du compte et le nom du profil", async () => {
    connecter("client");
    ouvrirCompte();
    expect(await screen.findByLabelText("E-mail")).toHaveValue(LEA.email);
    await waitFor(() => expect(screen.getByLabelText("Nom du compte")).toHaveValue("Léa Martin"));
  });

  it("remplit l'e-mail même sans profil dans la base, et reprend le nom de l'inscription", async () => {
    connecter("client");
    authFactice.etat = { ...authFactice.etat, profile: null };
    profilEnBase = null;
    ouvrirCompte();
    expect(await screen.findByLabelText("E-mail")).toHaveValue(LEA.email);
    expect(screen.getByLabelText("Nom du compte")).toHaveValue("Léa Martin");
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
  });

  it("affiche la photo déjà enregistrée dans la page et dans la bulle", async () => {
    connecter("client");
    profilEnBase = { ...profilEnBase!, avatar_path: "comptes/lea/ancienne.jpg" };
    const { container } = ouvrirCompte();
    await waitFor(() => {
      const images = [...container.querySelectorAll("img")].map((i) => i.getAttribute("src"));
      expect(images.filter((src) => src?.includes("comptes/lea/ancienne.jpg"))).toHaveLength(2);
    });
  });
});

describe("Page de compte : photo de profil", () => {
  it("enregistre la photo et l'affiche tout de suite dans la page et dans la bulle", async () => {
    connecter("client");
    const { utilisateur, container } = ouvrirCompte();
    await screen.findByLabelText("E-mail");
    await choisirPhoto(utilisateur);
    await utilisateur.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByText("Modifications enregistrées.")).toBeInTheDocument();
    const envoi = sb.stockage.find((s) => s.action === "upload");
    expect(envoi?.seau).toBe("portfolio");
    expect(envoi?.chemins[0]).toMatch(new RegExp(`^comptes/${LEA.id}/[0-9a-f-]{36}\\.jpg$`));
    expect(profilEnBase?.avatar_path).toBe(envoi?.chemins[0]);

    // Sans recharger : la bulle de l'en-tête montre la nouvelle photo.
    await waitFor(() => expect(within(bulle()).getByRole("presentation", { hidden: true })).toHaveAttribute("src", expect.stringContaining(envoi!.chemins[0])));
    const dansLaPage = [...container.querySelectorAll("img")].filter((i) => i.getAttribute("src")?.includes(envoi!.chemins[0]));
    expect(dansLaPage.length).toBeGreaterThanOrEqual(2);
  });

  it("la photo s'affiche dans une bulle ronde, pas dans une capsule", async () => {
    connecter("client");
    profilEnBase = { ...profilEnBase!, avatar_path: "comptes/lea/photo.jpg" };
    const { container } = ouvrirCompte();
    await waitFor(() => expect(container.querySelectorAll('img[src*="comptes/lea/photo.jpg"]').length).toBe(2));
    for (const image of container.querySelectorAll('img[src*="comptes/lea/photo.jpg"]')) {
      const cadre = image.parentElement!;
      expect(cadre).toHaveClass("rounded-full");
      expect(cadre).not.toHaveClass("rounded-t-full");
    }
  });

  it("retirer la photo remet l'initiale et supprime l'ancien fichier", async () => {
    connecter("client");
    profilEnBase = { ...profilEnBase!, avatar_path: "comptes/lea/ancienne.jpg" };
    const { utilisateur } = ouvrirCompte();
    await utilisateur.click(await screen.findByRole("button", { name: "Retirer la photo" }));
    await utilisateur.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Modifications enregistrées.")).toBeInTheDocument();
    expect(profilEnBase?.avatar_path).toBeNull();
    expect(sb.stockage).toContainEqual({ action: "remove", seau: "portfolio", chemins: ["comptes/lea/ancienne.jpg"] });
    await waitFor(() => expect(bulle()).toHaveTextContent("L"));
  });

  it("sans profil dans la base, l'enregistrement le crée", async () => {
    connecter("client");
    profilEnBase = null;
    const { utilisateur } = ouvrirCompte();
    await screen.findByLabelText("E-mail");
    await choisirPhoto(utilisateur);
    await utilisateur.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Modifications enregistrées.")).toBeInTheDocument();
    expect(sb.requetes("profiles").map((r) => r.action)).toEqual(expect.arrayContaining(["update", "insert"]));
    // profilEnBase est modifié par la table simulée : on relit sa valeur courante.
    expect((profilEnBase as LigneProfil | null)?.avatar_path).toMatch(/^comptes\//);
  });

  it("annonce clairement une écriture refusée par la base, au lieu d'un faux succès", async () => {
    connecter("client");
    ecritureBloquee = true;
    const { utilisateur } = ouvrirCompte();
    await screen.findByLabelText("E-mail");
    await choisirPhoto(utilisateur);
    await utilisateur.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText(/la base refuse la modification/)).toBeInTheDocument();
    expect(screen.queryByText("Modifications enregistrées.")).not.toBeInTheDocument();
    // L'ancienne photo n'est pas supprimée tant que le profil n'est pas à jour.
    expect(sb.stockage.some((s) => s.action === "remove")).toBe(false);
  });

  it("un envoi de fichier échoué n'écrit rien dans le profil", async () => {
    connecter("client");
    sb.reponseEnvoi = echec("The object exceeded the maximum allowed size");
    const { utilisateur } = ouvrirCompte();
    await screen.findByLabelText("E-mail");
    await choisirPhoto(utilisateur);
    await utilisateur.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText(/L'enregistrement n'a pas abouti/)).toBeInTheDocument();
    expect(sb.requetes("profiles").some((r) => r.action === "update")).toBe(false);
  });

  it("refuse un fichier qui n'est pas une image", async () => {
    connecter("client");
    ouvrirCompte();
    await screen.findByLabelText("E-mail");
    // Contourne le filtre « accept » du sélecteur, comme un glisser-déposer ou un navigateur permissif.
    fireEvent.change(screen.getByLabelText("Changer la photo"), {
      target: { files: [new File(["%PDF"], "cv.pdf", { type: "application/pdf" })] },
    });
    expect(screen.getByText("Choisissez une image (JPEG, PNG ou WebP).")).toBeInTheDocument();
  });
});

describe("Avatar de la messagerie", () => {
  it("une photo s'affiche dans une bulle ronde", () => {
    const { container } = rendre(<Avatar nom="Léa Martin" url="https://stockage.test/portfolio/lea.jpg" />);
    expect(container.querySelector("img")!.parentElement).toHaveClass("rounded-full");
  });

  it("sans photo, l'initiale garde l'arche de Prestia", () => {
    const { container } = rendre(<Avatar nom="Léa Martin" />);
    const arche = container.querySelector('[aria-hidden="true"]')!;
    expect(arche).toHaveTextContent("L");
    expect(arche).toHaveClass("rounded-t-full");
  });
});
