import { cn } from "@/lib/cn";

export type PageLoaderVariant =
  | "global"
  | "marketplace"
  | "public"
  | "reservation"
  | "agenda"
  | "clientes"
  | "horaires"
  | "prestations"
  | "portfolio"
  | "reglages";

const libelles: Record<PageLoaderVariant, string> = {
  global: "Ouverture de votre espace…",
  marketplace: "Chargement des professionnels…",
  public: "Chargement de la page…",
  reservation: "Chargement des disponibilités…",
  agenda: "Chargement de l’agenda…",
  clientes: "Chargement de vos clients…",
  horaires: "Chargement de vos horaires…",
  prestations: "Chargement de vos prestations…",
  portfolio: "Chargement de votre portfolio…",
  reglages: "Chargement de vos réglages…",
};

/*
 * Une petite scène de manucure : un pinceau vernit cinq ongles en capsule (la forme signature de la charte),
 * l'un après l'autre. À chaque passage, le vernis change de teinte, et son nom s'affiche sous la marque.
 * Boucle de 2,4 s ; cycle complet des quatre teintes en 9,6 s.
 */
const TEINTES = [
  { nom: "Prune", valeur: "#7A2E4D" },
  { nom: "Corail", valeur: "#E07A63" },
  { nom: "Sauge", valeur: "#47735C" },
  { nom: "Framboise", valeur: "#9B2C5A" },
];

/** Hauteur de chaque ongle (px) : une main, du pouce à l'auriculaire. */
const ONGLES = [40, 56, 62, 54, 38];
const LARGEUR_ONGLE = 16;
const ECART = 8;
const HAUTEUR_SCENE = 76;
const PAS = LARGEUR_ONGLE + ECART;
const DUREE_PASSAGE_MS = 300;

/**
 * Le pinceau se pose sur chaque ongle pendant son passage (coup de pinceau vers le bas),
 * puis saute au suivant. Pinceau : 40 px de haut, pointe en bas, centré sur l'ongle.
 */
const HAUTEUR_PINCEAU = 40;
const etapesPinceau = ONGLES.map((hauteur, i) => {
  const debut = i * 12.5;
  const x = i * PAS + LARGEUR_ONGLE / 2 - 3.5;
  const haut = HAUTEUR_SCENE - hauteur - HAUTEUR_PINCEAU + 4; // pointe posée sur le bout de l'ongle
  const bas = haut + Math.round(hauteur * 0.45); // fin du coup de pinceau
  return [
    `${debut.toFixed(2)}% { transform: translate(${x}px, ${haut - 6}px) rotate(-14deg); opacity: 1; }`,
    `${(debut + 2).toFixed(2)}% { transform: translate(${x}px, ${haut}px) rotate(-10deg); opacity: 1; }`,
    `${(debut + 10).toFixed(2)}% { transform: translate(${x}px, ${bas}px) rotate(-6deg); opacity: 1; }`,
  ].join("\n");
}).join("\n");

const keyframesTeintes = TEINTES.map(
  (t, i) => `${i * 25}%, ${i * 25 + 24.99}% { background-color: ${t.valeur}; }`,
).join("\n");

const keyframesNoms = `
  0%, 24.99% { opacity: 1; transform: translateY(0); }
  25%, 100% { opacity: 0; transform: translateY(-4px); }
`;

const CSS = `
@keyframes prestia-apparition { from { opacity: 0; } to { opacity: 1; } }

/* Le vernis s'étale sous le pinceau, tient, puis s'efface avant le passage suivant. */
@keyframes prestia-vernis {
  0% { transform: scaleY(0); opacity: 1; }
  12.5% { transform: scaleY(1); opacity: 1; }
  75% { transform: scaleY(1); opacity: 1; }
  90%, 100% { transform: scaleY(1); opacity: 0; }
}
@keyframes prestia-teinte { ${keyframesTeintes} }

/* Reflet de vernis frais, juste après la pose. */
@keyframes prestia-reflet {
  0%, 10% { opacity: 0; transform: translateY(6px); }
  18% { opacity: .85; transform: translateY(0); }
  60% { opacity: .55; }
  85%, 100% { opacity: 0; }
}

@keyframes prestia-pinceau {
  ${etapesPinceau}
  64% { transform: translate(${4 * PAS + LARGEUR_ONGLE + 4}px, ${HAUTEUR_SCENE - ONGLES[4] - HAUTEUR_PINCEAU - 8}px) rotate(-24deg); opacity: 1; }
  76%, 100% { transform: translate(${4 * PAS + LARGEUR_ONGLE + 12}px, ${HAUTEUR_SCENE - ONGLES[4] - HAUTEUR_PINCEAU - 16}px) rotate(-30deg); opacity: 0; }
}

@keyframes prestia-nom { ${keyframesNoms} }

.prestia-loader { animation: prestia-apparition .3s ease-out .15s both; }
.prestia-vernis {
  transform-origin: top;
  animation: prestia-vernis 2.4s cubic-bezier(.4,0,.2,1) infinite both, prestia-teinte 9.6s step-end infinite both;
}
.prestia-reflet { animation: prestia-reflet 2.4s ease-out infinite both; }
.prestia-pinceau { animation: prestia-pinceau 2.4s cubic-bezier(.45,0,.25,1) infinite both; }
.prestia-pinceau-poils { animation: prestia-teinte 9.6s step-end infinite both; }
.prestia-nom { opacity: 0; animation: prestia-nom 9.6s step-end infinite; }

/* Mouvements réduits : la main est déjà vernie, rien ne bouge. */
@media (prefers-reduced-motion: reduce) {
  .prestia-loader, .prestia-vernis, .prestia-reflet, .prestia-pinceau, .prestia-pinceau-poils, .prestia-nom { animation: none; }
  .prestia-vernis { transform: none; background-color: #7A2E4D; }
  .prestia-reflet { opacity: .6; }
  .prestia-pinceau { display: none; }
  .prestia-nom { opacity: 0; }
  .prestia-nom:first-child { opacity: 1; }
}
`;

function Manucure() {
  const largeurScene = ONGLES.length * PAS - ECART;
  return (
    <div aria-hidden="true" className="relative" style={{ width: largeurScene + 30, height: HAUTEUR_SCENE + 14 }}>
      {/* Ongles */}
      <div className="absolute bottom-3.5 left-0 flex items-end" style={{ gap: ECART }}>
        {ONGLES.map((hauteur, i) => (
          <span
            key={i}
            className="relative block overflow-hidden bg-nude ring-1 ring-inset ring-line"
            style={{ width: LARGEUR_ONGLE, height: hauteur, borderRadius: "999px 999px 6px 6px" }}
          >
            <span
              className="prestia-vernis absolute inset-0 block"
              style={{ animationDelay: `${i * DUREE_PASSAGE_MS}ms, ${i * DUREE_PASSAGE_MS}ms` }}
            />
            <span
              className="prestia-reflet absolute block rounded-full"
              style={{ left: 4, top: 7, width: 3, height: Math.round(hauteur * 0.32), backgroundColor: "#FFFFFF", animationDelay: `${i * DUREE_PASSAGE_MS}ms` }}
            />
          </span>
        ))}
      </div>

      {/* Ombre douce sous la main */}
      <span
        className="absolute bottom-0 left-1/2 block h-2 -translate-x-1/2 rounded-full bg-line opacity-60 blur-[3px]"
        style={{ width: largeurScene * 0.9 }}
      />

      {/* Pinceau : manche ink, virole, poils dans la teinte du moment */}
      <span className="prestia-pinceau absolute left-0 top-0 block" style={{ transformOrigin: "50% 100%" }}>
        <span className="block h-6 w-[5px] rounded-full bg-ink" />
        <span className="mx-auto block h-1.5 w-[7px] -translate-x-px rounded-[1px] bg-ink-muted" />
        <span className="prestia-pinceau-poils mx-auto block h-2.5 w-[6px] -translate-x-px" style={{ borderRadius: "1px 1px 999px 999px" }} />
      </span>
    </div>
  );
}

export function PageLoader({
  variant = "global",
  pleinEcran = true,
  message,
}: {
  variant?: PageLoaderVariant;
  pleinEcran?: boolean;
  /** Remplace le libellé par défaut de la variante. */
  message?: string;
}) {
  // En plein écran, le loader occupe la page : <main>. Dans une page existante, un simple bloc.
  const Conteneur = pleinEcran ? "main" : "div";
  const libelle = message ?? libelles[variant];

  return (
    <Conteneur
      aria-busy="true"
      className={cn("flex items-center justify-center bg-surface", pleinEcran ? "min-h-dvh" : "min-h-[280px]")}
    >
      <style>{CSS}</style>
      <div className="prestia-loader flex flex-col items-center px-6 text-center">
        <Manucure />
        <p className="mt-5 font-display text-title-2 text-ink">Prestia</p>
        <p role="status" aria-live="polite" className="mt-1 text-small text-ink-muted">
          {libelle}
        </p>
        {/* Nom de la teinte en cours, en écho au vernis */}
        <span aria-hidden="true" className="relative mt-3 block h-4 w-32">
          {TEINTES.map((teinte, i) => (
            <span
              key={teinte.nom}
              className="prestia-nom absolute inset-0 block text-label"
              style={{ color: teinte.valeur, animationDelay: `${i * 2400}ms` }}
            >
              Teinte {teinte.nom.toLowerCase()}
            </span>
          ))}
        </span>
      </div>
    </Conteneur>
  );
}
