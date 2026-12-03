import { createContext, useContext } from "react";
import { GRILLE_DEFAUT, type GrilleSignature } from "@/lib/grilleReservation";

/** Apparence de la grille de réservation ; couleur null : celle de l'atelier. */
export type ApparenceGrille = { grille: GrilleSignature; couleur: string | null };

/** Sans fournisseur (page simple), la grille garde son apparence d'origine. */
export const ApparenceGrilleContexte = createContext<ApparenceGrille>({ grille: GRILLE_DEFAUT, couleur: null });

export const useApparenceGrille = () => useContext(ApparenceGrilleContexte);
