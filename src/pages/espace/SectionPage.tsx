import { useParams } from "react-router";
import { Capsules, IconeCoche, PageHeader } from "@/components/espace/EspaceUI";
import { useTitle } from "@/hooks/useTitle";
import { NotFoundPage } from "../NotFoundPage";

type Section = {
  titre: string;
  intro: string;
  prevu: string[];
};

/** Horaires, clients, prestations et réglages ont leur propre page : il ne reste que le portfolio. */
const SECTIONS: Record<string, Section> = {
  portfolio: {
    titre: "Portfolio",
    intro: "Vos réalisations sont votre meilleure vitrine.",
    prevu: [
      "Ajout de photos depuis votre téléphone",
      "Sélection des réalisations mises en avant",
      "Affichage sur votre page publique et dans l'annuaire",
    ],
  },
};

/** Écrans pas encore développés : présentation de ce qui arrive. */
export function SectionPage() {
  const { section = "" } = useParams();
  const s = SECTIONS[section];
  useTitle(s?.titre);
  if (!s) return <NotFoundPage />;

  return (
    <main className="px-4 py-6 sm:px-6">
      <div className="max-w-3xl">
        <PageHeader titre={s.titre} description={s.intro} />

        <section
          aria-labelledby="titre-a-venir"
          className="relative mt-6 overflow-hidden rounded-lg bg-nude p-5 sm:min-h-[240px] sm:p-8"
        >
          <Capsules className="absolute bottom-0 right-8 hidden sm:flex" />

          <span className="inline-flex rounded-full border border-line bg-raised px-3 py-1.5 text-label text-ink">
            Bientôt disponible
          </span>
          <h2 id="titre-a-venir" className="mt-4 font-display text-title-2 text-ink">
            Ce qui vous attend ici
          </h2>
          <ul className="mt-4 space-y-3 sm:max-w-[60%]">
            {s.prevu.map((element) => (
              <li key={element} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full bg-raised text-prune">
                  <IconeCoche taille={14} />
                </span>
                <span className="text-ink">{element}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
