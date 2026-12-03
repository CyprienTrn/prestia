import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cheminDepuisEtat,
  destinationApresConnexion,
  FOURNISSEURS,
  libelleBouton,
  libelleOuverture,
  lireErreurRetour,
  lireIntention,
  memoriserIntention,
  messageErreur,
  nomSaisi,
  oublierIntention,
  prenomFournisseur,
  suiteSure,
} from "@/lib/connexionSociale";
import {
  ErreurConnexionSociale,
  choisirMonRole,
  fournisseursActifs,
  lancerConnexion,
  lierFournisseur,
  mesIdentites,
  monInscription,
  retirerIdentite,
} from "@/lib/connexionSocialeService";
import { echec, ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Connexion externe : où revenir", () => {
  it("n'accepte que des chemins internes, hors pages de connexion", () => {
    expect(suiteSure("/espace/agenda")).toBe("/espace/agenda");
    expect(suiteSure("/pros/atelier-lea/reserver?date=2026-12-01")).toBe("/pros/atelier-lea/reserver?date=2026-12-01");
    expect(suiteSure("https://ailleurs.test")).toBeNull();
    expect(suiteSure("//ailleurs.test")).toBeNull();
    expect(suiteSure("/\\ailleurs.test")).toBeNull();
    expect(suiteSure("/login")).toBeNull();
    expect(suiteSure("/register?role=pro")).toBeNull();
    expect(suiteSure("/connexion/retour")).toBeNull();
    expect(suiteSure("/espace\n")).toBe("/espace");
    expect(suiteSure("/a\u0000b")).toBeNull();
    expect(suiteSure(undefined)).toBeNull();
  });

  it("lit la page demandée avant la connexion (state.from du routeur)", () => {
    expect(cheminDepuisEtat({ from: { pathname: "/espace/clientes", search: "?q=lea", hash: "" } })).toBe("/espace/clientes?q=lea");
    expect(cheminDepuisEtat({ from: "/compte" })).toBe("/compte");
    expect(cheminDepuisEtat({ from: { pathname: "/login" } })).toBeNull();
    expect(cheminDepuisEtat(null)).toBeNull();
  });

  it("choisit la destination selon le rôle, la page demandée et la page d'arrivée", () => {
    expect(destinationApresConnexion({ role: "pro" })).toBe("/espace/agenda");
    expect(destinationApresConnexion({ role: "pro", pageArrivee: "/" })).toBe("/");
    expect(destinationApresConnexion({ role: "pro", pageArrivee: "/ailleurs" })).toBe("/espace/agenda");
    expect(destinationApresConnexion({ role: "pro", suite: "/espace/prestations" })).toBe("/espace/prestations");
    expect(destinationApresConnexion({ role: "client" })).toBe("/");
    expect(destinationApresConnexion({ role: "client", suite: "/pros/atelier-lea/reserver" })).toBe("/pros/atelier-lea/reserver");
    expect(destinationApresConnexion({ role: "client", suite: "/espace/agenda" })).toBe("/");
    expect(destinationApresConnexion({ role: null, suite: "https://ailleurs.test" })).toBe("/");
  });
});

describe("Connexion externe : intention mémorisée pendant le passage chez Google", () => {
  it("se relit au retour, puis s'oublie", () => {
    memoriserIntention({ action: "connexion", fournisseur: "google", role: "pro", suite: "/espace/agenda" }, 1000);
    expect(lireIntention(2000)).toEqual({ action: "connexion", fournisseur: "google", role: "pro", suite: "/espace/agenda", le: 1000 });
    oublierIntention();
    expect(lireIntention(2000)).toBeNull();
  });

  it("est ignorée après 30 minutes, ou si elle est invalide", () => {
    memoriserIntention({ action: "connexion", fournisseur: "google" }, 0);
    expect(lireIntention(31 * 60_000)).toBeNull();
    sessionStorage.setItem("prestia-connexion-sociale", "pas du json");
    expect(lireIntention()).toBeNull();
    sessionStorage.setItem("prestia-connexion-sociale", JSON.stringify({ action: "connexion", fournisseur: "myspace", le: Date.now() }));
    expect(lireIntention()).toBeNull();
  });

  it("accepte « cliente », la valeur de la page d'inscription", async () => {
    await lancerConnexion("google", { role: "cliente" });
    expect(lireIntention()).toMatchObject({ role: "client" });
    sessionStorage.setItem("prestia-connexion-sociale", JSON.stringify({ action: "connexion", fournisseur: "google", role: "cliente", le: 5 }));
    expect(lireIntention(10)?.role).toBe("client");
  });

  it("nettoie un rôle ou une page de retour douteux", () => {
    sessionStorage.setItem(
      "prestia-connexion-sociale",
      JSON.stringify({ action: "connexion", fournisseur: "google", role: "admin", suite: "https://ailleurs.test", le: 5 }),
    );
    expect(lireIntention(10)).toEqual({ action: "connexion", fournisseur: "google", role: undefined, suite: undefined, le: 5 });
  });

  it("un stockage indisponible ne bloque pas la connexion", () => {
    const casse = { getItem: () => { throw new Error("interdit"); }, setItem: () => { throw new Error("plein"); }, removeItem: () => { throw new Error("interdit"); } };
    expect(() => memoriserIntention({ action: "connexion", fournisseur: "google" }, 0, casse)).not.toThrow();
    expect(lireIntention(0, casse)).toBeNull();
    expect(() => oublierIntention(casse)).not.toThrow();
  });
});

describe("Connexion externe : erreurs", () => {
  it("lit l'erreur dans les paramètres ou dans le fragment de l'adresse", () => {
    expect(lireErreurRetour("?error=access_denied&error_description=The+user+denied", "")).toEqual({
      code: "access_denied",
      description: "The user denied",
    });
    expect(lireErreurRetour("", "#error=server_error&error_code=identity_already_exists&error_description=Identity+is+already+linked")).toEqual({
      code: "identity_already_exists",
      description: "Identity is already linked",
    });
    expect(lireErreurRetour("?code=abc", "")).toBeNull();
  });

  it("traduit les erreurs connues, sans jargon", () => {
    expect(messageErreur({ code: "access_denied" })).toBe("Vous avez annulé la connexion avec Google.");
    expect(messageErreur({ code: "access_denied" }, "google", "liaison")).toBe("Vous avez annulé la liaison avec Google.");
    expect(messageErreur({ description: "Identity is already linked to another user" })).toBe("Ce compte Google est déjà relié à un autre compte Prestia.");
    expect(messageErreur({ message: "Manual linking is disabled" })).toBe("La liaison de comptes n'est pas encore activée sur Prestia. Réessayez plus tard.");
    expect(messageErreur({ message: "Unsupported provider: provider is not enabled" })).toBe("La connexion avec Google n'est pas encore disponible.");
    expect(messageErreur({ code: "signup_disabled" })).toBe("Les inscriptions sont fermées pour le moment.");
    expect(messageErreur({ code: "single_identity_not_deletable" })).toBe("C'est votre seul moyen de connexion : il ne peut pas être retiré.");
    expect(messageErreur({ code: "server_error", description: "Unable to exchange external code" })).toBe(
      "La connexion avec Google n'a pas abouti. Réessayez dans un instant.",
    );
  });

  it("aucun message ne contient de point d'exclamation", () => {
    const codes = ["access_denied", "identity_already_exists", "manual_linking_disabled", "provider_disabled", "signup_disabled", "user_banned", "x"];
    for (const code of codes) for (const action of ["connexion", "liaison"] as const) expect(messageErreur({ code }, "google", action)).not.toContain("!");
  });

  it("libellés et prénom", () => {
    expect(libelleBouton("google")).toBe("Continuer avec Google");
    expect(libelleBouton("apple")).toBe("Continuer avec Apple");
    expect(libelleOuverture("apple")).toBe("Ouverture d'Apple…");
    expect(libelleOuverture("google")).toBe("Ouverture de Google…");
    expect(messageErreur({ code: "access_denied" }, "apple")).toBe("Vous avez annulé la connexion avec Apple.");
    expect(prenomFournisseur({ full_name: "Inès Moreau" })).toBe("Inès");
    expect(prenomFournisseur({ given_name: "Inès", full_name: "Inès Moreau" })).toBe("Inès");
    expect(prenomFournisseur({ name: "  " })).toBe("");
    expect(prenomFournisseur(null)).toBe("");
  });
});

describe("Connexion externe : Apple", () => {
  it("Apple ne donne pas le nom et impose son apparence", () => {
    expect(FOURNISSEURS.apple).toMatchObject({ nom: "Apple", donneLeNom: false, apparence: "noir-sur-blanc" });
    expect(FOURNISSEURS.google).toMatchObject({ donneLeNom: true, apparence: "icone" });
  });

  it("nettoie le nom saisi", () => {
    expect(nomSaisi("  Atelier   Zoé ")).toBe("Atelier Zoé");
    expect(nomSaisi("   ")).toBeNull();
    expect(nomSaisi("a".repeat(81))).toBeNull();
    expect(nomSaisi("a".repeat(80))).toHaveLength(80);
    expect(nomSaisi(42)).toBeNull();
  });

  it("le nom saisi à l'inscription voyage avec l'intention", async () => {
    await lancerConnexion("apple", { role: "pro", nom: " Atelier Zoé " });
    expect(sb.appelsAuth("signInWithOAuth")[0].params).toEqual({
      provider: "apple",
      options: { redirectTo: `${window.location.origin}/connexion/retour`, queryParams: undefined },
    });
    expect(lireIntention()).toMatchObject({ fournisseur: "apple", role: "pro", nom: "Atelier Zoé" });
  });

  it("le nom n'est envoyé à la base que s'il existe", async () => {
    sb.repondreRpc("choisir_mon_role", ok({ role: "pro", a_choisir: false }));
    await choisirMonRole("pro", "  Atelier Zoé ");
    await choisirMonRole("pro", "  ");
    await choisirMonRole("pro");
    expect(sb.appelsRpc("choisir_mon_role").map((a) => a.params)).toEqual([
      { p_role: "pro", p_nom: "Atelier Zoé" },
      { p_role: "pro" },
      { p_role: "pro" },
    ]);
    sb.repondreRpc("choisir_mon_role", echec("nom_invalide", "P0001"));
    await expect(choisirMonRole("pro", "Zoé")).rejects.toThrow("Ce nom est trop long : 80 caractères au plus.");
  });
});

describe("Connexion externe : appels à Supabase", () => {
  it("n'affiche que les fournisseurs activés dans Supabase", async () => {
    vi.stubEnv("VITE_SUPABASE_URL", "https://projet.supabase.test/");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "cle-publique");
    const recuperer = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ external: { google: false, email: true } }) });
    vi.stubGlobal("fetch", recuperer);
    expect(await fournisseursActifs()).toEqual([]);
    expect(recuperer).toHaveBeenCalledWith("https://projet.supabase.test/auth/v1/settings", { headers: { apikey: "cle-publique" } });

    recuperer.mockResolvedValue({ ok: true, json: async () => ({ external: { google: true } }) });
    expect(await fournisseursActifs()).toEqual(["google"]);
    recuperer.mockResolvedValue({ ok: true, json: async () => ({ external: { apple: true, google: false } }) });
    expect(await fournisseursActifs()).toEqual(["apple"]);
    recuperer.mockResolvedValue({ ok: true, json: async () => ({ external: { apple: true, google: true } }) });
    expect(await fournisseursActifs()).toEqual(["google", "apple"]);
  });

  it("réglages illisibles : le bouton reste proposé", async () => {
    vi.stubEnv("VITE_SUPABASE_URL", "https://projet.supabase.test");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "cle-publique");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("hors ligne")));
    expect(await fournisseursActifs()).toEqual(["google", "apple"]);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    expect(await fournisseursActifs()).toEqual(["google", "apple"]);
  });

  it("lance la connexion avec l'adresse de retour et garde l'intention", async () => {
    await lancerConnexion("google", { role: "pro", suite: "/espace/agenda" });
    expect(sb.appelsAuth("signInWithOAuth")[0].params).toEqual({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/connexion/retour`, queryParams: { prompt: "select_account" } },
    });
    expect(lireIntention()).toMatchObject({ action: "connexion", fournisseur: "google", role: "pro", suite: "/espace/agenda" });
  });

  it("un échec au départ est expliqué et ne laisse pas d'intention", async () => {
    sb.repondreAuth("signInWithOAuth", echec("Unsupported provider: provider is not enabled", "validation_failed"));
    await expect(lancerConnexion("google")).rejects.toThrow(new ErreurConnexionSociale("La connexion avec Google n'est pas encore disponible."));
    expect(lireIntention()).toBeNull();
  });

  it("relier Google revient sur la page Compte", async () => {
    await lierFournisseur("google");
    expect(sb.appelsAuth("linkIdentity")[0].params).toMatchObject({ provider: "google", options: { redirectTo: `${window.location.origin}/connexion/retour` } });
    expect(lireIntention()).toMatchObject({ action: "liaison", suite: "/compte" });

    sb.repondreAuth("linkIdentity", echec("Manual linking is disabled", "manual_linking_disabled"));
    await expect(lierFournisseur("google")).rejects.toThrow("La liaison de comptes n'est pas encore activée sur Prestia. Réessayez plus tard.");
  });

  it("lit l'inscription ; une base non migrée ne demande rien", async () => {
    sb.repondreRpc("mon_inscription", ok({ role: "client", a_choisir: true }));
    expect(await monInscription()).toEqual({ role: "client", aChoisir: true });
    sb.repondreRpc("mon_inscription", echec("Could not find the function public.mon_inscription", "PGRST202"));
    expect(await monInscription()).toEqual({ role: null, aChoisir: false });
    sb.repondreRpc("mon_inscription", echec("panne", "500"));
    await expect(monInscription()).rejects.toThrow("Votre compte n'a pas pu être vérifié. Réessayez dans un instant.");
  });

  it("enregistre le profil ; déjà choisi ailleurs : le rôle enregistré l'emporte", async () => {
    sb.repondreRpc("choisir_mon_role", ok({ role: "pro", a_choisir: false }));
    expect(await choisirMonRole("pro")).toBe("pro");
    expect(sb.appelsRpc("choisir_mon_role")[0].params).toEqual({ p_role: "pro" });

    sb.repondreRpc("choisir_mon_role", echec("deja_choisi", "P0001"));
    sb.repondreRpc("mon_inscription", ok({ role: "client", a_choisir: false }));
    expect(await choisirMonRole("pro")).toBe("client");

    sb.repondreRpc("choisir_mon_role", echec("panne", "500"));
    await expect(choisirMonRole("pro")).rejects.toThrow("Votre choix n'a pas pu être enregistré. Réessayez dans un instant.");
  });

  it("liste et retire les moyens de connexion", async () => {
    const google = { id: "g1", identity_id: "i-google", provider: "google", identity_data: { email: "ines@gmail.test" }, created_at: "2026-11-20T10:00:00Z" };
    sb.repondreAuth("getUserIdentities", ok({ identities: [{ id: "e1", identity_id: "i-email", provider: "email", identity_data: { email: "ines@exemple.fr" } }, google] }));
    const liste = await mesIdentites();
    expect(liste.map(({ brute: _b, ...i }) => i)).toEqual([
      { id: "i-email", fournisseur: "email", email: "ines@exemple.fr", depuis: null },
      { id: "i-google", fournisseur: "google", email: "ines@gmail.test", depuis: "2026-11-20T10:00:00Z" },
    ]);

    await retirerIdentite(liste[1]);
    expect(sb.appelsAuth("unlinkIdentity")[0].params).toBe(liste[1].brute);

    sb.repondreAuth("unlinkIdentity", echec("User must have at least 2 identities", "single_identity_not_deletable"));
    await expect(retirerIdentite(liste[1])).rejects.toThrow("C'est votre seul moyen de connexion : il ne peut pas être retiré.");
    sb.repondreAuth("unlinkIdentity", echec("panne"));
    await expect(retirerIdentite(liste[1])).rejects.toThrow("Le compte Google n'a pas pu être retiré. Réessayez dans un instant.");
  });
});
