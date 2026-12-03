import { createContext, useContext, useId, useRef, useState } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { ajouterRealisation, type EtapeEnvoi, type Realisation } from "@/lib/portfolioService";
import type { PagePublique, RealisationPublique } from "@/lib/pagePubliqueService";

/**
 * Ajout d'une photo depuis l'éditeur de la page publique : la photo rejoint le portfolio (visible)
 * et peut être choisie aussitôt. Sans fournisseur (aperçus, tests isolés), le bouton n'apparaît pas.
 */
export type AjouterPhoto = (fichier: File, onEtape?: (etape: EtapeEnvoi) => void) => Promise<RealisationPublique>;
export const AjoutPhotoContexte = createContext<AjouterPhoto | null>(null);
export const useAjoutPhoto = () => useContext(AjoutPhotoContexte);

export const versPublique = (r: Realisation): RealisationPublique => ({
  id: r.id,
  url: r.url,
  urlVignette: r.urlVignette || r.url,
  largeur: r.largeur,
  hauteur: r.hauteur,
  couleur: r.couleur,
  legende: r.legende,
  prestationId: r.prestationId,
  aLaUne: r.aLaUne,
  creeLe: r.creeLe,
});

/** Envoie la photo, l'ajoute à la page en cache (en tête de liste) et rafraîchit le portfolio. */
export function creerAjoutPhoto(proId: string, slug: string, queryClient: QueryClient): AjouterPhoto {
  return async (fichier, onEtape) => {
    const realisation = versPublique(await ajouterRealisation(proId, fichier, { visible: true, onEtape }));
    queryClient.setQueryData<PagePublique | null>(["page-publique", slug.toLowerCase()], (avant) =>
      avant ? { ...avant, realisations: [realisation, ...avant.realisations.filter((r) => r.id !== realisation.id)] } : avant,
    );
    void queryClient.invalidateQueries({ queryKey: ["realisations", proId] });
    return realisation;
  };
}

const LIBELLES: Record<EtapeEnvoi, string> = {
  preparation: "Préparation…",
  envoi: "Envoi…",
  enregistrement: "Enregistrement…",
};

/**
 * Bouton « Ajouter une photo ».
 * tuile : case carrée glissée dans une grille de photos ; bandeau : bouton pleine largeur (aucune photo encore).
 */
export function BoutonAjoutPhoto({
  onAjoutee,
  forme = "tuile",
  texte = "Ajouter une photo",
}: {
  onAjoutee: (r: RealisationPublique) => void;
  forme?: "tuile" | "bandeau";
  texte?: string;
}) {
  const ajouter = useAjoutPhoto();
  const champ = useRef<HTMLInputElement>(null);
  const idErreur = useId();
  const [etape, setEtape] = useState<EtapeEnvoi | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  if (!ajouter) return null;

  const envoyer = async (fichier: File | undefined) => {
    if (!fichier) return;
    setErreur(null);
    setEtape("preparation");
    try {
      onAjoutee(await ajouter(fichier, setEtape));
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "La photo n'a pas pu être ajoutée.");
    } finally {
      setEtape(null);
      if (champ.current) champ.current.value = "";
    }
  };

  const libelle = etape ? LIBELLES[etape] : texte;
  const icone = (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );

  return (
    <div className={forme === "tuile" ? "contents" : "grid gap-1"}>
      <input
        ref={champ}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="ajout-photo-fichier"
        onChange={(e) => void envoyer(e.target.files?.[0])}
      />
      <button
        type="button"
        disabled={!!etape}
        aria-busy={!!etape}
        aria-describedby={erreur ? idErreur : undefined}
        onClick={() => champ.current?.click()}
        className={
          forme === "tuile"
            ? "flex aspect-square flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-line bg-surface p-1 text-center text-[11px] font-semibold leading-tight text-prune transition-colors hover:border-prune disabled:cursor-wait disabled:opacity-70"
            : "flex min-h-11 items-center justify-center gap-2 rounded-md border border-dashed border-line bg-surface px-4 py-2.5 text-small font-semibold text-prune transition-colors hover:border-prune disabled:cursor-wait disabled:opacity-70"
        }
      >
        {etape ? <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-prune/30 border-t-prune" /> : icone}
        {libelle}
      </button>
      {erreur && (
        <p id={idErreur} role="alert" className={forme === "tuile" ? "col-span-full text-small text-alerte" : "text-small text-alerte"}>
          {erreur}
        </p>
      )}
    </div>
  );
}
