import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import {
  detailCarte,
  getProgramme,
  listerCartes,
  listerPrestationsFidelite,
  listerRecompenses,
  mesCartes,
  programmePublic,
} from "@/lib/fideliteService";

export const clesFidelite = {
  tout: ["fidelite"] as const,
  programme: (proId: string) => ["fidelite", "programme", proId] as const,
  recompenses: (proId: string) => ["fidelite", "recompenses", proId] as const,
  prestations: (proId: string) => ["fidelite", "prestations", proId] as const,
  cartes: ["fidelite", "cartes"] as const,
  detail: (carteId: string) => ["fidelite", "detail", carteId] as const,
  mesCartes: ["fidelite", "mes-cartes"] as const,
  public: (proId: string) => ["fidelite", "public", proId] as const,
};

export const useProgramme = (proId: string | undefined) =>
  useQuery({ queryKey: clesFidelite.programme(proId ?? ""), queryFn: () => getProgramme(proId!), enabled: !!proId });

export const useRecompenses = (proId: string | undefined) =>
  useQuery({ queryKey: clesFidelite.recompenses(proId ?? ""), queryFn: () => listerRecompenses(proId!), enabled: !!proId });

export const usePrestationsFidelite = (proId: string | undefined) =>
  useQuery({ queryKey: clesFidelite.prestations(proId ?? ""), queryFn: () => listerPrestationsFidelite(proId!), enabled: !!proId });

export const useCartes = (actif: boolean) =>
  useQuery({ queryKey: clesFidelite.cartes, queryFn: listerCartes, enabled: actif });

export const useDetailCarte = (carteId: string) =>
  useQuery({ queryKey: clesFidelite.detail(carteId), queryFn: () => detailCarte(carteId) });

export function useMesCartes() {
  const { user } = useAuth();
  return useQuery({ queryKey: clesFidelite.mesCartes, queryFn: mesCartes, enabled: !!user });
}

export const useProgrammePublic = (proId: string | undefined) =>
  useQuery({
    queryKey: clesFidelite.public(proId ?? ""),
    queryFn: () => programmePublic(proId!),
    enabled: !!proId,
    staleTime: 5 * 60_000,
  });
