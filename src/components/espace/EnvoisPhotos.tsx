import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { IconeAlerte, IconeCoche, IconeCroix, boutonIconeDiscret, cx } from "@/components/espace/EspaceUI";
import { invaliderRealisations } from "@/components/espace/RealisationPanneau";
import { ajouterRealisation, type EtapeEnvoi } from "@/lib/portfolioService";

type EtatEnvoi = "attente" | EtapeEnvoi | "termine" | "erreur";

export type Envoi = {
  id: string;
  nom: string;
  apercu: string;
  etat: EtatEnvoi;
  erreur?: string;
};

const LIBELLES: Record<EtatEnvoi, string> = {
  attente: "En attente",
  preparation: "Préparation…",
  envoi: "Envoi…",
  enregistrement: "Enregistrement…",
  termine: "Ajoutée",
  erreur: "Échec",
};

/**
 * File d'envoi des photos : une à la fois, pour ménager les connexions mobiles.
 * Les envois réussis disparaissent après quelques secondes ; les échecs restent affichés.
 */
export function useEnvoisPhotos(proId: string | undefined, options: { clienteId?: string; visible?: boolean } = {}) {
  const queryClient = useQueryClient();
  const [envois, setEnvois] = useState<Envoi[]>([]);
  const file = useRef<Array<{ id: string; fichier: File }>>([]);
  const enCours = useRef(false);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const maj = (id: string, changement: Partial<Envoi>) =>
    setEnvois((liste) => liste.map((e) => (e.id === id ? { ...e, ...changement } : e)));

  const traiter = useCallback(async () => {
    if (enCours.current || !proId) return;
    enCours.current = true;
    while (file.current.length > 0) {
      const { id, fichier } = file.current.shift()!;
      try {
        await ajouterRealisation(proId, fichier, {
          clienteId: optionsRef.current.clienteId,
          visible: optionsRef.current.visible,
          onEtape: (etape) => maj(id, { etat: etape }),
        });
        maj(id, { etat: "termine" });
        invaliderRealisations(queryClient, proId);
        window.setTimeout(() => {
          setEnvois((liste) => {
            const envoi = liste.find((e) => e.id === id);
            if (envoi) URL.revokeObjectURL(envoi.apercu);
            return liste.filter((e) => e.id !== id);
          });
        }, 3500);
      } catch (erreur) {
        maj(id, { etat: "erreur", erreur: erreur instanceof Error ? erreur.message : "L'envoi n'a pas abouti." });
      }
    }
    enCours.current = false;
  }, [proId, queryClient]);

  const ajouter = useCallback(
    (fichiers: FileList | File[]) => {
      const nouveaux = Array.from(fichiers).map((fichier) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        fichier,
      }));
      if (nouveaux.length === 0) return;
      setEnvois((liste) => [
        ...liste,
        ...nouveaux.map(({ id, fichier }) => ({ id, nom: fichier.name, apercu: URL.createObjectURL(fichier), etat: "attente" as const })),
      ]);
      file.current.push(...nouveaux);
      void traiter();
    },
    [traiter],
  );

  const retirer = useCallback((id: string) => {
    setEnvois((liste) => {
      const envoi = liste.find((e) => e.id === id);
      if (envoi) URL.revokeObjectURL(envoi.apercu);
      return liste.filter((e) => e.id !== id);
    });
  }, []);

  // Libère les aperçus au démontage.
  const envoisRef = useRef(envois);
  envoisRef.current = envois;
  useEffect(() => () => envoisRef.current.forEach((e) => URL.revokeObjectURL(e.apercu)), []);

  return { envois, ajouter, retirer };
}

export function FileEnvois({ envois, onRetirer }: { envois: Envoi[]; onRetirer: (id: string) => void }) {
  if (envois.length === 0) return null;
  const termines = envois.filter((e) => e.etat === "termine").length;
  const actifs = envois.filter((e) => e.etat !== "termine" && e.etat !== "erreur").length;
  return (
    <section aria-label="Envoi des photos" className="rounded-lg border border-line bg-raised p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold text-ink">
          {actifs > 0 ? `Envoi de ${envois.length} photo${envois.length > 1 ? "s" : ""}` : "Envoi terminé"}
        </p>
        <p className="text-small text-ink-muted tabular-nums" aria-live="polite">
          {termines}/{envois.length}
        </p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-nude" aria-hidden="true">
        <div className="h-full rounded-full bg-prune transition-all duration-500" style={{ width: `${(termines / envois.length) * 100}%` }} />
      </div>
      <ul className="mt-3 space-y-2">
        {envois.map((envoi) => (
          <li key={envoi.id} className="flex items-center gap-3">
            <img src={envoi.apercu} alt="" className="h-10 w-10 flex-none rounded-sm bg-nude object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-small text-ink">{envoi.nom}</p>
              <p
                className={cx(
                  "flex items-center gap-1 text-small",
                  envoi.etat === "termine" ? "text-sauge" : envoi.etat === "erreur" ? "text-alerte" : "text-ink-muted",
                )}
              >
                {envoi.etat === "termine" && <IconeCoche taille={14} />}
                {envoi.etat === "erreur" && <IconeAlerte taille={14} />}
                {envoi.etat === "erreur" ? envoi.erreur : LIBELLES[envoi.etat]}
              </p>
            </div>
            {envoi.etat === "erreur" && (
              <button type="button" aria-label={`Retirer ${envoi.nom}`} className={boutonIconeDiscret} onClick={() => onRetirer(envoi.id)}>
                <IconeCroix taille={16} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Étoile : remplie en corail quand la photo est à la une (seule icône pleine autorisée par la charte). */
export function IconeEtoile({ pleine, taille = 18 }: { pleine?: boolean; taille?: number }) {
  return (
    <svg
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      fill={pleine ? "#E07A63" : "none"}
      stroke={pleine ? "#E07A63" : "currentColor"}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5L2.6 9.3l6.5-.9z" />
    </svg>
  );
}
