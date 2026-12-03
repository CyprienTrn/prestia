import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { cx } from "@/components/espace/EspaceUI";
import {
  couleurTexte,
  formatUnites,
  prochaineRecompense,
  type ModeFidelite,
  type MotifCarte,
  type Palier,
} from "@/lib/fideliteService";

import { LogoPrestia } from "@/components/marque/LogoPrestia";
export type ApparenceCarte = {
  nom: string;
  atelier: string;
  couleur: string;
  motif: MotifCarte;
  mode: ModeFidelite;
  tamponsCarte: number;
  message?: string;
};

type CarteFideliteProps = {
  apparence: ApparenceCarte;
  titulaire: string;
  numero: string;
  solde: number;
  palier?: Palier | null;
  recompenses: Array<{ titre: string; seuil: number }>;
  /** Règle de cumul, imprimée au verso. */
  regle: string;
  retournable?: boolean;
  className?: string;
};

/** Couleur du texte avec transparence (blanc ou encre selon le fond). */
function voile(texte: string, alpha: number) {
  return texte === "#FFFFFF" ? `rgba(255,255,255,${alpha})` : `rgba(42,26,36,${alpha})`;
}

/**
 * Carte de fidélité au format d'une vraie carte (85,6 × 54 mm), qui se retourne.
 * Toutes les tailles sont en cqw : la carte garde ses proportions de 280 à 480 px de large.
 */
export function CarteFidelite({
  apparence,
  titulaire,
  numero,
  solde,
  palier,
  recompenses,
  regle,
  retournable = true,
  className,
}: CarteFideliteProps) {
  const [verso, setVerso] = useState(false);
  const idAnimation = useId().replace(/:/g, "");
  const texte = couleurTexte(apparence.couleur);
  const prochaine = prochaineRecompense(solde, recompenses);
  const disponibles = recompenses.filter((r) => r.seuil <= solde).length;

  const resume =
    apparence.mode === "tampons"
      ? `${Math.min(solde, apparence.tamponsCarte)} tampons sur ${apparence.tamponsCarte}`
      : formatUnites(solde, "points");

  return (
    <figure className={cx("w-full", className)}>
      <style>{`
        @keyframes reflet-${idAnimation} { from { transform: translateX(-130%) skewX(-18deg); } to { transform: translateX(230%) skewX(-18deg); } }
        @media (prefers-reduced-motion: reduce) { .reflet-${idAnimation} { animation: none !important; display: none; } }
      `}</style>
      <div className="[container-type:inline-size] [perspective:1600px]">
        <div
          className="group relative aspect-[1.586/1] w-full transition-transform duration-700 ease-[cubic-bezier(.2,.75,.25,1)] [transform-style:preserve-3d] motion-reduce:transition-none"
          style={{ transform: verso ? "rotateY(180deg)" : "none" }}
          role="img"
          aria-label={`${apparence.nom}, ${apparence.atelier}. Carte de ${titulaire || "votre cliente"} : ${resume}.`}
        >
          {/* ---------------- Recto ---------------- */}
          <Face couleur={apparence.couleur} texte={texte} cachee={verso}>
            <Motif motif={apparence.motif} texte={texte} />
            <span
              aria-hidden="true"
              className={`reflet-${idAnimation} pointer-events-none absolute inset-y-0 left-0 w-1/3`}
              style={{
                background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.28), transparent)",
                animation: `reflet-${idAnimation} 1.8s cubic-bezier(.3,.6,.3,1) .5s 1 both`,
              }}
            />
            <div className="relative flex h-full flex-col justify-between p-[6cqw]">
              <div className="flex items-start justify-between gap-[3cqw]">
                <div className="min-w-0">
                  <p className="truncate font-display text-[6.4cqw] leading-[1.1]">{apparence.nom || "Carte fidélité"}</p>
                  <p className="mt-[0.6cqw] truncate text-[3.1cqw] opacity-80">{apparence.atelier}</p>
                </div>
                <div className="flex flex-none flex-col items-end gap-[1.6cqw]">
                  <LogoPrestia className="h-[3.6cqw] opacity-85" />
                  {palier && (
                    <span
                      className="rounded-full px-[2.2cqw] py-[0.5cqw] text-[2.4cqw] font-semibold uppercase tracking-[0.16em]"
                      style={{ border: `0.3cqw solid ${voile(texte, 0.5)}`, backgroundColor: voile(texte, 0.1) }}
                    >
                      {palier.nom}
                    </span>
                  )}
                </div>
              </div>

              {apparence.mode === "tampons" ? (
                <GrilleTampons
                  solde={solde}
                  cases={apparence.tamponsCarte}
                  seuils={recompenses.map((r) => r.seuil)}
                  texte={texte}
                  legende={
                    prochaine
                      ? `Encore ${prochaine.seuil - solde} · ${prochaine.titre}`
                      : disponibles
                        ? `${disponibles} récompense${disponibles > 1 ? "s" : ""} à utiliser`
                        : "Un tampon à chaque visite"
                  }
                />
              ) : (
                <BlocPoints
                  solde={solde}
                  texte={texte}
                  progression={prochaine ? Math.min(1, solde / prochaine.seuil) : recompenses.length ? 1 : 0}
                  legende={
                    prochaine
                      ? `Encore ${formatUnites(prochaine.seuil - solde, "points")} · ${prochaine.titre}`
                      : disponibles
                        ? `${disponibles} récompense${disponibles > 1 ? "s" : ""} à utiliser`
                        : "Des points à chaque visite"
                  }
                />
              )}

              <div className="flex items-end justify-between gap-[3cqw]">
                <div className="min-w-0">
                  <p
                    className="truncate text-[3.5cqw] font-semibold uppercase tracking-[0.18em]"
                    style={{
                      textShadow:
                        texte === "#FFFFFF"
                          ? "0 -0.15cqw 0 rgba(0,0,0,.25), 0 0.15cqw 0 rgba(255,255,255,.18)"
                          : "0 0.15cqw 0 rgba(255,255,255,.5)",
                    }}
                  >
                    {titulaire || "Votre cliente"}
                  </p>
                  <p className="mt-[0.8cqw] font-mono text-[2.7cqw] tracking-[0.24em] opacity-75">{numero}</p>
                </div>
                <Marque texte={texte} />
              </div>
            </div>
          </Face>

          {/* ---------------- Verso ---------------- */}
          <Face couleur={apparence.couleur} texte={texte} cachee={!verso} verso>
            <div aria-hidden="true" className="mt-[6.5cqw] h-[10.5cqw]" style={{ backgroundColor: texte === "#FFFFFF" ? "rgba(20,10,16,.78)" : "rgba(42,26,36,.82)" }} />
            <div className="grid grid-cols-[1fr_auto] gap-[4cqw] px-[5.5cqw] pt-[3.2cqw]">
              <div className="min-w-0">
                <p className="text-[2.4cqw] font-semibold uppercase tracking-[0.16em] opacity-70">Comment ça marche</p>
                <p className="mt-[0.8cqw] text-[3cqw] leading-snug">{regle}</p>
                {recompenses.length > 0 && (
                  <ul className="mt-[2.2cqw] space-y-[0.7cqw] text-[2.8cqw] leading-snug">
                    {recompenses.slice(0, 4).map((r) => (
                      <li key={`${r.seuil}-${r.titre}`} className="flex gap-[1.6cqw]">
                        <span className="w-[13cqw] flex-none font-semibold tabular-nums">
                          {apparence.mode === "tampons" ? `${r.seuil} tamp.` : `${r.seuil} pts`}
                        </span>
                        <span className="truncate opacity-90">{r.titre}</span>
                      </li>
                    ))}
                    {recompenses.length > 4 && <li className="opacity-70">et {recompenses.length - 4} autres…</li>}
                  </ul>
                )}
              </div>
              <div className="w-[24cqw]">
                <p className="text-[2.2cqw] uppercase tracking-[0.14em] opacity-70">Signature</p>
                <p
                  className="mt-[0.8cqw] truncate rounded-[1cqw] px-[1.8cqw] py-[1.2cqw] font-display text-[3.6cqw] italic"
                  style={{
                    backgroundColor: "rgba(255,255,255,.92)",
                    color: "#2A1A24",
                    backgroundImage: "repeating-linear-gradient(-45deg, rgba(122,46,77,.06) 0 0.6cqw, transparent 0.6cqw 1.6cqw)",
                  }}
                >
                  {titulaire.split(" ")[0] || "—"}
                </p>
              </div>
            </div>
            <div className="absolute inset-x-[5.5cqw] bottom-[4.2cqw] flex items-end justify-between gap-[3cqw]">
              <p className="min-w-0 truncate text-[2.4cqw] italic opacity-80">
                {apparence.message || `Carte nominative et gratuite, valable chez ${apparence.atelier}.`}
              </p>
              <p className="flex-none font-mono text-[2.4cqw] tracking-[0.2em] opacity-70">{numero}</p>
            </div>
          </Face>
        </div>
      </div>

      {retournable && (
        <button
          type="button"
          onClick={() => setVerso((v) => !v)}
          aria-pressed={verso}
          className="mx-auto mt-3 flex h-9 items-center gap-2 rounded-full px-3 text-small font-semibold text-ink-muted transition-colors hover:bg-nude hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
        >
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" />
            <path d="M21 3v5h-5" />
            <path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" />
            <path d="M3 21v-5h5" />
          </svg>
          {verso ? "Voir le recto" : "Retourner la carte"}
        </button>
      )}
    </figure>
  );
}

/* ================================================================== */
/* Faces et décor                                                      */
/* ================================================================== */

function Face({
  couleur,
  texte,
  cachee,
  verso,
  children,
}: {
  couleur: string;
  texte: string;
  cachee: boolean;
  verso?: boolean;
  children: ReactNode;
}) {
  const clair = texte !== "#FFFFFF";
  const style: CSSProperties = {
    color: texte,
    background: `linear-gradient(135deg, rgba(255,255,255,${clair ? 0.4 : 0.17}) 0%, rgba(255,255,255,0) 45%, rgba(0,0,0,${clair ? 0.05 : verso ? 0.3 : 0.24}) 100%), ${couleur}`,
    boxShadow: "0 0.4cqw 0.8cqw rgba(42,26,36,.12), 0 5cqw 9cqw -3cqw rgba(42,26,36,.38), inset 0 0 0 0.25cqw rgba(255,255,255,.14)",
    transform: verso ? "rotateY(180deg)" : undefined,
  };
  return (
    <div
      aria-hidden={cachee}
      className="absolute inset-0 overflow-hidden rounded-[4.6cqw] [-webkit-backface-visibility:hidden] [backface-visibility:hidden]"
      style={style}
    >
      {children}
    </div>
  );
}

function Motif({ motif, texte }: { motif: MotifCarte; texte: string }) {
  if (motif === "uni") return null;
  if (motif === "capsules") {
    // Cinq capsules (la forme signature) qui montent du bord droit, comme sur la page publique.
    const capsules = [
      { x: 100, h: 17, a: 0.08 },
      { x: 111, h: 28, a: 0.13 },
      { x: 122, h: 22, a: 0.1 },
      { x: 133, h: 34, a: 0.15 },
      { x: 144, h: 14, a: 0.07 },
    ];
    return (
      <svg aria-hidden="true" viewBox="0 0 158.6 100" preserveAspectRatio="xMidYMax meet" className="pointer-events-none absolute inset-0 h-full w-full">
        {capsules.map((c) => (
          <path key={c.x} d={`M${c.x} 100 V${100 - c.h + 4.5} a4.5 4.5 0 0 1 9 0 V100 Z`} fill={texte} fillOpacity={c.a} />
        ))}
      </svg>
    );
  }
  const couleur = voile(texte, motif === "paillettes" ? 0.42 : 0.1);
  const style: CSSProperties =
    motif === "paillettes"
      ? {
          backgroundImage: `radial-gradient(circle, ${couleur} 0 0.35cqw, transparent 0.45cqw), radial-gradient(circle, ${voile(texte, 0.25)} 0 0.22cqw, transparent 0.3cqw)`,
          backgroundSize: "6cqw 6cqw, 3.7cqw 3.7cqw",
          backgroundPosition: "0 0, 1.8cqw 2.4cqw",
          maskImage: "linear-gradient(115deg, transparent 38%, #000 85%)",
          WebkitMaskImage: "linear-gradient(115deg, transparent 38%, #000 85%)",
        }
      : {
          backgroundImage: `repeating-linear-gradient(118deg, ${couleur} 0 0.25cqw, transparent 0.25cqw 2.6cqw)`,
          maskImage: "linear-gradient(100deg, transparent 30%, #000 90%)",
          WebkitMaskImage: "linear-gradient(100deg, transparent 30%, #000 90%)",
        };
  return <span aria-hidden="true" className="pointer-events-none absolute inset-0" style={style} />;
}

/** Petit emblème : trois capsules. */
function Marque({ texte }: { texte: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 30 20" className="w-[8.5cqw] flex-none opacity-90">
      {[
        { x: 1, h: 13 },
        { x: 11, h: 19 },
        { x: 21, h: 15 },
      ].map((c) => (
        <path key={c.x} d={`M${c.x} 20 V${20 - c.h + 4} a4 4 0 0 1 8 0 V20 Z`} fill={texte} fillOpacity={c.x === 11 ? 1 : 0.55} />
      ))}
    </svg>
  );
}

/* ================================================================== */
/* Points ou tampons                                                   */
/* ================================================================== */

function BlocPoints({ solde, texte, progression, legende }: { solde: number; texte: string; progression: number; legende: string }) {
  return (
    <div>
      <p className="flex items-baseline gap-[1.6cqw]">
        <span className="font-display text-[12.5cqw] leading-none tabular-nums">{new Intl.NumberFormat("fr-FR").format(solde)}</span>
        <span className="text-[3.6cqw] opacity-85">{solde > 1 ? "points" : "point"}</span>
      </p>
      <div className="mt-[2.4cqw] h-[1.3cqw] overflow-hidden rounded-full" style={{ backgroundColor: voile(texte, 0.22) }}>
        <div
          className="h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none"
          style={{ width: `${Math.max(progression * 100, progression > 0 ? 4 : 0)}%`, backgroundColor: texte }}
        />
      </div>
      <p className="mt-[1.5cqw] truncate text-[3cqw] opacity-90">{legende}</p>
    </div>
  );
}

function GrilleTampons({
  solde,
  cases,
  seuils,
  texte,
  legende,
}: {
  solde: number;
  cases: number;
  seuils: number[];
  texte: string;
  legende: string;
}) {
  const deuxRangs = cases > 8;
  const colonnes = deuxRangs ? Math.ceil(cases / 2) : cases;
  const surplus = Math.max(0, solde - cases);
  return (
    <div>
      <div className="flex items-end gap-[2cqw]">
        <div className="grid gap-x-[1.8cqw] gap-y-[1.3cqw]" style={{ gridTemplateColumns: `repeat(${colonnes}, ${deuxRangs ? 7 : 8.2}cqw)` }}>
          {Array.from({ length: cases }, (_, i) => {
            const numero = i + 1;
            const rempli = numero <= solde;
            const recompense = seuils.includes(numero);
            return (
              <span
                key={numero}
                className={cx(
                  "relative flex items-center justify-center rounded-b-[1.4cqw] rounded-t-full transition-colors duration-500",
                  deuxRangs ? "h-[8.6cqw]" : "h-[10.4cqw]",
                )}
                style={{
                  border: `0.35cqw ${recompense && !rempli ? "dashed" : "solid"} ${voile(texte, rempli ? 0 : 0.5)}`,
                  backgroundColor: rempli ? texte : voile(texte, 0.06),
                  boxShadow: rempli ? `inset 0 -1cqw 0 ${voile(texte === "#FFFFFF" ? "#2A1A24" : "#FFFFFF", 0.08)}` : undefined,
                }}
              >
                {recompense && !rempli && <Cadeau couleur={voile(texte, 0.75)} />}
                {rempli && (
                  <span
                    aria-hidden="true"
                    className="h-[2.6cqw] w-[1.3cqw] rounded-t-full"
                    style={{ backgroundColor: texte === "#FFFFFF" ? "rgba(42,26,36,.22)" : "rgba(255,255,255,.55)" }}
                  />
                )}
              </span>
            );
          })}
        </div>
        {surplus > 0 && <span className="pb-[0.5cqw] text-[3.2cqw] font-semibold">+{surplus}</span>}
      </div>
      <p className="mt-[1.6cqw] truncate text-[3cqw] opacity-90">{legende}</p>
    </div>
  );
}

function Cadeau({ couleur }: { couleur: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="w-[4.4cqw]" fill="none" stroke={couleur} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
      <path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" />
    </svg>
  );
}
