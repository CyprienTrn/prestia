import { Link } from "react-router";
import { boutonSecondaire, Capsules, cx, IconeCoche, PageHeader } from "@/components/espace/EspaceUI";
import { useTitle } from "@/hooks/useTitle";

const CONSEILS = [
  "Complétez les informations de votre page publique.",
  "Ajoutez vos prestations et vos horaires à jour.",
  "Partagez le lien de votre page avec vos clientes.",
];

/** Présentation des futurs outils de visibilité sur Google. */
export function VisibilitePage() {
  useTitle("Visibilité Google");

  return (
    <main className="px-4 py-6 sm:px-6">
      <div className="max-w-3xl">
        <PageHeader
          titre="Visibilité Google"
          description="Retrouvez bientôt ici des outils pour suivre et améliorer la présence de votre page Prestia dans les résultats de recherche."
        />

        <section
          aria-labelledby="titre-visibilite"
          className="relative mt-6 overflow-hidden rounded-lg bg-nude p-5 sm:min-h-[240px] sm:p-8"
        >
          <Capsules className="absolute bottom-0 right-8 hidden sm:flex" />

          <span className="inline-flex rounded-full border border-line bg-raised px-3 py-1.5 text-label text-ink">
            Bientôt disponible
          </span>
          <h2 id="titre-visibilite" className="mt-4 font-display text-title-2 text-ink">
            En attendant, soignez votre page publique
          </h2>
          <ul className="mt-4 space-y-3 sm:max-w-[60%]">
            {CONSEILS.map((conseil) => (
              <li key={conseil} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full bg-raised text-prune">
                  <IconeCoche taille={14} />
                </span>
                <span className="text-ink">{conseil}</span>
              </li>
            ))}
          </ul>
          <Link
            to="/espace/personnaliser"
            className={cx(boutonSecondaire, "mt-6 text-small no-underline")}
          >
            Personnaliser ma page
          </Link>
        </section>
      </div>
    </main>
  );
}
