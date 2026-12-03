import { useMemo } from "react";
import { Link, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { SiteHeader } from "@/components/marketplace/SiteHeader";
import { ProCard } from "@/components/marketplace/ProCard";
import { PageLoader } from "@/components/ui/PageLoader";
import { siteActuel, useSeo } from "@/hooks/useSeo";
import { getPros } from "@/lib/supabaseService";
import { NOM_SITE, cheminVille, metaVille, slugVille, titreAvecSite, type ProDeVille } from "@/lib/seo";

/** Page ville : « Prothésistes ongulaires à Tours » (référencement local). */
export function VillePage() {
  const { ville: slug = "" } = useParams();
  const { data: pros, isLoading, error } = useQuery({ queryKey: ["pros"], queryFn: getPros });

  const { nom, prosDeVille, autresVilles } = useMemo(() => {
    const tous = pros ?? [];
    const ici = tous.filter((p) => slugVille(p.ville) === slug);
    const compte = new Map<string, { slug: string; nom: string; nombre: number }>();
    for (const p of tous) {
      const s = slugVille(p.ville);
      if (!s || s === slug) continue;
      const v = compte.get(s) ?? { slug: s, nom: p.ville, nombre: 0 };
      v.nombre += 1;
      compte.set(s, v);
    }
    return {
      nom: ici[0]?.ville ?? "",
      prosDeVille: ici,
      autresVilles: [...compte.values()].sort((a, b) => b.nombre - a.nombre).slice(0, 12),
    };
  }, [pros, slug]);

  const pourSeo: ProDeVille[] = prosDeVille.map((p) => ({
    slug: p.slug,
    nomAtelier: p.nom,
    quartier: p.zone,
    typeLieu: p.lieu,
    description: p.bio,
    specialites: p.specialites,
    teinte: p.teinte,
    prixMinCentimes: null,
    nbPrestations: p.prestations.length,
    photo: null,
  }));

  useSeo(
    isLoading
      ? null
      : prosDeVille.length
        ? metaVille({ slug, nom, pros: pourSeo }, siteActuel())
        : { titre: titreAvecSite("Ville introuvable"), description: "Aucun professionnel n'est encore inscrit dans cette ville.", chemin: cheminVille(slug), indexable: false },
  );

  if (isLoading) return <PageLoader variant="marketplace" />;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-[1180px] px-4 pb-16 pt-20 sm:px-6">
        <nav aria-label="Fil d'Ariane" className="text-small text-ink-muted">
          <Link to="/" className="hover:underline">
            {NOM_SITE}
          </Link>
          {nom && <> › {nom}</>}
        </nav>

        {error ? (
          <p className="mt-6 text-alerte">Erreur lors du chargement des professionnels.</p>
        ) : prosDeVille.length === 0 ? (
          <>
            <h1 className="mt-4 font-display text-[34px] leading-tight">Aucun professionnel ici pour l'instant</h1>
            <p className="mt-2 text-ink-muted">
              <Link to="/" className="font-semibold text-ink underline-offset-2 hover:underline">
                Voir tous les professionnels
              </Link>
            </p>
          </>
        ) : (
          <>
            <h1 className="mt-4 font-display text-[34px] leading-tight">Prothésistes ongulaires à {nom}</h1>
            <p className="mt-2 text-ink-muted">
              {prosDeVille.length} professionnel{prosDeVille.length > 1 ? "s" : ""} : réalisations, tarifs et réservation en ligne.
            </p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {prosDeVille.map((p) => (
                <ProCard key={p.id} pro={p} />
              ))}
            </div>
          </>
        )}

        {autresVilles.length > 0 && (
          <section className="mt-12">
            <h2 className="font-display text-title-2">Autres villes</h2>
            <ul className="mt-3 flex flex-wrap gap-3">
              {autresVilles.map((v) => (
                <li key={v.slug}>
                  <Link to={cheminVille(v.slug)} className="rounded-full border border-line px-4 py-2 text-small hover:bg-raised">
                    {v.nom} ({v.nombre})
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
