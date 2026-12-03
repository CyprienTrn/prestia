import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { FILTRES_SPECIALITES } from "@/lib/supabaseService";
import type { Pro } from "@/lib/types";
import { ProCard } from "./ProCard";

function normaliser(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Recherche par ville / zone + filtres par spécialité.
 * En production : requête Supabase (ilike sur ville/zone, ou recherche géographique PostGIS).
 */
export function MarketplaceSearch({ pros }: { pros: Pro[] }) {
  const [saisie, setSaisie] = useState("Tours");
  const [recherche, setRecherche] = useState("Tours");
  const [filtre, setFiltre] = useState<string | null>(null);

  const resultats = useMemo(() => {
    const q = normaliser(recherche);
    return pros.filter((p) => {
      const correspondLieu = !q || normaliser(`${p.ville} ${p.zone}`).includes(q);
      const correspondFiltre = !filtre || p.specialites.includes(filtre);
      return correspondLieu && correspondFiltre;
    });
  }, [pros, recherche, filtre]);

  return (
    <>
      <section className="mx-auto flex max-w-[1180px] flex-wrap items-end gap-8 px-4 pb-6 pt-12 sm:px-6">
        <div className="min-w-0 flex-[1_1_520px]">
          <h1 className="max-w-[620px] font-display text-[34px] leading-[40px] font-semibold tracking-[-0.02em] sm:text-display">
            Trouvez votre prothésiste ongulaire, près de chez vous
          </h1>
          <p className="mt-3 max-w-[560px] text-body-lg text-ink-muted">
            Des professionnels indépendants, leurs réalisations, leurs tarifs et leurs créneaux libres. Réservation en ligne, sans compte.
          </p>
          <form
            role="search"
            className="mt-6 flex max-w-[620px] flex-wrap gap-2 rounded-lg border border-line bg-raised p-2"
            onSubmit={(e) => {
              e.preventDefault();
              setRecherche(saisie);
            }}
          >
            <label className="flex flex-[1_1_220px] items-center gap-2 px-3 text-ink-muted">
              <Icon name="search" />
              <span className="sr-only">Ville ou code postal</span>
              <input
                type="text"
                value={saisie}
                onChange={(e) => setSaisie(e.target.value)}
                placeholder="Ville ou code postal"
                className="h-11 min-w-0 flex-1 bg-transparent text-ink placeholder:text-ink-muted focus-visible:outline-none"
              />
            </label>
            <Button type="submit" size="lg">
              Rechercher
            </Button>
          </form>
        </div>
        <div aria-hidden="true" className="hidden h-[200px] flex-[0_1_300px] items-end gap-3 md:flex">
          <span className="h-[120px] w-11 rounded-t-full bg-prune-soft" />
          <span className="h-[176px] w-11 rounded-t-full bg-prune" />
          <span className="h-[200px] w-11 rounded-t-full bg-corail" />
          <span className="h-[160px] w-11 rounded-t-full bg-ink" />
          <span className="h-[104px] w-11 rounded-t-full bg-nude" />
        </div>
      </section>

      <section className="mx-auto max-w-[1180px] px-4 pb-12 pt-2 sm:px-6" aria-labelledby="titre-resultats">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrer par spécialité">
          <Pill active={filtre === null} onClick={() => setFiltre(null)}>
            Toutes
          </Pill>
          {FILTRES_SPECIALITES.map((f) => (
            <Pill key={f} active={filtre === f} onClick={() => setFiltre(filtre === f ? null : f)}>
              {f}
            </Pill>
          ))}
        </div>

        <h2 id="titre-resultats" className="mt-6 font-display text-title-2">
          {recherche ? `À ${recherche} et alentours` : "Tous les professionnels"}
        </h2>

        {resultats.length > 0 ? (
          <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5">
            {resultats.map((pro) => (
              <ProCard key={pro.slug} pro={pro} />
            ))}
          </div>
        ) : (
          <div className="mt-4 rounded-lg border border-line bg-raised p-6 text-ink-muted">
            Aucun professionnel ne correspond à cette recherche pour l&apos;instant. Essayez une ville voisine ou retirez le filtre.
          </div>
        )}
      </section>
    </>
  );
}
