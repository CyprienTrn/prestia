import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { test as preparation, expect } from "@playwright/test";
import { clientAdmin, clientPublic, cleSession, lireSupabaseLocal } from "./outils/supabaseLocal";
import { COMPTES, DECOUVERTE_DISCRETE, DOSSIER_AUTH, FICHIER_DONNEES, MOT_DE_PASSE, fichierSession, type Donnees, type NomCompte } from "./outils/donnees";

/**
 * Prépare une base neuve avant les tests de bout en bout :
 * 1. remet Supabase local à zéro (migrations rejouées, seed.sql éventuel) ;
 * 2. crée les comptes de test, leurs profils, la fiche du pro et ses prestations ;
 * 3. enregistre une session par compte, pour ouvrir le navigateur déjà connecté.
 *
 * E2E_SANS_RESET=1 saute l'étape 1 (plus rapide quand on relance un seul test).
 */
preparation("préparer la base et les sessions", async ({ baseURL }) => {
  preparation.setTimeout(240_000);
  const { url } = lireSupabaseLocal();
  mkdirSync(DOSSIER_AUTH, { recursive: true });

  if (!process.env.E2E_SANS_RESET) {
    execSync("npx supabase db reset --local", { stdio: "inherit" });
  }

  const admin = clientAdmin();

  /* ---------------- Comptes et profils ---------------- */

  const utilisateurs = {} as Record<NomCompte, string>;
  for (const [cle, compte] of Object.entries(COMPTES) as Array<[NomCompte, (typeof COMPTES)[NomCompte]]>) {
    // Sans remise à zéro, le compte peut déjà exister : on le supprime pour repartir de zéro.
    const { data: liste } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const ancien = liste?.users.find((u) => u.email === compte.email);
    if (ancien) await admin.auth.admin.deleteUser(ancien.id);

    const { data, error } = await admin.auth.admin.createUser({
      email: compte.email,
      password: MOT_DE_PASSE,
      email_confirm: true,
      user_metadata: { role: compte.role, full_name: compte.nom },
    });
    expect(error, `création du compte ${compte.email}`).toBeNull();
    utilisateurs[cle] = data.user!.id;

    // Le projet crée peut-être déjà le profil à l'inscription : on le complète dans tous les cas.
    const { error: erreurProfil } = await admin
      .from("profiles")
      .upsert({ id: data.user!.id, role: compte.role, full_name: compte.nom }, { onConflict: "id" });
    expect(erreurProfil, `profil de ${compte.email}`).toBeNull();
  }

  /* ---------------- Fiche pro et prestations ---------------- */

  const slug = "atelier-e2e";
  const nomAtelier = "Atelier Camille";
  let { data: pro } = await admin.from("pros").select("id, slug, nom").eq("user_id", utilisateurs.pro).maybeSingle();
  if (!pro) {
    const { data, error } = await admin.from("pros").insert({ user_id: utilisateurs.pro, slug, nom: nomAtelier }).select("id, slug, nom").single();
    expect(error, "création de la fiche pro (si votre table pros exige d'autres colonnes, ajoutez-les ici)").toBeNull();
    pro = data;
  } else {
    await admin.from("pros").update({ slug, nom: nomAtelier }).eq("id", pro.id);
  }

  const prestations = {} as Donnees["prestations"];
  for (const [cle, ligne] of [
    ["pose", { nom: "Pose complète gel", prix_centimes: 5500, duree_minutes: 90 }],
    ["remplissage", { nom: "Remplissage gel", prix_centimes: 4200, duree_minutes: 75 }],
  ] as const) {
    const { data, error } = await admin.from("prestations").insert({ pro_id: pro!.id, ...ligne }).select("id").single();
    expect(error, `prestation ${ligne.nom}`).toBeNull();
    prestations[cle] = data!.id;
  }

  /* ---------------- Découverte ---------------- */

  // Accueil de Gloss déjà proposé et bulles automatiques coupées : les autres tests trouvent un espace
  // sans fenêtre par-dessus. e2e/decouverte.spec.ts remet le pro à zéro pour tester la découverte.
  {
    const { error } = await admin.from("decouverte").upsert(DECOUVERTE_DISCRETE(utilisateurs.pro), { onConflict: "user_id" });
    expect(error, "progression de la découverte (migration 20261130090000_decouverte.sql appliquée ?)").toBeNull();
  }

  const donnees: Donnees = { utilisateurs, pro: { id: pro!.id, slug, nom: nomAtelier }, prestations };
  writeFileSync(FICHIER_DONNEES, JSON.stringify(donnees, null, 2));

  /* ---------------- Sessions enregistrées ---------------- */

  for (const [cle, compte] of Object.entries(COMPTES) as Array<[NomCompte, (typeof COMPTES)[NomCompte]]>) {
    const { data, error } = await clientPublic().auth.signInWithPassword({ email: compte.email, password: MOT_DE_PASSE });
    expect(error, `connexion de ${compte.email}`).toBeNull();
    writeFileSync(
      fichierSession(cle),
      JSON.stringify({
        cookies: [],
        origins: [{ origin: new URL(baseURL!).origin, localStorage: [{ name: cleSession(), value: JSON.stringify(data.session) }] }],
      }),
    );
  }

  console.log(`Base prête sur ${url} : ${Object.keys(COMPTES).length} comptes, page publique /pros/${slug}.`);
});
