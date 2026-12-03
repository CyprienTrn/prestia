import { cn } from "@/lib/cn";

type NailPhotoProps = {
  /** Couleur des capsules (teinte de la réalisation). */
  teinte: string;
  label: string;
  imageUrl?: string;
  nouveau?: boolean;
  className?: string;
  /** Taille des capsules. */
  variant?: "sm" | "lg";
};

const HAUTEURS = [0.7, 1, 0.9, 0.62];

/**
 * Emplacement de photo en attendant les vraies réalisations (Supabase Storage).
 * Le motif reprend la forme signature de la charte : la capsule verticale.
 */
export function NailPhoto({ teinte, label, imageUrl, nouveau, className, variant = "sm" }: NailPhotoProps) {
  const largeur = variant === "sm" ? 12 : 22;
  const hauteurMax = variant === "sm" ? 42 : 92;
  const nb = variant === "sm" ? 3 : 4;
  if (imageUrl) {
    return (
      <div className={cn("relative overflow-hidden bg-nude", className)}>
        <img src={imageUrl} alt={label} className="h-full w-full object-cover" loading="lazy" />
        {nouveau && (
          <span className="absolute left-2 top-2 rounded-full bg-corail px-2 py-0.5 text-[11px] font-semibold leading-4 text-ink">
            Nouveau
          </span>
        )}
      </div>
    );
  }

  return (
    <div role="img" aria-label={label} className={cn("relative flex items-end justify-center gap-1.5 overflow-hidden bg-nude", className)}>
      {HAUTEURS.slice(0, nb).map((h, i) => (
        <span
          key={i}
          aria-hidden="true"
          style={{
            width: largeur,
            height: Math.round(hauteurMax * h),
            backgroundColor: teinte,
            borderRadius: variant === "sm" ? largeur / 2 : `${largeur / 2}px ${largeur / 2}px 0 0`,
            marginBottom: variant === "sm" ? 16 : 0,
          }}
        />
      ))}
      {nouveau && (
        <span className="absolute left-2 top-2 rounded-full bg-corail px-2 py-0.5 text-[11px] font-semibold leading-4 text-ink">
          Nouveau
        </span>
      )}
    </div>
  );
}
