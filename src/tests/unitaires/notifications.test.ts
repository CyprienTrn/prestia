import { describe, expect, it } from "vitest";
import { CATALOGUE, categorieDe, quand } from "@/lib/notificationsService";

describe("catalogue des notifications", () => {
  it("chaque type est unique et rattaché à un rôle", () => {
    const types = CATALOGUE.map((c) => c.type);
    expect(new Set(types).size).toBe(types.length);
    expect(CATALOGUE.every((c) => c.type.startsWith(`${c.role}_`))).toBe(true);
  });

  it("seules les réservations, changements, rappels, confirmations et récompenses allument la pastille par défaut", () => {
    const discrets = CATALOGUE.filter((c) => c.defaut === "discret").map((c) => c.type).sort();
    expect(discrets).toEqual(["client_fidelite_points", "client_message", "pro_message", "pro_resume"]);
  });

  it("chaque rôle contient tous ses types avec un niveau par défaut", () => {
    const parRole = CATALOGUE.reduce(
      (acc, entree) => {
        acc[entree.role].push(entree.type);
        return acc;
      },
      { pro: [] as string[], client: [] as string[] },
    );
    expect(parRole.pro).toEqual([
      "pro_reservation",
      "pro_annulation",
      "pro_bon",
      "pro_message",
      "pro_resume",
    ]);
    expect(parRole.client).toEqual([
      "client_confirmation",
      "client_rappel",
      "client_changement",
      "client_fidelite_recompense",
      "client_fidelite_points",
      "client_message",
    ]);
  });

  it("catégorie d'un type, agenda par défaut pour un type inconnu", () => {
    expect(categorieDe("pro_message")).toBe("message");
    expect(categorieDe("client_fidelite_recompense")).toBe("fidelite");
    expect(categorieDe("pro_annulation")).toBe("changement");
    expect(categorieDe("type_futur")).toBe("agenda");
  });
});

describe("quand", () => {
  const maintenant = new Date(2026, 10, 22, 15, 0); // dimanche 22 novembre, 15 h
  const il = (minutes: number) => new Date(maintenant.getTime() - minutes * 60_000).toISOString();

  it("formule les moments récents", () => {
    expect(quand(il(0), maintenant)).toBe("À l'instant");
    expect(quand(il(5), maintenant)).toBe("Il y a 5 min");
    expect(quand(il(59), maintenant)).toBe("Il y a 59 min");
    expect(quand(il(120), maintenant)).toBe("Il y a 2 h");
  });

  it("puis le jour", () => {
    expect(quand(new Date(2026, 10, 22, 8, 5).toISOString(), maintenant)).toBe("Aujourd'hui à 08:05");
    expect(quand(new Date(2026, 10, 21, 18, 40).toISOString(), maintenant)).toBe("Hier à 18:40");
    expect(quand(new Date(2026, 10, 18, 10, 0).toISOString(), maintenant)).toBe("Mercredi");
    expect(quand(new Date(2026, 10, 12, 10, 0).toISOString(), maintenant)).toBe("12 nov.");
  });
});
