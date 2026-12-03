import type { ReactElement, ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderOptions } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";

type Options = Omit<RenderOptions, "wrapper"> & {
  /** Adresse de départ, ou entrée complète avec état de navigation. */
  route?: string | { pathname: string; state?: unknown };
  /** Motif de route, pour lire les paramètres (« /messages/:conversationId »). */
  chemin?: string;
  /** Pages visitées avant `route` dans l'application (historique interne du routeur). */
  precedentes?: string[];
  queryClient?: QueryClient;
};

export function nouveauQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
}

/** Affiche l'adresse courante, pour vérifier les navigations. */
function Adresse() {
  const location = useLocation();
  return (
    <output data-testid="adresse" hidden>
      {location.pathname + location.search}
    </output>
  );
}

/**
 * Rend un composant avec React Query, le routeur et un utilisateur prêt à cliquer.
 * L'adresse courante est lisible avec `adresse()`.
 */
export function rendre(
  ui: ReactElement,
  { route = "/", chemin, precedentes = [], queryClient = nouveauQueryClient(), ...options }: Options = {},
) {
  const utilisateur = userEvent.setup({ delay: null });
  const Enveloppe = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[...precedentes, route]} initialIndex={precedentes.length}>
        {chemin ? (
          <Routes>
            <Route path={chemin} element={children} />
            <Route path="*" element={null} />
          </Routes>
        ) : (
          children
        )}
        <Adresse />
      </MemoryRouter>
    </QueryClientProvider>
  );
  const resultat = render(ui, { wrapper: Enveloppe, ...options });
  return {
    ...resultat,
    utilisateur,
    queryClient,
    adresse: () => resultat.getByTestId("adresse").textContent ?? "",
  };
}
