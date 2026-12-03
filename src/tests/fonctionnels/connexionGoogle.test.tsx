import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { ConnexionSociale } from "@/components/auth/ConnexionSociale";
import { MethodesConnexion } from "@/components/compte/MethodesConnexion";
import { lireIntention, memoriserIntention } from "@/lib/connexionSociale";
import { RetourConnexionPage } from "@/pages/RetourConnexionPage";
import { connecter } from "@/tests/outils/authFactice";
import { rendre } from "@/tests/outils/rendu";
import { echec, ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

const ID = "33333333-3333-4333-8333-333333333333";
/** Adresse courante (une seule application rendue à la fois). */
const adresse = () => screen.getByTestId("adresse").textContent ?? "";
const session = (meta: Record<string, unknown> = { full_name: "Inès Moreau" }) => ok({ session: { user: { id: ID, user_metadata: meta } } });

beforeEach(() => {
  sessionStorage.clear();
});

describe("Bouton Continuer avec Google", () => {
  it("part chez Google avec l'adresse de retour, en gardant le profil choisi et la page demandée", async () => {
    const { utilisateur } = rendre(<ConnexionSociale role="pro" />, {
      route: { pathname: "/register", state: { from: { pathname: "/espace/prestations", search: "" } } },
    });
    await utilisateur.click(screen.getByRole("button", { name: "Continuer avec Google" }));

    expect(sb.appelsAuth("signInWithOAuth")).toHaveLength(1);
    expect(sb.appelsAuth("signInWithOAuth")[0].params).toMatchObject({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/connexion/retour` },
    });
    expect(lireIntention()).toMatchObject({ action: "connexion", role: "pro", suite: "/espace/prestations" });
    expect(screen.getByRole("button", { name: "Ouverture de Google…" })).toBeDisabled();
  });

  it("sépare les boutons du formulaire par « ou avec votre e-mail »", () => {
    rendre(<ConnexionSociale />, { route: "/login" });
    expect(screen.getByText("ou avec votre e-mail")).toBeInTheDocument();
  });

  it("un départ impossible est expliqué, et le bouton redevient utilisable", async () => {
    sb.repondreAuth("signInWithOAuth", echec("Unsupported provider: provider is not enabled"));
    const { utilisateur } = rendre(<ConnexionSociale />, { route: "/login" });
    await utilisateur.click(screen.getByRole("button", { name: "Continuer avec Google" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("La connexion avec Google n'est pas encore disponible.");
    expect(screen.getByRole("button", { name: "Continuer avec Google" })).toBeEnabled();
    expect(lireIntention()).toBeNull();
  });
});

describe("Retour de Google : compte existant", () => {
  beforeEach(() => {
    sb.repondreAuth("getSession", session());
  });

  it("un pro retrouve sa page d'arrivée", async () => {
    memoriserIntention({ action: "connexion", fournisseur: "google" });
    sb.repondreRpc("mon_inscription", ok({ role: "pro", a_choisir: false }));
    sb.repondreTable("profiles", ok({ landing_page: "/" }));
    rendre(<RetourConnexionPage />, { route: "/connexion/retour?code=abc" });
    await waitFor(() => expect(adresse()).toBe("/"));
    expect(sb.appelsRpc("choisir_mon_role")).toHaveLength(0);
    expect(lireIntention()).toBeNull();
  });

  it("sans page d'arrivée, un pro va à son agenda ; la page demandée passe avant", async () => {
    sb.repondreRpc("mon_inscription", ok({ role: "pro", a_choisir: false }));
    sb.repondreTable("profiles", ok(null));
    const premier = rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    await waitFor(() => expect(adresse()).toBe("/espace/agenda"));
    premier.unmount();

    memoriserIntention({ action: "connexion", fournisseur: "google", suite: "/espace/clientes" });
    rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    await waitFor(() => expect(adresse()).toBe("/espace/clientes"));
  });

  it("un client revient sur la marketplace", async () => {
    sb.repondreRpc("mon_inscription", ok({ role: "client", a_choisir: false }));
    rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    await waitFor(() => expect(adresse()).toBe("/"));
  });

  it("après une liaison, retour à la page Compte", async () => {
    memoriserIntention({ action: "liaison", fournisseur: "google", suite: "/compte" });
    sb.repondreRpc("mon_inscription", ok({ role: "client", a_choisir: false }));
    rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    await waitFor(() => expect(adresse()).toBe("/compte"));
  });
});

describe("Retour de Google : nouveau compte", () => {
  beforeEach(() => {
    sb.repondreAuth("getSession", session());
    sb.repondreRpc("mon_inscription", ok({ role: "client", a_choisir: true }));
    sb.repondreRpc("choisir_mon_role", (p) => ok({ role: (p as { p_role: string }).p_role, a_choisir: false }));
    sb.repondreTable("profiles", ok(null));
  });

  it("depuis la page de connexion : la personne choisit son profil, une seule fois", async () => {
    connecter("client");
    const { utilisateur } = rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    expect(await screen.findByRole("heading", { level: 1, name: "Bienvenue, Inès" })).toBeInTheDocument();
    expect(screen.getByText("Ce choix est définitif pour ce compte.")).toBeInTheDocument();
    const continuer = screen.getByRole("button", { name: "Continuer" });
    expect(continuer).toBeDisabled();

    const profils = within(screen.getByRole("radiogroup", { name: "Votre profil" }));
    await utilisateur.click(profils.getByRole("radio", { name: /Je suis professionnel/ }));
    expect(profils.getByRole("radio", { name: /Je suis professionnel/ })).toHaveAttribute("aria-checked", "true");
    await utilisateur.click(continuer);

    await waitFor(() => expect(adresse()).toBe("/espace/agenda"));
    expect(sb.appelsRpc("choisir_mon_role").map((a) => a.params)).toEqual([{ p_role: "pro" }]);
    expect(sb.appelsAuth("refreshSession")).toHaveLength(1);
  });

  it("un client choisit « Je suis client » et arrive sur la marketplace", async () => {
    connecter("client");
    const { utilisateur } = rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    await utilisateur.click(await screen.findByRole("radio", { name: /Je suis client/ }));
    await utilisateur.click(screen.getByRole("button", { name: "Continuer" }));
    await waitFor(() => expect(adresse()).toBe("/"));
    expect(sb.appelsRpc("choisir_mon_role")[0].params).toEqual({ p_role: "client" });
  });

  it("depuis la page d'inscription : le profil déjà choisi est appliqué sans redemander", async () => {
    memoriserIntention({ action: "connexion", fournisseur: "google", role: "pro" });
    rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    await waitFor(() => expect(adresse()).toBe("/espace/agenda"));
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(sb.appelsRpc("choisir_mon_role")[0].params).toEqual({ p_role: "pro" });
  });

  it("sans nom fourni par Google : accueil générique", async () => {
    sb.repondreAuth("getSession", session({}));
    connecter("client");
    rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    expect(await screen.findByRole("heading", { level: 1, name: "Bienvenue sur Prestia" })).toBeInTheDocument();
  });

  it("un enregistrement impossible est expliqué, la personne peut réessayer", async () => {
    sb.repondreRpc("choisir_mon_role", echec("panne", "500"));
    connecter("client");
    const { utilisateur } = rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    await utilisateur.click(await screen.findByRole("radio", { name: /Je suis professionnel/ }));
    await utilisateur.click(screen.getByRole("button", { name: "Continuer" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Votre choix n'a pas pu être enregistré. Réessayez dans un instant.");
    expect(screen.getByRole("button", { name: "Continuer" })).toBeEnabled();
    expect(adresse()).toBe("/connexion/retour");
  });

  it("« Ce n'est pas votre compte » déconnecte et ramène à la connexion", async () => {
    connecter("client");
    const { utilisateur } = rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    await utilisateur.click(await screen.findByRole("button", { name: "Se déconnecter" }));
    await waitFor(() => expect(adresse()).toBe("/login"));
  });
});

describe("Retour de Google : échecs", () => {
  it("connexion annulée chez Google", async () => {
    memoriserIntention({ action: "connexion", fournisseur: "google" });
    rendre(<RetourConnexionPage />, { route: "/connexion/retour?error=access_denied&error_description=The+user+denied+the+request" });
    expect(await screen.findByRole("heading", { level: 1, name: "Connexion interrompue" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Vous avez annulé la connexion avec Google.");
    expect(screen.getByRole("link", { name: "Revenir à la connexion" })).toHaveAttribute("href", "/login");
    expect(sb.appelsAuth("getSession")).toHaveLength(0);
    expect(lireIntention()).toBeNull();
  });

  it("liaison refusée : compte Google déjà utilisé ailleurs, retour au compte", async () => {
    memoriserIntention({ action: "liaison", fournisseur: "google", suite: "/compte" });
    rendre(<RetourConnexionPage />, {
      route: "/connexion/retour#error=server_error&error_code=identity_already_exists&error_description=Identity+is+already+linked+to+another+user",
    });
    expect(await screen.findByRole("heading", { level: 1, name: "Liaison interrompue" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Ce compte Google est déjà relié à un autre compte Prestia.");
    expect(screen.getByRole("link", { name: "Revenir à mon compte" })).toHaveAttribute("href", "/compte");
  });

  it("aucune session au retour", async () => {
    rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    expect(await screen.findByRole("alert")).toHaveTextContent("La connexion avec Google n'a pas abouti. Réessayez dans un instant.");
  });

  it("compte impossible à vérifier", async () => {
    sb.repondreAuth("getSession", session());
    sb.repondreRpc("mon_inscription", echec("panne", "500"));
    rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    expect(await screen.findByRole("alert")).toHaveTextContent("Votre compte n'a pas pu être vérifié. Réessayez dans un instant.");
  });

  it("base pas encore migrée : la connexion se termine comme avant", async () => {
    sb.repondreAuth("getSession", session());
    sb.repondreRpc("mon_inscription", echec("Could not find the function public.mon_inscription", "PGRST202"));
    rendre(<RetourConnexionPage />, { route: "/connexion/retour" });
    await waitFor(() => expect(adresse()).toBe("/"));
  });
});

describe("Page Compte : moyens de connexion", () => {
  const ligne = (nom: string) => within(screen.getByText(nom, { selector: "p" }).closest("li") as HTMLElement);
  const email = { id: "e1", identity_id: "i-email", provider: "email", identity_data: { email: "ines@exemple.fr" } };
  const google = { id: "g1", identity_id: "i-google", provider: "google", identity_data: { email: "ines@gmail.test" }, created_at: "2026-11-20T10:00:00Z" };

  beforeEach(() => connecter("client"));

  it("Google non relié : la personne peut le relier, retour prévu sur la page Compte", async () => {
    sb.repondreAuth("getUserIdentities", ok({ identities: [email] }));
    const { utilisateur } = rendre(<MethodesConnexion />, { route: "/compte" });
    expect(await screen.findByText("E-mail et mot de passe")).toBeInTheDocument();
    expect(ligne("Google").getByText("Non relié")).toBeInTheDocument();
    await utilisateur.click(screen.getByRole("button", { name: "Relier mon compte Google" }));
    expect(sb.appelsAuth("linkIdentity")[0].params).toMatchObject({ provider: "google" });
    expect(lireIntention()).toMatchObject({ action: "liaison", suite: "/compte" });
  });

  it("liaison désactivée dans Supabase : message clair", async () => {
    sb.repondreAuth("getUserIdentities", ok({ identities: [email] }));
    sb.repondreAuth("linkIdentity", echec("Manual linking is disabled", "manual_linking_disabled"));
    const { utilisateur } = rendre(<MethodesConnexion />, { route: "/compte" });
    await utilisateur.click(await screen.findByRole("button", { name: "Relier mon compte Google" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("La liaison de comptes n'est pas encore activée sur Prestia.");
  });

  it("Google relié : adresse affichée, retrait après confirmation", async () => {
    sb.repondreAuth("getUserIdentities", ok({ identities: [email, google] }));
    const { utilisateur } = rendre(<MethodesConnexion />, { route: "/compte" });
    expect(await screen.findByText(/ines@gmail\.test · relié le/)).toBeInTheDocument();

    await utilisateur.click(screen.getByRole("button", { name: "Retirer" }));
    expect(screen.getByText(/Vous ne pourrez plus vous connecter avec Google/)).toBeInTheDocument();
    await utilisateur.click(screen.getByRole("button", { name: "Garder" }));
    expect(sb.appelsAuth("unlinkIdentity")).toHaveLength(0);

    await utilisateur.click(screen.getByRole("button", { name: "Retirer" }));
    sb.repondreAuth("getUserIdentities", ok({ identities: [email] }));
    await utilisateur.click(screen.getByRole("button", { name: "Retirer Google" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Le compte Google est retiré.");
    await waitFor(() => expect(ligne("Google").getByText("Non relié")).toBeInTheDocument());
  });

  it("Google comme seul moyen de connexion : pas de retrait possible", async () => {
    sb.repondreAuth("getUserIdentities", ok({ identities: [google] }));
    rendre(<MethodesConnexion />, { route: "/compte" });
    expect(await screen.findByText(/C'est votre seul moyen de connexion/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retirer" })).not.toBeInTheDocument();
    expect(screen.queryByText("E-mail et mot de passe")).not.toBeInTheDocument();
  });

  it("au retour d'une liaison réussie, la page le confirme", async () => {
    sb.repondreAuth("getUserIdentities", ok({ identities: [email, google] }));
    rendre(<MethodesConnexion />, { route: { pathname: "/compte", state: { liaison: "google" } } });
    expect(await screen.findByRole("status")).toHaveTextContent("Votre compte Google est relié.");
  });

  it("lecture impossible", async () => {
    sb.repondreAuth("getUserIdentities", echec("panne"));
    rendre(<MethodesConnexion />, { route: "/compte" });
    expect(await screen.findByRole("alert")).toHaveTextContent("Vos moyens de connexion n'ont pas pu être chargés.");
  });
});
