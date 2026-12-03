import { BoutonAjoutPhoto, useAjoutPhoto } from "@/components/signature/ajoutPhoto";
import type { PagePublique } from "@/lib/pagePubliqueService";
import { DISPOSITIONS_ENTETE, OPTIONS_ENTETE, changerDisposition, type ConfigSignature } from "@/lib/pageSignature";

type Props = { config: ConfigSignature; onChange: (config: ConfigSignature) => void; page: PagePublique; onReglerEntete: () => void };

/**
 * Photo d'accueil, en haut de l'éditeur : une photo ajoutée ici devient aussitôt celle de l'en-tête.
 * Si la disposition choisie n'affiche pas une photo unique (Épuré, Mosaïque, Centré), l'en-tête passe en « Grande photo ».
 * La photo rejoint aussi le portfolio (visible).
 */
export function PhotoAccueil({ config, onChange, page, onReglerEntete }: Props) {
  const peutAjouter = !!useAjoutPhoto();
  const { entete } = config;
  const unePhoto = OPTIONS_ENTETE[entete.disposition].photo === "une";
  const choisie = unePhoto
    ? (page.realisations.find((r) => r.id === entete.photoId) ?? page.realisations.find((r) => r.aLaUne) ?? page.realisations[0] ?? null)
    : null;
  const disposition = DISPOSITIONS_ENTETE.find((d) => d.valeur === entete.disposition)?.libelle ?? "";

  if (!peutAjouter) return null;

  function utiliser(photoId: string) {
    const base = unePhoto ? config : changerDisposition(config, "couverture");
    onChange({ ...base, entete: { ...base.entete, photoId } });
  }

  return (
    <section aria-labelledby="titre-photo-accueil" className="mx-3 mt-3 flex items-center gap-3 rounded-md border border-line p-3">
      <div
        aria-hidden="true"
        className="size-16 shrink-0 overflow-hidden rounded-md bg-gradient-to-br from-corail/40 to-prune/40"
        style={choisie ? { backgroundColor: choisie.couleur } : undefined}
      >
        {choisie && <img src={choisie.urlVignette || choisie.url} alt="" className="h-full w-full object-cover" />}
      </div>
      <div className="min-w-0 flex-1">
        <h2 id="titre-photo-accueil" className="text-small font-semibold text-ink">
          Photo d'accueil
        </h2>
        <p className="text-[12px] leading-snug text-ink-muted">
          {unePhoto
            ? `En-tête « ${disposition} ».`
            : `L'en-tête « ${disposition} » n'a pas de photo unique : il passera en « Grande photo ».`}{" "}
          <button type="button" onClick={onReglerEntete} className="font-semibold text-prune underline-offset-2 hover:underline">
            Régler l'en-tête
          </button>
        </p>
        <div className="mt-2">
          <BoutonAjoutPhoto forme="bandeau" texte={choisie ? "Changer la photo d'accueil" : "Ajouter une photo d'accueil"} onAjoutee={(r) => utiliser(r.id)} />
        </div>
      </div>
    </section>
  );
}
