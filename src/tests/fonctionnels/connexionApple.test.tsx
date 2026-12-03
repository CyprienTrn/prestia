import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { ConnexionSociale } from "@/components/auth/ConnexionSociale";
import { MethodesConnexion } from "@/components/compte/MethodesConnexion";
import { lireIntention, memoriserIntention } from "@/lib/connexionSociale";
import { RetourConnexionPage } from "@/pages/RetourConnexionPage";
import { SignupPage } from "@/pages/SignupPage";
import { connecter } from "@/tests/outils/authFactice";
import { rendre } from "@/tests/outils/rendu";
import { ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

const ID = "44444444-4444-4444-8444-444444444444";
const adresse = () => screen.getByTestId("adresse").textContent ?? "";
/** Session ouverte par Apple : pas de nom, adresse relais masquée. */
const sessionApple = () => ok({ session: { user: { id: ID, email: "x7k2@privaterelay.appleid.com", user_metadata: { email: "x7k2@privaterelay.appleid.com" } } } });

beforeEach(() => sessionStorage.clear());

describe("Bouton Continuer avec Apple", () => {
  it("s'affiche avec Google, en blanc à titre et contour noirs, et part chez Apple", async () => {
    const { utilisateur } = rendre(<ConnexionSociale />, { route: "/login" });
    const apple = screen.getByRole("button", { name: "Continuer avec Apple" });
    expect(screen.getByRole("button", { name: "Continuer avec Google" })).toBeInTheDocument();
    expect(apple).toHaveClass("bg-white", "text-black", "border-black", "h-12");
    expect(apple.querySelector("img")).toHaveAttribute("src", "/marques/apple.svg");

    await utilisateur.click(apple);
    expect(sb.appelsAuth("signInWithOAuth")[0].params).toMatchObject({ provider: "apple" });
    expect(lireIntention()).toMatchObject({ fournisseur: "apple" });
    expect(screen.getByRole("button", { name: "Ouverture d'Apple…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Continuer avec Google" })).toBeDisabled();
  });

  it("sur l'inscription, le profil et le nom déjà saisis partent avec Apple", async () => {
    const { utilisateur } = rendre(<SignupPage />, { route: "/register" });
    await utilisateur.click(screen.getByRole("radio", { name: /Prothésiste/ }));
    await utilisateur.type(screen.getByPlaceholderText("Ex : Atelier Lou"), "Atelier Zoé");
    await utilisateur.click(screen.getByRole("button", { name: "Continuer avec Apple" }));
    expect(lireIntention()).toMatchObject({ fournisseur: "apple", role: "pro", nom: "Atelier Zoé" });
  });
});

describe("Retour d'Apple : nouveau compte sans nom", () => {
  beforeEach(() => {
    connecter("client");
    sb.repondreAuth("getSession", sessionApple());
    sb.repondreRpc("mon_inscription", ok({ role: "client", a_choisir: true }));
    sb.repondreRpc("choisir_mon_role", (p) => ok({ role: (p as { p_role: string }).p_role, a_choisir: false }));
    sb.repondreTable("profiles", ok(null));
  });

  it("depuis la connexion : profil et nom sont demandés ensemble", async () => {
    memoriserIntention({ action: "connexion", fournisseur: "apple" });
    const { utilisateur } = rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    expect(await screen.findByRole("heading", { level: 1, name: "Bienvenue sur Prestia" })).toBeInTheDocument();
    expect(screen.getByText(/Votre compte Apple est prêt/)).toBeInTheDocument();

    const continuer = screen.getByRole("button", { name: "Continuer" });
    await utilisateur.click(screen.getByRole("radio", { name: "Je suis professionnel" }));
    const champ = screen.getByLabelText("Nom ou nom commercial");
    expect(screen.getByText("Apple ne nous a pas transmis votre nom. Il apparaît sur votre page publique et dans vos messages.")).toBeInTheDocument();
    expect(continuer).toBeDisabled();

    await utilisateur.type(champ, "  Atelier   Zoé ");
    expect(continuer).toBeEnabled();
    await utilisateur.click(continuer);
    await waitFor(() => expect(adresse()).toBe("/espace/agenda"));
    expect(sb.appelsRpc("choisir_mon_role")[0].params).toEqual({ p_role: "pro", p_nom: "Atelier Zoé" });
  });

  it("le libellé du nom suit le profil choisi", async () => {
    memoriserIntention({ action: "connexion", fournisseur: "apple" });
    const { utilisateur } = rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    await utilisateur.click(await screen.findByRole("radio", { name: "Je suis client" }));
    expect(screen.getByLabelText("Nom complet")).toBeInTheDocument();
    expect(screen.getByText(/Il apparaît sur vos rendez-vous et dans vos messages\./)).toBeInTheDocument();
  });

  it("un nom trop long est signalé et bloque la validation", async () => {
    memoriserIntention({ action: "connexion", fournisseur: "apple" });
    const { utilisateur } = rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    await utilisateur.click(await screen.findByRole("radio", { name: "Je suis client" }));
    await utilisateur.type(screen.getByLabelText("Nom complet"), "a".repeat(81));
    expect(screen.getByText("80 caractères au plus.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continuer" })).toBeDisabled();
  });

  it("depuis l'inscription avec un nom : rien n'est redemandé", async () => {
    memoriserIntention({ action: "connexion", fournisseur: "apple", role: "client", nom: "Zoé Martin" });
    rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    await waitFor(() => expect(adresse()).toBe("/"));
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(sb.appelsRpc("choisir_mon_role")[0].params).toEqual({ p_role: "client", p_nom: "Zoé Martin" });
  });

  it("depuis l'inscription sans nom : profil déjà coché, seul le nom reste à donner", async () => {
    memoriserIntention({ action: "connexion", fournisseur: "apple", role: "pro" });
    const { utilisateur } = rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    expect(await screen.findByText(/Apple ne nous a pas transmis votre nom : indiquez-le pour terminer\./)).toBeInTheDocument();
    const profils = within(screen.getByRole("radiogroup", { name: "Votre profil" }));
    expect(profils.getByRole("radio", { name: "Je suis professionnel" })).toHaveAttribute("aria-checked", "true");

    await utilisateur.type(screen.getByLabelText("Nom ou nom commercial"), "Atelier Zoé");
    await utilisateur.click(screen.getByRole("button", { name: "Continuer" }));
    await waitFor(() => expect(adresse()).toBe("/espace/agenda"));
    expect(sb.appelsRpc("choisir_mon_role")[0].params).toEqual({ p_role: "pro", p_nom: "Atelier Zoé" });
  });

  it("Google, qui donne le nom, ne le redemande pas", async () => {
    sb.repondreAuth("getSession", ok({ session: { user: { id: ID, user_metadata: { full_name: "Inès Moreau" } } } }));
    memoriserIntention({ action: "connexion", fournisseur: "google" });
    const { utilisateur } = rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    await utilisateur.click(await screen.findByRole("radio", { name: "Je suis client" }));
    expect(screen.queryByLabelText("Nom complet")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continuer" })).toBeEnabled();
  });

  it("annulation chez Apple", async () => {
    memoriserIntention({ action: "connexion", fournisseur: "apple" });
    rendre(<RetourConnexionPage />, { route: "/connexion/retour?error=access_denied" });
    expect(await screen.findByRole("alert")).toHaveTextContent("Vous avez annulé la connexion avec Apple.");
  });
});

describe("Page Compte : Apple", () => {
  beforeEach(() => connecter("client"));

  it("Apple relié : l'adresse relais masquée est affichée", async () => {
    sb.repondreAuth(
      "getUserIdentities",
      ok({
        identities: [
          { id: "e", identity_id: "i-email", provider: "email", identity_data: { email: "lea@exemple.fr" } },
          { id: "a", identity_id: "i-apple", provider: "apple", identity_data: { email: "x7k2@privaterelay.appleid.com" }, created_at: "2026-11-21T10:00:00Z" },
        ],
      }),
    );
    rendre(<MethodesConnexion />, { route: "/compte" });
    const apple = within((await screen.findByText("Apple", { selector: "p" })).closest("li") as HTMLElement);
    expect(apple.getByText(/x7k2@privaterelay\.appleid\.com · relié le/)).toBeInTheDocument();
    expect(apple.getByRole("button", { name: "Retirer" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Relier mon compte Google" })).toBeInTheDocument();
  });

  it("Apple comme seul moyen : aucun retrait, et pas de mot de passe réclamé", async () => {
    sb.repondreAuth("getUserIdentities", ok({ identities: [{ id: "a", identity_id: "i-apple", provider: "apple", identity_data: { email: "x7k2@privaterelay.appleid.com" } }] }));
    rendre(<MethodesConnexion />, { route: "/compte" });
    expect(await screen.findByText("C'est votre seul moyen de connexion : il ne peut pas être retiré.")).toBeInTheDocument();
    expect(screen.queryByText(/mot de passe/)).not.toBeInTheDocument();
  });

  it("Relier Apple part chez Apple", async () => {
    sb.repondreAuth("getUserIdentities", ok({ identities: [{ id: "e", identity_id: "i-email", provider: "email", identity_data: { email: "lea@exemple.fr" } }] }));
    const { utilisateur } = rendre(<MethodesConnexion />, { route: "/compte" });
    await utilisateur.click(await screen.findByRole("button", { name: "Relier mon compte Apple" }));
    expect(sb.appelsAuth("linkIdentity")[0].params).toMatchObject({ provider: "apple" });
    expect(lireIntention()).toMatchObject({ action: "liaison", fournisseur: "apple" });
  });
});
