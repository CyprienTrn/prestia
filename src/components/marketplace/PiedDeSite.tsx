import { Link } from "react-router";
import { LogoPrestia } from "@/components/marque/LogoPrestia";

const COLONNES = [
  {
    titre: "Clients",
    liens: [
      { libelle: "Trouver un professionnel", href: "/" },
      { libelle: "Mon compte", href: "/compte" },
      { libelle: "Aide et contact", href: "/aide" },
    ],
  },
  {
    titre: "Professionnels",
    liens: [
      { libelle: "Créer ma page", href: "/register?role=pro" },
      { libelle: "Mon espace", href: "/espace/agenda" },
      { libelle: "Se connecter", href: "/login" },
    ],
  },
];

/** Pied de page des pages publiques. */
export function PiedDeSite() {
  return (
    <footer className="border-t border-line bg-nude/60">
      <div className="mx-auto grid max-w-[1320px] gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="text-ink">
          <Link to="/" aria-label="Prestia, accueil" className="inline-flex text-ink">
            <LogoPrestia className="h-8" titre={null} />
          </Link>
          <p className="mt-4 max-w-[320px] text-small text-ink-muted">
            Les prothésistes ongulaires indépendants près de chez vous, et la réservation en ligne sans compte.
          </p>
        </div>
        {COLONNES.map((c) => (
          <nav key={c.titre} aria-label={c.titre}>
            <h2 className="text-label font-semibold uppercase tracking-[0.14em] text-ink-muted">{c.titre}</h2>
            <ul className="mt-3 space-y-2">
              {c.liens.map((l) => (
                <li key={l.href}>
                  <Link to={l.href} className="text-ink no-underline hover:text-prune">
                    {l.libelle}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-[1320px] px-4 py-5 text-[12px] text-ink-muted sm:px-6">
          © {new Date().getFullYear()} Prestia. Fonds de carte © OpenStreetMap, OpenFreeMap.
        </p>
      </div>
    </footer>
  );
}
