import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TexteAvecLiens, deNom, estEmojiSeul, formatDateListe, formatJourFil, memeJour } from "@/components/messagerie/outils";
import { formatDuree, formatPrix, formatRelatif, lirePrix, normaliser, saisiePrix } from "@/lib/affichage";
import { initialeCompte, prenomCompte, urlAvatar } from "@/lib/compte";

const sansInsecables = (texte: string) => texte.replace(/[  ]/g, " ");

describe("prix et durées", () => {
  it("formate les prix sans centimes inutiles", () => {
    expect(sansInsecables(formatPrix(5500))).toBe("55 €");
    expect(sansInsecables(formatPrix(4250))).toBe("42,50 €");
  });

  it("lit une saisie de prix", () => {
    expect(lirePrix("42,5")).toBe(4250);
    expect(lirePrix("42.50 €")).toBe(4250);
    expect(lirePrix(" 55 ")).toBe(5500);
    expect(lirePrix("")).toBeNull();
    expect(lirePrix("12,345")).toBeNull();
    expect(lirePrix("-3")).toBeNull();
    expect(lirePrix("abc")).toBeNull();
  });

  it("prépare un prix pour un champ", () => {
    expect(saisiePrix(5500)).toBe("55");
    expect(saisiePrix(4250)).toBe("42,50");
  });

  it("formate les durées", () => {
    expect(formatDuree(45)).toBe("45 min");
    expect(formatDuree(60)).toBe("1 h");
    expect(formatDuree(90)).toBe("1 h 30");
    expect(formatDuree(125)).toBe("2 h 05");
  });

  it("dates relatives", () => {
    const maintenant = Date.parse("2026-11-22T12:00:00Z");
    expect(formatRelatif("2026-11-22T08:00:00Z", maintenant)).toBe("aujourd’hui");
    expect(formatRelatif("2026-11-24T12:00:00Z", maintenant)).toBe("après-demain");
    expect(formatRelatif("2026-11-01T12:00:00Z", maintenant)).toBe("il y a 3 semaines");
    expect(formatRelatif("2025-10-01T12:00:00Z", maintenant)).toBe("l’année dernière");
  });

  it("normalise pour la recherche", () => {
    expect(normaliser("  Élodie Bérénice ")).toBe("elodie berenice");
  });
});

describe("compte", () => {
  it("prend la première lettre du nom, sinon de l'e-mail", () => {
    expect(initialeCompte("Léa Martin", "x@y.fr")).toBe("L");
    expect(initialeCompte("élodie")).toBe("É");
    expect(initialeCompte("  2 Inès")).toBe("I");
    expect(initialeCompte("", null, "zoe@exemple.fr")).toBe("Z");
    expect(initialeCompte(undefined, "")).toBe("P");
  });

  it("garde le premier mot du nom pour saluer", () => {
    expect(prenomCompte("  Léa  Martin ")).toBe("Léa");
    expect(prenomCompte(null)).toBe("");
  });

  it("construit l'URL de la photo de compte", () => {
    // Un paramètre ajouté après « ? » (pour rafraîchir la photo) est accepté.
    expect(urlAvatar("avatars/u1.webp")).toMatch(/^https:\/\/stockage\.test\/portfolio\/avatars\/u1\.webp(\?.*)?$/);    expect(urlAvatar(null)).toBe("");
  });
});

describe("outils de la messagerie", () => {
  afterEach(() => vi.useRealTimers());

  it("élide devant une voyelle", () => {
    expect(deNom("Léa")).toBe("de Léa");
    expect(deNom("Atelier Cyp")).toBe("d'Atelier Cyp");
    expect(deNom("Inès")).toBe("d'Inès");
    expect(deNom("Éva")).toBe("d'Éva");
  });

  it("reconnaît les messages faits d'un à trois emojis", () => {
    expect(estEmojiSeul("👍")).toBe(true);
    expect(estEmojiSeul("💅✨ 💖")).toBe(true);
    expect(estEmojiSeul("👍🏽")).toBe(true);
    expect(estEmojiSeul("👍👍👍👍")).toBe(false);
    expect(estEmojiSeul("Merci 👍")).toBe(false);
    expect(estEmojiSeul("   ")).toBe(false);
    // Chiffres et # sont des « composants d'emoji » en Unicode : ce ne sont pas des emojis seuls.
    expect(estEmojiSeul("123")).toBe(false);
    expect(estEmojiSeul("#1")).toBe(false);
  });

  it("dates de la liste et du fil", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 22, 15, 0));
    expect(formatDateListe(new Date(2026, 10, 22, 14, 32).toISOString())).toBe("14:32");
    expect(formatDateListe(new Date(2026, 10, 21, 9, 0).toISOString())).toBe("Hier");
    expect(formatDateListe(new Date(2026, 10, 17, 9, 0).toISOString())).toBe("mar.");
    expect(formatDateListe(new Date(2026, 9, 12, 9, 0).toISOString())).toBe("12/10");
    expect(formatDateListe(new Date(2025, 9, 12, 9, 0).toISOString())).toBe("12/10/25");
    expect(formatJourFil(new Date(2026, 10, 22, 8, 0).toISOString())).toBe("Aujourd'hui");
    expect(formatJourFil(new Date(2026, 10, 21, 8, 0).toISOString())).toBe("Hier");
    expect(formatJourFil(new Date(2026, 10, 15, 8, 0).toISOString())).toBe("dimanche 15 novembre");
    expect(memeJour(new Date(2026, 10, 22, 0, 5).toISOString(), new Date(2026, 10, 22, 23, 55).toISOString())).toBe(true);
  });

  it("rend les liens cliquables sans interpréter de HTML", () => {
    render(
      <p data-testid="texte">
        <TexteAvecLiens texte="Voir https://www.prestia.fr/atelier. <b>gras</b> ?" classeLien="lien" />
      </p>,
    );
    const lien = screen.getByRole("link", { name: "prestia.fr/atelier" });
    expect(lien).toHaveAttribute("href", "https://www.prestia.fr/atelier");
    expect(lien).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(lien).toHaveAttribute("target", "_blank");
    // Le point final ne fait pas partie du lien, la balise reste du texte, espace insécable avant « ? ».
    expect(screen.getByTestId("texte").textContent).toBe("Voir prestia.fr/atelier. <b>gras</b> ?");
    expect(screen.getByTestId("texte").querySelector("b")).toBeNull();
  });
});
