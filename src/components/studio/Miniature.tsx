import { useEffect, useRef } from "react";
import { FORMATS, type DocumentVisuel, type DonneesVisuel } from "@/lib/studio";
import { dessinerVisuel, type Images } from "@/lib/studioRendu";

/** Petit aperçu d'un document (choix des modèles), dessiné par le même moteur que l'export. */
export function Miniature({ doc, donnees, images, largeur = 150, version = 0 }: { doc: DocumentVisuel; donnees: DonneesVisuel; images: Images; largeur?: number; version?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { largeur: W, hauteur: H } = FORMATS[doc.format];
  const echelle = largeur / W;
  const ratio = typeof window !== "undefined" ? Math.min(2, window.devicePixelRatio || 1) : 1;

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const image = requestAnimationFrame(() => {
      ctx.setTransform(echelle * ratio, 0, 0, echelle * ratio, 0, 0);
      dessinerVisuel(ctx, doc, donnees, images);
    });
    return () => cancelAnimationFrame(image);
  }, [doc, donnees, images, echelle, ratio, version]);

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      width={Math.round(largeur * ratio)}
      height={Math.round(H * echelle * ratio)}
      className="block h-auto w-full"
      style={{ aspectRatio: `${W} / ${H}` }}
    />
  );
}
