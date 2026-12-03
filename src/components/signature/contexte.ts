import { createContext, useContext } from "react";

/**
 * Titres choisis par le pro pour les sections existantes de la page publique (formule Signature).
 * Clés : identifiants des sections (« prestations », « disponibilites », « realisations », « infos »).
 * Hors Signature, le contexte est vide et chaque section garde son titre habituel.
 */
export type TitrePersonnalise = { titre?: string; sousTitre?: string };
export const TitresSections = createContext<Record<string, TitrePersonnalise>>({});

export const useTitrePersonnalise = (id: string) => useContext(TitresSections)[id];
