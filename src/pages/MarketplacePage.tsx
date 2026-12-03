import { MarketplaceSearch } from "@/components/marketplace/MarketplaceSearch";
import { SiteHeader } from "@/components/marketplace/SiteHeader";
import { useTitle } from "@/hooks/useTitle";
import { getPros } from "@/lib/supabaseService";
import { useQuery } from "@tanstack/react-query";
import { PageLoader } from "@/components/ui/PageLoader";

/** Marketplace : annuaire public des professionnels inscrits. */
export function MarketplacePage() {
  useTitle();
  const { data: pros, isLoading, error } = useQuery({
    queryKey: ["pros"],
    queryFn: getPros,
  });

  if (isLoading) {
    return <PageLoader variant="marketplace" />;
  }

  if (error) {
    return (
      <main className="mx-auto max-w-[1180px] px-4 pb-12 pt-20 sm:px-6 text-center">
        <p className="text-alerte">Erreur lors du chargement des professionnels.</p>
      </main>
    );
  }

  return (
    <>
      <SiteHeader />
      <main>
        <MarketplaceSearch pros={pros ?? []} />
      </main>
    </>
  );
}
