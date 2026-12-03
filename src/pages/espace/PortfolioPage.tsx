import { useRef, useState, type DragEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { FileEnvois, IconeEtoile, useEnvoisPhotos } from "@/components/espace/EnvoisPhotos";
import {
  Badge,
  Capsules,
  EtatCarte,
  IconeChevronGauche,
  IconePlus,
  PageHeader,
  boutonIconeDiscret,
  cx,
} from "@/components/espace/EspaceUI";
import { RealisationPanneau, invaliderRealisations } from "@/components/espace/RealisationPanneau";
import { useMyPro } from "@/hooks/useMyPro";
import { useTitle } from "@/hooks/useTitle";
import { listPrestations } from "@/lib/prestationsService";
import {
  MAX_A_LA_UNE,
  listRealisations,
  modifierRealisation,
  reordonnerUne,
  type Realisation,
} from "@/lib/portfolioService";
import { PageLoader } from "@/components/ui/PageLoader";

type Filtre = "toutes" | "publiees" | "masquees";

const CONSEILS = [
  "Lumière du jour, près d'une fenêtre, sans flash.",
  "Fond neutre et uni, sans objet autour des mains.",
  "Mains détendues, ongles bien nets au premier plan.",
];

export function PortfolioPage() {
  useTitle("Portfolio");
  const { data: pro, isLoading: chargementPro, error: erreurPro } = useMyPro();
  const proId = pro?.id;
  const queryClient = useQueryClient();
  const cle = ["realisations", proId];

  const { data: realisations = [], isLoading, error, refetch, isFetching } = useQuery({
    queryKey: cle,
    queryFn: () => listRealisations(proId as string),
    enabled: !!proId,
  });
  const { data: prestations = [] } = useQuery({
    queryKey: ["prestations", proId],
    queryFn: () => listPrestations(proId as string),
    enabled: !!proId,
  });

  const { envois, ajouter, retirer } = useEnvoisPhotos(proId);
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  const [editionId, setEditionId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [survol, setSurvol] = useState(false);
  const profondeurSurvol = useRef(0);
  const champFichiers = useRef<HTMLInputElement>(null);

  const une = realisations.filter((r) => r.aLaUne);
  const edition = realisations.find((r) => r.id === editionId) ?? null;
  const nomPrestation = (id: string | null) => (id ? prestations.find((p) => p.id === id)?.nom : undefined);

  function informer(texte: string) {
    setMessage(texte);
    window.setTimeout(() => setMessage(null), 4000);
  }

  async function basculerUne(realisation: Realisation) {
    if (!proId) return;
    if (!realisation.aLaUne && une.length >= MAX_A_LA_UNE) {
      informer(`${MAX_A_LA_UNE} photos à la une au maximum : retirez-en une d'abord.`);
      return;
    }
    const aLaUne = !realisation.aLaUne;
    queryClient.setQueryData<Realisation[]>(cle, (liste) =>
      liste?.map((r) => (r.id === realisation.id ? { ...r, aLaUne, ordreUne: une.length } : r)),
    );
    try {
      await modifierRealisation(realisation.id, { aLaUne, visible: aLaUne ? true : realisation.visible, ...(aLaUne ? { ordreUne: une.length } : {}) });
    } catch (e) {
      informer(e instanceof Error ? e.message : "La modification n'a pas abouti.");
    } finally {
      invaliderRealisations(queryClient, proId);
    }
  }

  async function deplacerUne(index: number, sens: -1 | 1) {
    if (!proId) return;
    const cible = index + sens;
    if (cible < 0 || cible >= une.length) return;
    const ordre = [...une];
    [ordre[index], ordre[cible]] = [ordre[cible], ordre[index]];
    queryClient.setQueryData<Realisation[]>(cle, (liste) => {
      if (!liste) return liste;
      const autres = liste.filter((r) => !r.aLaUne);
      return [...ordre.map((r, i) => ({ ...r, ordreUne: i })), ...autres];
    });
    try {
      await reordonnerUne(ordre.map((r) => r.id));
    } catch {
      informer("Le nouvel ordre n'a pas été enregistré.");
    } finally {
      invaliderRealisations(queryClient, proId);
    }

  }

  async function choisirPresentation(realisation: Realisation) {
    if (!proId) return;
    const index = une.findIndex((photo) => photo.id === realisation.id);
    if (index <= 0) return;
    const ordre = [realisation, ...une.filter((photo) => photo.id !== realisation.id)];
    queryClient.setQueryData<Realisation[]>(cle, (liste) => {
      if (!liste) return liste;
      const autres = liste.filter((photo) => !photo.aLaUne);
      return [...ordre.map((photo, i) => ({ ...photo, ordreUne: i })), ...autres];
    });
    try {
      await reordonnerUne(ordre.map((photo) => photo.id));
    } catch (e) {
      informer(e instanceof Error ? e.message : "La photo de présentation n'a pas été modifiée.");
    } finally {
      invaliderRealisations(queryClient, proId);
    }
  }

  /* ---------- Glisser-déposer sur toute la page ---------- */
  const contientFichiers = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");
  const glisser = {
    onDragEnter: (e: DragEvent) => {
      if (!contientFichiers(e)) return;
      e.preventDefault();
      profondeurSurvol.current += 1;
      setSurvol(true);
    },
    onDragOver: (e: DragEvent) => {
      if (contientFichiers(e)) e.preventDefault();
    },
    onDragLeave: (e: DragEvent) => {
      if (!contientFichiers(e)) return;
      profondeurSurvol.current -= 1;
      if (profondeurSurvol.current <= 0) setSurvol(false);
    },
    onDrop: (e: DragEvent) => {
      if (!contientFichiers(e)) return;
      e.preventDefault();
      profondeurSurvol.current = 0;
      setSurvol(false);
      ajouter(e.dataTransfer.files);
    },
  };

  if (chargementPro || isLoading) return <PageLoader variant="portfolio" pleinEcran={false} />;

  if (erreurPro || error || !proId) {
    return (
      <main className="px-4 py-16 sm:px-6">
        <EtatCarte
          ton="alerte"
          titre="Votre portfolio n'a pas pu être chargé"
          action={
            <Button type="button" onClick={() => refetch()} disabled={isFetching}>
              {isFetching ? "Nouvelle tentative…" : "Réessayer"}
            </Button>
          }
        >
          Vérifiez votre connexion puis réessayez.
        </EtatCarte>
      </main>
    );
  }

  const vide = realisations.length === 0;
  const comptes = {
    toutes: realisations.length,
    publiees: realisations.filter((r) => r.visible).length,
    masquees: realisations.filter((r) => !r.visible).length,
  };
  const affichees = [...realisations]
    .filter((r) => (filtre === "publiees" ? r.visible : filtre === "masquees" ? !r.visible : true))
    .sort((a, b) => b.creeLe.localeCompare(a.creeLe));

  const choisirFichiers = () => champFichiers.current?.click();
  const boutonAjouter = (
    <Button type="button" onClick={choisirFichiers}>
      <span className="inline-flex items-center gap-2">
        <IconePlus taille={18} />
        Ajouter des photos
      </span>
    </Button>
  );

  return (
    <main className="relative px-4 py-6 sm:px-6" {...glisser}>
      <div className="mx-auto max-w-[1180px]">
        <PageHeader
          titre="Portfolio"
          description="Vos plus belles poses, sur votre page publique. Les photos à la une apparaissent en premier."
          actions={!vide && <div className="hidden sm:block">{boutonAjouter}</div>}
        />

        <input
          ref={champFichiers}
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

        <div className="mt-6 space-y-6">
          {message && (
            <p role="status" className="rounded-md border border-line bg-raised px-4 py-3 text-small text-ink shadow-card">
              {message}
            </p>
          )}

          <FileEnvois envois={envois} onRetirer={retirer} />

          {vide ? (
            <ZoneVide onChoisir={choisirFichiers} />
          ) : (
            <>
              <SectionUne
                une={une}
                onOuvrir={(r) => setEditionId(r.id)}
                onRetirer={basculerUne}
                onDeplacer={deplacerUne}
                onChoisirPresentation={choisirPresentation}
              />

              <section aria-labelledby="titre-toutes">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <h2 id="titre-toutes" className="font-display text-title-2 text-ink">
                    Toutes vos réalisations
                  </h2>
                  <div role="group" aria-label="Filtrer" className="inline-flex rounded-full bg-nude p-1">
                    {(
                      [
                        ["toutes", "Toutes"],
                        ["publiees", "Publiées"],
                        ["masquees", "Masquées"],
                      ] as const
                    ).map(([valeur, libelle]) => (
                      <button
                        key={valeur}
                        type="button"
                        aria-pressed={filtre === valeur}
                        onClick={() => setFiltre(valeur)}
                        className={cx(
                          "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-small transition-colors sm:px-4",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                          filtre === valeur ? "bg-raised font-semibold text-ink shadow-card" : "text-ink hover:text-prune",
                        )}
                      >
                        {libelle}
                        <span className="tabular-nums text-ink-muted">{comptes[valeur]}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {affichees.length === 0 ? (
                  <p className="mt-4 rounded-lg border border-dashed border-line bg-surface px-4 py-8 text-center text-ink-muted">
                    {filtre === "masquees" ? "Aucune photo masquée." : "Aucune photo publiée pour le moment."}
                  </p>
                ) : (
                  <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {affichees.map((r) => (
                      <TuileRealisation
                        key={r.id}
                        realisation={r}
                        sousTitre={r.legende || nomPrestation(r.prestationId)}
                        onOuvrir={() => setEditionId(r.id)}
                        onEtoile={() => basculerUne(r)}
                      />
                    ))}
                  </ul>
                )}
              </section>

              <Conseils />
            </>
          )}
        </div>

        {!vide && (
          <div className="sticky bottom-0 z-10 -mx-4 mt-6 border-t border-line bg-raised px-4 py-3 sm:hidden [&_button]:w-full">
            {boutonAjouter}
          </div>
        )}
      </div>

      {/* Voile de dépôt */}
      {survol && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[rgba(251,247,244,0.92)] p-6">
          <div className="flex flex-col items-center gap-4 rounded-lg border-2 border-dashed border-prune bg-raised px-10 py-8 text-center shadow-card">
            <Capsules />
            <p className="font-display text-title-2 text-ink">Déposez vos photos ici</p>
            <p className="text-small text-ink-muted">Elles sont redimensionnées et nettoyées de leurs métadonnées avant l'envoi.</p>
          </div>
        </div>
      )}

      {edition && <RealisationPanneau key={edition.id} proId={proId} realisation={edition} onFermer={() => setEditionId(null)} />}
    </main>
  );
}

/* ================================================================== */
/* À la une : la capsule, forme signature de la charte, sert de cadre  */
/* ================================================================== */

function SectionUne({
  une,
  onOuvrir,
  onRetirer,
  onDeplacer,
  onChoisirPresentation,
}: {
  une: Realisation[];
  onOuvrir: (r: Realisation) => void;
  onRetirer: (r: Realisation) => void;
  onDeplacer: (index: number, sens: -1 | 1) => void;
  onChoisirPresentation: (r: Realisation) => void;
}) {
  const vides = Math.max(0, MAX_A_LA_UNE - une.length);
  return (
    <section aria-labelledby="titre-une" className="rounded-lg border border-line bg-raised p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="titre-une" className="font-display text-title-2 text-ink">
          À la une
        </h2>
        <Badge ton={une.length === MAX_A_LA_UNE ? "corail" : "nude"}>
          {une.length}/{MAX_A_LA_UNE}
        </Badge>
      </div>
      <p className="mt-1 text-small text-ink-muted">
        Elles ouvrent votre portfolio sur votre page publique, dans cet ordre. Touchez l'étoile d'une photo pour l'ajouter.
      </p>

      <ol className="-mx-4 mt-5 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        {une.map((r, index) => (
          <li key={r.id} className="w-[124px] flex-none sm:w-[140px]">
            <button
              type="button"
              onClick={() => onOuvrir(r)}
              aria-label={`Modifier la photo ${index + 1} à la une${r.legende ? ` : ${r.legende}` : ""}`}
              className="relative block aspect-[3/4] w-full overflow-hidden rounded-b-[20px] rounded-t-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2"
              style={{ backgroundColor: r.couleur }}
            >
              <img src={r.urlVignette} alt="" loading="lazy" className={cx("h-full w-full object-cover", !r.visible && "opacity-50")} />
              <span className="absolute bottom-2 left-2 flex h-6 min-w-[24px] items-center justify-center rounded-full bg-raised px-1.5 text-label tabular-nums text-ink">
                {index + 1}
              </span>
              {!r.visible && (
                <span className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-center">
                  <Badge ton="contour">Masquée</Badge>
                </span>
              )}
            </button>
            <div className="mt-2 flex items-center justify-center gap-0.5">
              <button
                type="button"
                aria-label={index === 0 ? "Photo de présentation actuelle" : "Choisir comme photo de présentation"}
                className={cx("px-2 text-[11px] font-semibold", index === 0 ? "text-prune" : "text-ink-muted hover:text-prune")}
                onClick={() => onChoisirPresentation(r)}
              >
                {index === 0 ? "Présentation" : "Choisir"}
              </button>
              <button type="button" aria-label="Avancer" className={boutonIconeDiscret} disabled={index === 0} onClick={() => onDeplacer(index, -1)}>
                <IconeChevronGauche taille={16} />
              </button>
              <button type="button" aria-label="Retirer de la une" className={boutonIconeDiscret} onClick={() => onRetirer(r)}>
                <IconeEtoile pleine />
              </button>
              <button
                type="button"
                aria-label="Reculer"
                className={boutonIconeDiscret}
                disabled={index === une.length - 1}
                onClick={() => onDeplacer(index, 1)}
              >
                <span className="inline-flex rotate-180">
                  <IconeChevronGauche taille={16} />
                </span>
              </button>
            </div>
          </li>
        ))}
        {Array.from({ length: vides }, (_, i) => (
          <li key={`vide-${i}`} aria-hidden="true" className="w-[124px] flex-none sm:w-[140px]">
            <div className="flex aspect-[3/4] w-full items-center justify-center rounded-b-[20px] rounded-t-full border-2 border-dashed border-line bg-surface text-ink-muted">
              {i === 0 ? <IconeEtoile /> : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ================================================================== */
/* Grille                                                              */
/* ================================================================== */

function TuileRealisation({
  realisation: r,
  sousTitre,
  onOuvrir,
  onEtoile,
}: {
  realisation: Realisation;
  sousTitre?: string;
  onOuvrir: () => void;
  onEtoile: () => void;
}) {
  return (
    <li className="group relative">
      <button
        type="button"
        onClick={onOuvrir}
        aria-label={`Modifier ${r.legende || "cette réalisation"}`}
        className="block w-full overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2"
        style={{ backgroundColor: r.couleur }}
      >
        <img
          src={r.urlVignette}
          alt=""
          loading="lazy"
          className={cx(
            "aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]",
            !r.visible && "opacity-40",
          )}
        />
      </button>
      <button
        type="button"
        aria-pressed={r.aLaUne}
        aria-label={r.aLaUne ? "Retirer de la une" : "Mettre à la une"}
        onClick={onEtoile}
        className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-raised text-ink-muted shadow-card transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
      >
        <IconeEtoile pleine={r.aLaUne} />
      </button>
      {!r.visible && (
        <span className="pointer-events-none absolute left-2 top-2">
          <Badge ton="contour">Masquée</Badge>
        </span>
      )}
      <p className={cx("mt-1.5 truncate text-small", sousTitre ? "text-ink" : "text-ink-muted")}>{sousTitre || "Sans légende"}</p>
    </li>
  );
}

/* ================================================================== */
/* États                                                               */
/* ================================================================== */

function ZoneVide({ onChoisir }: { onChoisir: () => void }) {
  return (
    <section className="relative overflow-hidden rounded-lg border-2 border-dashed border-line bg-raised px-6 pb-36 pt-10 text-center sm:pb-40">
      <h2 className="font-display text-title-1 text-ink">Vos réalisations sont votre meilleure vitrine</h2>
      <p className="mx-auto mt-2 max-w-md text-ink-muted">
        Ajoutez vos plus belles poses : elles apparaîtront sur votre page publique et donneront envie de réserver.
      </p>
      <div className="mt-6 flex justify-center">
        <Button type="button" onClick={onChoisir}>
          <span className="inline-flex items-center gap-2">
            <IconePlus taille={18} />
            Ajouter des photos
          </span>
        </Button>
      </div>
      <p className="mt-3 text-small text-ink-muted">Ou glissez-les ici, depuis votre ordinateur.</p>
      <ul className="mx-auto mt-6 max-w-sm space-y-1.5 text-left text-small text-ink">
        {CONSEILS.map((c) => (
          <li key={c} className="flex gap-2">
            <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 flex-none rounded-full bg-corail" />
            {c}
          </li>
        ))}
      </ul>
      <Capsules className="absolute bottom-0 left-1/2 -translate-x-1/2" />
    </section>
  );
}

function Conseils() {
  return (
    <aside className="rounded-lg bg-nude px-4 py-4 sm:px-6">
      <p className="text-label text-ink-muted">Pour des photos qui donnent envie</p>
      <ul className="mt-2 grid gap-1.5 text-small text-ink sm:grid-cols-3 sm:gap-4">
        {CONSEILS.map((c) => (
          <li key={c} className="flex gap-2">
            <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 flex-none rounded-full bg-corail" />
            {c}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-small text-ink-muted">
        Vos photos sont redimensionnées et débarrassées de leurs métadonnées (dont la localisation) avant d'être envoyées.
      </p>
    </aside>
  );
}

