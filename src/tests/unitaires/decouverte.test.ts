import { beforeEach, describe, expect, it } from "vitest";
import { ASTUCES, ETAT_INITIAL, REPERES, VISITES, astucesDe, lireEtat, placerBulle } from "@/lib/decouverte";
import { enregistrerDecouverte, lireDecouverte } from "@/lib/decouverteService";
import { echec, ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

const ID = "a97564a4-27b6-4466-bf98-1c3379656575";

describe("Visites guidées", () => {
  it("propose une visite complète et une visite express plus courte", () => {
    expect(VISITES.complete.etapes.length).toBeGreaterThanOrEqual(12);
    expect(VISITES.express.etapes.length).toBeLessThan(VISITES.complete.etapes.length);
    expect(VISITES.express.etapes.length).toBeGreaterThanOrEqual(4);
  });

  it("commence par l'accueil de Gloss et se termine sur une action", () => {
    for (const visite of Object.values(VISITES)) {
      expect(visite.etapes[0].id).toBe("bienvenue");
      expect(visite.etapes[0].humeur).toBe("salut");
      const fin = visite.etapes[visite.etapes.length - 1];
      expect(fin.humeur).toBe("content");
      expect(fin.action?.vers).toMatch(/^\/espace\//);
    }
  });

  it("n'ouvre que des pages de l'espace pro", () => {
    for (const visite of Object.values(VISITES)) {
      for (const etape of visite.etapes) if (etape.route) expect(etape.route).toMatch(/^\/espace\//);
    }
  });

  it("couvre chaque rubrique dans la visite complète", () => {
    const routes = VISITES.complete.etapes.map((e) => e.route);
    for (const r of ["/espace/agenda", "/espace/prestations", "/espace/horaires", "/espace/reglages", "/espace/clientes", "/espace/fidelite", "/espace/abonnement"]) {
      expect(routes).toContain(r);
    }
  });

  it("passe par chaque page du menu de l'espace", () => {
    const routes = VISITES.complete.etapes.map((e) => e.route);
    for (const r of [
      "/espace/messages",
      "/espace/equipe",
      "/espace/personnaliser",
      "/espace/portfolio",
      "/espace/studio",
      "/espace/widget",
      "/espace/aide",
    ]) {
      expect(routes).toContain(r);
    }
  });

  it("ne revient jamais sur une page déjà quittée", () => {
    const routes = VISITES.complete.etapes.map((e) => e.route).filter((r): r is string => !!r);
    const vues = new Set<string>();
    routes.forEach((r, i) => {
      if (r !== routes[i - 1]) expect(vues.has(r)).toBe(false);
      vues.add(r);
    });
  });

  it("garde les essentiels dans la visite express", () => {
    const ids = VISITES.express.etapes.map((e) => e.id);
    expect(ids).toEqual(expect.arrayContaining(["prestations", "horaires", "page-publique", "agenda"]));
  });

  it("écrit des textes sans point d'exclamation", () => {
    const textes = [
      ...Object.values(VISITES).flatMap((v) => [v.libelle, v.description, ...v.etapes.flatMap((e) => [e.titre, e.texte])]),
      ...Object.values(ASTUCES).flatMap((l) => l.flatMap((a) => [a.titre, a.texte])),
    ];
    for (const t of textes) expect(t).not.toMatch(/!/);
  });

  it("utilise des sélecteurs valides", () => {
    const selecteurs = [
      ...Object.values(VISITES).flatMap((v) => v.etapes.flatMap((e) => e.cibles ?? [])),
      ...Object.values(ASTUCES).flatMap((l) => l.flatMap((a) => a.cibles ?? [])),
    ];
    for (const s of selecteurs) expect(() => document.querySelector(s)).not.toThrow();
    expect(REPERES.lienMenu("/espace/agenda")).toBe('nav[aria-label="Espace professionnel"] a[href="/espace/agenda"]');
  });
});

describe("Astuces", () => {
  it("ont des identifiants uniques", () => {
    const ids = Object.values(ASTUCES).flatMap((l) => l.map((a) => a.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("sont rattachées à la page ouverte, y compris ses sous-pages", () => {
    expect(astucesDe("/espace/prestations").map((a) => a.id)).toContain("prestations-duree");
    expect(astucesDe("/espace/messages/conv-1")).toBe(ASTUCES["/espace/messages"]);
    expect(astucesDe("/espace/prestationsxyz")).toEqual([]);
    expect(astucesDe("/compte")).toEqual([]);
  });

  it("existent sur les pages principales de l'espace", () => {
    for (const p of ["/espace/agenda", "/espace/prestations", "/espace/horaires", "/espace/reglages", "/espace/clientes"]) {
      expect(astucesDe(p).length).toBeGreaterThan(0);
    }
  });
});

describe("lireEtat", () => {
  it("renvoie l'état initial pour une valeur absente ou invalide", () => {
    expect(lireEtat(null)).toEqual(ETAT_INITIAL);
    expect(lireEtat("texte")).toEqual(ETAT_INITIAL);
    expect(lireEtat({ mode: "inconnu", etape: 4 })).toEqual(ETAT_INITIAL);
  });

  it("borne l'étape à la longueur de la visite", () => {
    expect(lireEtat({ mode: "express", etape: 99 }).etape).toBe(VISITES.express.etapes.length - 1);
    expect(lireEtat({ mode: "complete", etape: -3 }).etape).toBe(0);
    expect(lireEtat({ mode: "complete", etape: 2.5 }).etape).toBe(0);
  });

  it("dédoublonne les astuces lues et ignore les valeurs étrangères", () => {
    const etat = lireEtat({ astucesVues: ["a", "b", "a", 3, null], astucesAuto: false, proposeeLe: "2026-11-20T10:00:00Z" });
    expect(etat.astucesVues).toEqual(["a", "b"]);
    expect(etat.astucesAuto).toBe(false);
    expect(etat.proposeeLe).toBe("2026-11-20T10:00:00Z");
  });

  it("limite le nombre d'astuces lues gardées", () => {
    const vues = Array.from({ length: 400 }, (_, i) => `a${i}`);
    expect(lireEtat({ astucesVues: vues }).astucesVues).toHaveLength(300);
  });
});

describe("placerBulle", () => {
  const ecran = { largeur: 1200, hauteur: 800 };
  const bulle = { largeur: 380, hauteur: 220 };

  it("centre la bulle sans élément", () => {
    expect(placerBulle(null, bulle, ecran)).toEqual({ top: 290, left: 410, cote: "centre" });
  });

  it("pose la bulle sous l'élément quand il y a la place", () => {
    const p = placerBulle({ top: 100, left: 500, width: 200, height: 40 }, bulle, ecran);
    expect(p).toEqual({ top: 154, left: 410, cote: "dessous" });
  });

  it("pose la bulle au-dessus d'un élément en bas de l'écran", () => {
    const p = placerBulle({ top: 700, left: 500, width: 200, height: 40 }, bulle, ecran);
    expect(p.cote).toBe("dessus");
    expect(p.top).toBe(700 - 14 - 220);
  });

  it("ne sort jamais de l'écran sur les côtés", () => {
    expect(placerBulle({ top: 100, left: 0, width: 40, height: 40 }, bulle, ecran).left).toBe(16);
    expect(placerBulle({ top: 100, left: 1180, width: 20, height: 40 }, bulle, ecran).left).toBe(1200 - 380 - 16);
  });

  it("met la bulle à côté d'un élément haut comme l'écran (menu latéral)", () => {
    const p = placerBulle({ top: 0, left: 0, width: 240, height: 800 }, bulle, ecran);
    expect(p.left).toBe(254);
    expect(p.top).toBe(16);
  });

  it("revient au centre quand rien ne tient", () => {
    const p = placerBulle({ top: 0, left: 0, width: 1200, height: 800 }, bulle, ecran);
    expect(p.cote).toBe("centre");
  });
});

describe("Service de découverte", () => {
  beforeEach(() => localStorage.clear());

  it("lit la progression enregistrée en base", async () => {
    sb.repondreTable("decouverte", ok({ proposee_at: "2026-11-20T10:00:00Z", mode: "express", etape: 2, terminee_at: null, astuces_vues: ["agenda-telephone"], astuces_auto: false }));
    const etat = await lireDecouverte(ID);
    expect(etat).toEqual({ proposeeLe: "2026-11-20T10:00:00Z", mode: "express", etape: 2, termineeLe: null, astucesVues: ["agenda-telephone"], astucesAuto: false });
    const [r] = sb.requetes("decouverte");
    expect(r.filtres).toMatchObject({ user_id: ID });
  });

  it("renvoie l'état initial pour un nouveau compte", async () => {
    sb.repondreTable("decouverte", ok(null));
    expect(await lireDecouverte(ID)).toEqual(ETAT_INITIAL);
  });

  it("se replie sur le navigateur si la table ne répond pas", async () => {
    localStorage.setItem(`prestia-decouverte:${ID}`, JSON.stringify({ ...ETAT_INITIAL, proposeeLe: "2026-11-21T09:00:00Z", astucesVues: ["x"] }));
    sb.repondreTable("decouverte", echec("relation \"decouverte\" does not exist", "42P01"));
    const etat = await lireDecouverte(ID);
    expect(etat.proposeeLe).toBe("2026-11-21T09:00:00Z");
    expect(etat.astucesVues).toEqual(["x"]);
  });

  it("enregistre en base et dans le navigateur", async () => {
    sb.repondreTable("decouverte", ok(null));
    const etat = { ...ETAT_INITIAL, proposeeLe: "2026-11-22T08:00:00Z", mode: "complete" as const, etape: 3, astucesVues: ["a"] };
    await enregistrerDecouverte(ID, etat);
    const [r] = sb.requetes("decouverte");
    expect(r.action).toBe("upsert");
    expect(r.valeurs).toEqual({
      user_id: ID,
      proposee_at: "2026-11-22T08:00:00Z",
      mode: "complete",
      etape: 3,
      terminee_at: null,
      astuces_vues: ["a"],
      astuces_auto: true,
    });
    expect(JSON.parse(localStorage.getItem(`prestia-decouverte:${ID}`)!)).toEqual(etat);
  });
});
