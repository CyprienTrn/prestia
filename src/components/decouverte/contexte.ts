import { createContext } from "react";
import { ETAT_INITIAL, type EtatDecouverte, type ModeVisite } from "@/lib/decouverte";

export type ActionsDecouverte = {
  etat: EtatDecouverte;
  /** Progression chargée (rien n'est affiché avant, pour ne pas faire clignoter l'accueil). */
  pret: boolean;
  commencer: (mode: ModeVisite) => void;
  allerA: (etape: number) => void;
  quitter: () => void;
  terminer: () => void;
  plusTard: () => void;
  astuceVue: (id: string) => void;
  regleAstucesAuto: (actif: boolean) => void;
};

const rien = () => {};

/** Hors de l'espace pro : une découverte inerte (rien ne s'affiche, rien ne s'enregistre). */
export const DecouverteContexte = createContext<ActionsDecouverte>({
  etat: ETAT_INITIAL,
  pret: false,
  commencer: rien,
  allerA: rien,
  quitter: rien,
  terminer: rien,
  plusTard: rien,
  astuceVue: rien,
  regleAstucesAuto: rien,
});
