import type { ReactNode } from "react";
import { Compagnon } from "@/components/decouverte/Compagnon";
import { cx } from "@/components/espace/EspaceUI";
import type { Humeur } from "@/lib/decouverte";

/**
 * Gloss qui parle : le compagnon et sa bulle. Gloss tient l'accueil du support.
 * `taille` : celle du compagnon ; sur téléphone, la bulle passe sous Gloss.
 */
export function GlossDit({
  humeur = "explique",
  taille = 88,
  children,
  className,
  ton = "clair",
}: {
  humeur?: Humeur;
  taille?: number;
  children: ReactNode;
  className?: string;
  ton?: "clair" | "doux";
}) {
  return (
    <div className={cx("flex items-start gap-3 sm:gap-4", className)}>
      <Compagnon humeur={humeur} taille={taille} decoratif className="flex-none" />
      <div
        className={cx(
          "relative min-w-0 flex-1 rounded-lg border p-4 sm:p-5",
          ton === "doux" ? "border-prune-soft bg-prune-soft/50" : "border-line bg-raised shadow-card",
          // Pointe de la bulle, tournée vers Gloss.
          "before:absolute before:left-[-7px] before:top-6 before:size-3 before:rotate-45 before:border-b before:border-l",
          ton === "doux" ? "before:border-prune-soft before:bg-[#F9EFF3]" : "before:border-line before:bg-raised",
        )}
      >
        {children}
      </div>
    </div>
  );
}
