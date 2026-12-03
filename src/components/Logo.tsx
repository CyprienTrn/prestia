import { Link } from "react-router";
import { LogoPrestia } from "@/components/marque/LogoPrestia";

type Props = {
  /** Destination du lien (accueil par défaut). null : logo seul, sans lien. */
  href?: string | null;
  /**
   * auto (défaut) : lettres de la couleur du texte autour — encre sur fond clair, blanc sur fond prune.
   * encre / blanc : couleur imposée.
   */
  ton?: "auto" | "encre" | "blanc";
  /** Hauteur du logo (classe Tailwind), 28 px par défaut. */
  className?: string;
  /** Propriétés d'anciennes versions du composant : acceptées, sans effet. */
  [ancienne: string]: unknown;
};

/** Logo Prestia, avec lien vers l'accueil. */
export function Logo({ href = "/", ton = "auto", className = "h-7" }: Props) {
  if (href === null) return <LogoPrestia ton={ton} className={className} />;
  return (
    <Link to={href} aria-label="Prestia, accueil" className="inline-flex shrink-0 items-center rounded-sm text-inherit no-underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-prune [&>svg]:pointer-events-none">
      <LogoPrestia ton={ton} className={className} titre={null} />
    </Link>
  );
}
