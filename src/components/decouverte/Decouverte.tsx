import { useCallback, useMemo, type ReactNode } from "react";
import { Outlet } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useDecouverte } from "@/hooks/useDecouverte";
import { ETAT_INITIAL, VISITES, type EtatDecouverte, type ModeVisite } from "@/lib/decouverte";
import { enregistrerDecouverte, lireDecouverte } from "@/lib/decouverteService";
import { Accueil } from "./Accueil";
import { Astuces } from "./Astuces";
import { DecouverteContexte, type ActionsDecouverte } from "./contexte";
import { Visite } from "./Visite";

/**
 * Route de mise en page autour de l'espace pro : ajoute Gloss (accueil, visite guidée, astuces)
 * à toutes les pages, sans toucher à leur code.
 */
export function EspaceDecouverte() {
  const { user } = useAuth();
  return (
    <DecouverteProvider userId={user?.id ?? null}>
      <Outlet />
      <InterfaceDecouverte />
    </DecouverteProvider>
  );
}

export const cleDecouverte = (userId: string | null) => ["decouverte", userId] as const;

export function DecouverteProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const queryClient = useQueryClient();
  const cle = cleDecouverte(userId);
  const { data: etat, isSuccess } = useQuery({
    queryKey: cle,
    queryFn: () => lireDecouverte(userId!),
    enabled: !!userId,
    staleTime: Infinity,
  });

  const maj = useCallback(
    (modif: (e: EtatDecouverte) => EtatDecouverte) => {
      if (!userId) return;
      const suivant = modif(queryClient.getQueryData<EtatDecouverte>(cleDecouverte(userId)) ?? ETAT_INITIAL);
      queryClient.setQueryData(cleDecouverte(userId), suivant);
      // Enregistrement en arrière-plan : la visite ne dépend jamais du réseau.
      void enregistrerDecouverte(userId, suivant).catch(() => {});
    },
    [queryClient, userId],
  );

  const valeur = useMemo<ActionsDecouverte>(() => {
    const maintenant = () => new Date().toISOString();
    return {
      etat: etat ?? ETAT_INITIAL,
      pret: isSuccess,
      commencer: (mode: ModeVisite) => maj((e) => ({ ...e, proposeeLe: e.proposeeLe ?? maintenant(), mode, etape: 0 })),
      allerA: (etape: number) =>
        maj((e) => (e.mode ? { ...e, etape: Math.max(0, Math.min(etape, VISITES[e.mode].etapes.length - 1)) } : e)),
      quitter: () => maj((e) => ({ ...e, mode: null, etape: 0 })),
      terminer: () => maj((e) => ({ ...e, mode: null, etape: 0, termineeLe: maintenant() })),
      plusTard: () => maj((e) => ({ ...e, proposeeLe: maintenant() })),
      astuceVue: (id: string) => maj((e) => (e.astucesVues.includes(id) ? e : { ...e, astucesVues: [...e.astucesVues, id] })),
      regleAstucesAuto: (actif: boolean) => maj((e) => ({ ...e, astucesAuto: actif })),
    };
  }, [etat, isSuccess, maj]);

  return <DecouverteContexte.Provider value={valeur}>{children}</DecouverteContexte.Provider>;
}

/** Une seule chose à la fois : l'accueil, la visite en cours, ou Gloss et ses astuces. */
function InterfaceDecouverte() {
  const { etat, pret } = useDecouverte();
  if (!pret) return null;
  if (!etat.proposeeLe) return <Accueil />;
  if (etat.mode) return <Visite />;
  return <Astuces />;
}
