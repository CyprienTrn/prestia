import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { lireIntention } from "@/lib/connexionSociale";
import { LoginPage } from "@/pages/LoginPage";
import { SignupPage } from "@/pages/SignupPage";
import { rendre } from "@/tests/outils/rendu";
import { supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

beforeEach(() => sessionStorage.clear());

const avant = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe("Pages de connexion et d'inscription : bouton Google", () => {
  it("connexion : le bouton précède le formulaire e-mail, sans profil imposé", async () => {
    const { utilisateur } = rendre(<LoginPage />, { route: "/login" });
    const google = screen.getByRole("button", { name: "Continuer avec Google" });
    expect(avant(google, screen.getByRole("button", { name: "Se connecter" }))).toBe(true);
    expect(screen.getByText("ou avec votre e-mail")).toBeInTheDocument();

    await utilisateur.click(google);
    expect(sb.appelsAuth("signInWithOAuth")).toHaveLength(1);
    expect(lireIntention()?.role).toBeUndefined();
  });

  it("inscription : le profil coché par défaut (client) part avec Google", async () => {
    const { utilisateur } = rendre(<SignupPage />, { route: "/register" });
    await utilisateur.click(screen.getByRole("button", { name: "Continuer avec Google" }));
    expect(lireIntention()).toMatchObject({ action: "connexion", role: "client" });
  });

  it("inscription : choisir « Prothésiste » puis Google crée un compte pro", async () => {
    const { utilisateur } = rendre(<SignupPage />, { route: "/register" });
    const roles = within(screen.getByRole("group", { name: "Je m'inscris en tant que" }));
    await utilisateur.click(roles.getByRole("radio", { name: /Prothésiste/ }));
    const google = screen.getByRole("button", { name: "Continuer avec Google" });
    expect(avant(google, screen.getByRole("button", { name: "Créer mon espace pro" }))).toBe(true);
    await utilisateur.click(google);
    expect(lireIntention()).toMatchObject({ role: "pro" });
  });

  it("dans le formulaire d'inscription, le bouton Google ne le soumet pas", () => {
    rendre(<SignupPage />, { route: "/register" });
    const google = screen.getByRole("button", { name: "Continuer avec Google" });
    expect(google.closest("form")).not.toBeNull();
    expect(google).toHaveAttribute("type", "button");
  });
});
