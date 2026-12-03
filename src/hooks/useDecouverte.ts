import { useContext } from "react";
import { DecouverteContexte } from "@/components/decouverte/contexte";

/** Progression de la découverte et actions (visite, astuces), dans l'espace pro. */
export const useDecouverte = () => useContext(DecouverteContexte);
