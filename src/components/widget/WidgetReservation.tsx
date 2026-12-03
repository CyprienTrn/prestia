import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ModuleReservation, type EtatReservation, type PresentationReservation } from "@/components/reservation/ModuleReservation";
import { urlPolice, urlPoliceTexte } from "@/lib/pageSignature";
import type { DemandeReservation, RendezVousConfirme } from "@/lib/reservationService";
import { ATTRIBUT_WIDGET, FEUILLE_WIDGET, variablesWidget, type ConfigWidget } from "@/lib/widget";
import { origineApplication } from "@/lib/widgetService";

/** Charge une police Google une seule fois (les polices de l'application sont déjà là). */
function usePolice(url: string | null) {
  useEffect(() => {
    if (!url || document.querySelector(`link[data-police="${url}"]`)) return;
    const lien = document.createElement("link");
    lien.rel = "stylesheet";
    lien.href = url;
    lien.dataset.police = url;
    document.head.appendChild(lien);
  }, [url]);
}

type Props = {
  slug: string;
  config: ConfigWidget;
  /** Réservation (vraie, ou simulée dans l'aperçu). */
  reserver: (d: DemandeReservation) => Promise<RendezVousConfirme>;
  onEtape?: (etape: EtatReservation["etape"]) => void;
  onConfirme?: (rdv: RendezVousConfirme) => void;
  /** Bandeau au-dessus du parcours (aperçu). */
  bandeau?: string;
};

/**
 * Le parcours de réservation habillé par les réglages du widget.
 * Utilisé par la page /widget/:clé (sur le site du pro) et par l'aperçu de l'éditeur.
 */
export function WidgetReservation({ slug, config, reserver, onEtape, onConfirme, bandeau }: Props) {
  const { contenu, style } = config;
  const [tour, setTour] = useState(0);
  usePolice(urlPolice(style.police));
  usePolice(urlPoliceTexte(style.policeTexte));

  const presentation: Partial<PresentationReservation> = useMemo(
    () => ({
      titre: contenu.titre,
      sousTitre: contenu.sousTitre,
      enTete: contenu.enTete,
      etapes: contenu.etapes,
      recapitulatif: contenu.recapitulatif,
      prestations: contenu.prestations,
      durees: contenu.durees,
      descriptions: contenu.descriptions,
      promos: contenu.promos,
      categories: contenu.categories,
      messageConfirmation: contenu.messageConfirmation,
    }),
    [contenu],
  );

  // L'étape courante est signalée à chaque changement (le site d'accueil remonte jusqu'au widget).
  const derniere = useRef<string | null>(null);
  const suivre = useCallback(
    (etat: EtatReservation) => {
      if (etat.etape === derniere.current) return;
      derniere.current = etat.etape;
      onEtape?.(etat.etape);
    },
    [onEtape],
  );

  return (
    <div {...{ [ATTRIBUT_WIDGET]: "" }} data-theme={style.theme} style={variablesWidget(style) as CSSProperties} className="min-h-full">
      <style>{FEUILLE_WIDGET}</style>
      {bandeau && <p className="bg-[color:var(--teinte)] px-4 py-2 text-center text-small font-semibold text-white">{bandeau}</p>}
      <ModuleReservation
        key={tour}
        slug={slug}
        integre
        prestationId={contenu.prestationDepart}
        presentation={presentation}
        reserver={reserver}
        onChange={suivre}
        onConfirme={onConfirme}
        onRecommencer={contenu.recommencer ? () => ((derniere.current = null), setTour((t) => t + 1)) : undefined}
      />
      {contenu.marque && (
        <p className="pb-3 pt-1 text-center text-label font-normal tracking-normal text-ink-muted">
          Réservation en ligne par{" "}
          <a href={origineApplication()} target="_blank" rel="noopener" className="font-semibold text-ink-muted underline-offset-2 hover:underline">
            Prestia
          </a>
        </p>
      )}
    </div>
  );
}
