import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileEnvois, IconeEtoile, useEnvoisPhotos } from "@/components/espace/EnvoisPhotos";
import { Badge, IconePlus, boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { RealisationPanneau } from "@/components/espace/RealisationPanneau";
import { listRealisationsCliente } from "@/lib/portfolioService";

/**
 * P1 — photos rattachées à la fiche client (onglet Fiche technique).
 * Ajoutées depuis la fiche, elles sont privées par défaut : la pro choisit ensuite de les publier.
 */
export function PhotosCliente({ proId, clienteId }: { proId: string; clienteId: string }) {
  const { data: photos = [], isLoading } = useQuery({
    queryKey: ["realisations-cliente", clienteId],
    queryFn: () => listRealisationsCliente(clienteId),
  });
  const { envois, ajouter, retirer } = useEnvoisPhotos(proId, { clienteId, visible: false });
  const [editionId, setEditionId] = useState<string | null>(null);
  const champ = useRef<HTMLInputElement>(null);
  const edition = photos.find((p) => p.id === editionId) ?? null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-small font-semibold text-ink">Photos de ses poses</p>
          <p className="text-small text-ink-muted">Privées par défaut. Publiez-les depuis la photo pour les montrer sur votre page.</p>
        </div>
        <button type="button" className={cx(boutonSecondaire, "h-10")} onClick={() => champ.current?.click()}>
          <IconePlus taille={16} />
          Ajouter
        </button>
        <input
          ref={champ}
          type="file"
          accept="image/*,.heic,.heif"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            if (e.target.files) ajouter(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      <FileEnvois envois={envois} onRetirer={retirer} />

      {isLoading ? (
        <div aria-hidden="true" className="grid animate-pulse grid-cols-3 gap-2 sm:grid-cols-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="aspect-square rounded-md bg-nude" />
          ))}
        </div>
      ) : photos.length === 0 ? (
        <p className="rounded-md border border-dashed border-line bg-surface px-4 py-4 text-center text-small text-ink-muted">
          Aucune photo pour ce client.
        </p>
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((photo) => (
            <li key={photo.id} className="relative">
              <button
                type="button"
                onClick={() => setEditionId(photo.id)}
                aria-label={`Ouvrir ${photo.legende || "la photo"}`}
                className="block w-full overflow-hidden rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
                style={{ backgroundColor: photo.couleur }}
              >
                <img src={photo.urlVignette} alt="" loading="lazy" className="aspect-square w-full object-cover" />
              </button>
              <span className="pointer-events-none absolute left-1.5 top-1.5 flex gap-1">
                {photo.visible ? <Badge ton="sauge">Publiée</Badge> : null}
                {photo.aLaUne && (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-raised">
                    <IconeEtoile pleine taille={14} />
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {edition && <RealisationPanneau key={edition.id} proId={proId} realisation={edition} onFermer={() => setEditionId(null)} />}
    </div>
  );
}
