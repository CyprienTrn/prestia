import { describe, expect, it } from "vitest";
import { rendre, type LigneEmail } from "../../../supabase/functions/_shared/emails";
import {
  compteurEquipe,
  etatAcces,
  idsEnService,
  lienInvitation,
  messageEquipe,
  placeLibre,
  trierEquipe,
  type Collaborateur,
} from "@/lib/equipe";
import { depuisLigne, horairesDepuisJson } from "@/lib/equipeService";

const personne = (modifs: Partial<Collaborateur>): Collaborateur => ({
  id: "x",
  prenom: "X",
  nom: "",
  email: "",
  couleur: "#7A2E4D",
  titulaire: false,
  actif: true,
  reservable: true,
  toutesPrestations: true,
  prestations: [],
  horaires: null,
  ordre: 1,
  invitation: null,
  compteRelie: false,
  rejointLe: null,
  creeLe: "2026-11-01T10:00:00Z",
  ...modifs,
});

const CYP = personne({ id: "cyp", prenom: "Cyp", titulaire: true, ordre: 0 });
const LEA = personne({ id: "lea", prenom: "Léa", ordre: 1 });
const MAE = personne({ id: "mae", prenom: "Maé", ordre: 2 });
const JADE = personne({ id: "jade", prenom: "Jade", ordre: 2, creeLe: "2026-11-05T10:00:00Z" });

describe("équipe : limite de la formule", () => {
  it("ordre de l'équipe : titulaire, ordre choisi, ancienneté", () => {
    expect(trierEquipe([JADE, MAE, LEA, CYP]).map((p) => p.prenom)).toEqual(["Cyp", "Léa", "Maé", "Jade"]);
  });

  it("Essentiel : 3 personnes actives, titulaire compris ; les suivantes sont suspendues", () => {
    expect([...idsEnService([CYP, LEA, MAE, JADE], "essentiel")]).toEqual(["cyp", "lea", "mae"]);
    expect([...idsEnService([CYP, { ...LEA, actif: false }, MAE, JADE], "essentiel")]).toEqual(["cyp", "mae", "jade"]);
    expect(idsEnService([CYP, LEA, MAE, JADE], "signature").size).toBe(4);
    expect(placeLibre([CYP, LEA], "essentiel")).toBe(true);
    expect(placeLibre([CYP, LEA, MAE], "essentiel")).toBe(false);
    expect(placeLibre([CYP, LEA, { ...MAE, actif: false }], "essentiel")).toBe(true);
    expect(placeLibre([CYP, LEA, MAE], "signature")).toBe(true);
  });

  it("compteur", () => {
    expect(compteurEquipe([CYP], "essentiel")).toBe("1 personne sur 3");
    expect(compteurEquipe([CYP, LEA, { ...MAE, actif: false }], "essentiel")).toBe("2 personnes sur 3");
    expect(compteurEquipe([CYP, LEA, MAE, JADE], "signature")).toBe("4 personnes actives, sans limite");
  });
});

describe("équipe : accès à l'espace", () => {
  const maintenant = new Date("2026-12-02T10:00:00Z");
  it("état de l'invitation", () => {
    expect(etatAcces(CYP, maintenant)).toBe("titulaire");
    expect(etatAcces(LEA, maintenant)).toBe("sans_email");
    expect(etatAcces({ ...LEA, email: "lea@equipe.fr" }, maintenant)).toBe("a_inviter");
    expect(etatAcces({ ...LEA, email: "lea@equipe.fr", invitation: { cle: "k", expireLe: "2026-12-10T10:00:00Z" } }, maintenant)).toBe("invite");
    expect(etatAcces({ ...LEA, email: "lea@equipe.fr", invitation: { cle: "k", expireLe: "2026-11-30T10:00:00Z" } }, maintenant)).toBe("expire");
    expect(etatAcces({ ...LEA, compteRelie: true }, maintenant)).toBe("relie");
  });

  it("lien d'invitation et messages d'erreur", () => {
    expect(lienInvitation("abc", "https://prestia.fr")).toBe("https://prestia.fr/rejoindre/abc");
    expect(messageEquipe(new Error('P0001: limite_equipe'))).toMatch(/^La formule Essentiel compte 3 personnes actives au plus/);
    expect(messageEquipe({ message: "email_different" })).toBe("Ce lien a été envoyé à une autre adresse e-mail. Connectez-vous avec celle-ci.");
    expect(messageEquipe(new Error("boum"))).toBe("L'opération n'a pas abouti. Réessayez dans un instant.");
  });

  it("lecture d'une ligne de la base", () => {
    const c = depuisLigne({
      id: "lea",
      prenom: "Léa",
      nom: null,
      email: null,
      couleur: "#2F7A6B",
      titulaire: false,
      actif: true,
      reservable: false,
      toutes_prestations: false,
      horaires_semaine: { "1": { ouvert: true, plages: [{ debut: "13:00", fin: "19:00" }] } },
      ordre: 1,
      invitation_cle: "k",
      invitation_expire_le: "2026-12-10T10:00:00Z",
      user_id: null,
      rejoint_le: null,
      created_at: "2026-11-01T10:00:00Z",
      collaborateur_prestations: [{ prestation_id: "p1" }],
    });
    expect(c).toMatchObject({ nom: "", email: "", reservable: false, toutesPrestations: false, prestations: ["p1"], invitation: { cle: "k" }, compteRelie: false });
    expect(c.horaires?.[1]).toEqual({ ouvert: true, plages: [{ debut: 780, fin: 1140 }] });
    expect(c.horaires?.[0].ouvert).toBe(false);
    expect(horairesDepuisJson(null)).toBeNull();
  });
});

describe("équipe : e-mail d'invitation", () => {
  const ligne: LigneEmail = {
    id: "e1",
    type: "equipe_invitation",
    destinataire: "lea@equipe.fr",
    cle_groupe: null,
    jeton: "4f2c7c1e-0000-4000-8000-000000000001",
    donnees: {
      atelier: { nom: "Atelier Cyp" },
      invitation: { prenom: "Léa", cle: "abc123", expire_le: "2026-12-16T10:00:00Z", invitant: "Cyp Durand" },
    },
  };

  it("objet, lien personnel et date d'expiration, sans point d'exclamation", () => {
    const r = rendre([ligne], { site: "https://prestia.fr" });
    expect(r.sujet).toBe("Atelier Cyp vous invite à rejoindre son équipe");
    expect(r.texte).toContain("Bonjour Léa, Cyp Durand vous invite à rejoindre l'équipe de Atelier Cyp sur Prestia.");
    const sansInvitant = rendre([{ ...ligne, donnees: { ...ligne.donnees, invitation: { ...ligne.donnees.invitation!, invitant: null } } }], { site: "https://prestia.fr" });
    expect(sansInvitant.texte).toContain("Bonjour Léa, Atelier Cyp vous invite à rejoindre son équipe sur Prestia.");
    expect(r.html).toContain("https://prestia.fr/rejoindre/abc123");
    expect(r.texte).toContain("valable jusqu'au mercredi 16 décembre");
    expect(r.sujet + r.texte).not.toContain("!");
  });
});
