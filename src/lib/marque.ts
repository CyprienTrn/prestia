/**
 * Éléments de la marque Prestia utilisables hors du logo complet (décors, repères) :
 * le mot « Prestia » et la goutte corail, dans le repère du logo (viewBox 0 0 444.14 122.59).
 * La goutte seule se dessine avec viewBox="336 -2 30 40".
 */
import { TRACE_ACCENT, TRACE_LETTRES, VIEWBOX_LOGO } from "@/components/marque/tracesLogo";

export const MOT_SYMBOLE = {
  lettres: TRACE_LETTRES,
  goutte: TRACE_ACCENT,
  viewBox: VIEWBOX_LOGO,
  viewBoxGoutte: "336 -2 30 40",
} as const;
