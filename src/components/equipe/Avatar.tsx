import { initiale } from "@/lib/equipe";

/** Pastille de couleur avec l'initiale d'une personne de l'équipe. */
export function AvatarPersonne({ prenom, couleur, taille = 40, attenue = false }: { prenom: string; couleur: string; taille?: number; attenue?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="flex flex-none items-center justify-center rounded-full font-display font-semibold text-white"
      style={{ backgroundColor: couleur, width: taille, height: taille, fontSize: Math.round(taille * 0.42), opacity: attenue ? 0.45 : 1 }}
    >
      {initiale(prenom)}
    </span>
  );
}
