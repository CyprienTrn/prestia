import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { deconnecter } from "@/tests/outils/authFactice";
import { supabaseFactice } from "@/tests/outils/supabaseFactice";

class StockageLocalFactice implements Storage {
  private valeurs = new Map<string, string>();

  get length() {
    return this.valeurs.size;
  }

  clear() {
    this.valeurs.clear();
  }

  getItem(cle: string) {
    return this.valeurs.has(cle) ? this.valeurs.get(cle)! : null;
  }

  key(index: number) {
    return [...this.valeurs.keys()][index] ?? null;
  }

  removeItem(cle: string) {
    this.valeurs.delete(cle);
  }

  setItem(cle: string, valeur: string) {
    this.valeurs.set(cle, String(valeur));
  }
}

Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: new StockageLocalFactice(),
});

/* ------------------------------------------------------------------ */
/* Aucun accès réseau : Supabase et la session sont simulés partout.   */
/* ------------------------------------------------------------------ */

vi.mock("@/lib/supabase", async () => {
  const { supabaseFactice: client } = await import("@/tests/outils/supabaseFactice");
  return { supabase: client, default: client };
});

vi.mock("@/hooks/useAuth", async () => {
  const { authFactice: auth } = await import("@/tests/outils/authFactice");
  return { useAuth: () => auth.etat };
});

beforeEach(() => {
  supabaseFactice.reinitialiser();
  deconnecter();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/* ------------------------------------------------------------------ */
/* API du navigateur absentes de jsdom                                 */
/* ------------------------------------------------------------------ */

if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

class ObservateurFactice {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
window.IntersectionObserver ??= ObservateurFactice as unknown as typeof IntersectionObserver;
window.ResizeObserver ??= ObservateurFactice as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= function scrollIntoView() {};
Element.prototype.scrollTo ??= function scrollTo() {};
window.scrollTo = () => {};
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
  this.open = false;
};

Object.defineProperty(navigator, "clipboard", {
  configurable: true,
  value: { writeText: vi.fn(() => Promise.resolve()), readText: vi.fn(() => Promise.resolve("")) },
});
