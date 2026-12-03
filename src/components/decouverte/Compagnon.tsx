import { useId } from "react";
import type { Humeur } from "@/lib/decouverte";

/**
 * Gloss, le compagnon de la découverte : un petit flacon de vernis prune.
 * Il flotte, cligne des yeux, et change de posture selon son humeur.
 * Aucune animation si l'appareil demande à réduire les mouvements.
 */
export function Compagnon({ humeur = "explique", taille = 96, decoratif = false, className }: { humeur?: Humeur; taille?: number; decoratif?: boolean; className?: string }) {
  const id = useId().replace(/:/g, "");
  const content = humeur === "content";
  return (
    <svg
      viewBox="-12 0 144 152"
      width={taille}
      height={(taille * 152) / 144}
      className={className}
      data-humeur={humeur}
      role={decoratif ? undefined : "img"}
      aria-hidden={decoratif || undefined}
      aria-label={decoratif ? undefined : "Gloss, votre compagnon"}
    >
      <style>{FEUILLE}</style>
      <defs>
        <linearGradient id={`verre-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#A4466C" />
          <stop offset="0.55" stopColor="#7A2E4D" />
          <stop offset="1" stopColor="#5A1F38" />
        </linearGradient>
        <linearGradient id={`bouchon-${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3A2732" />
          <stop offset="1" stopColor="#1E1218" />
        </linearGradient>
      </defs>

      {/* Ombre au sol */}
      <ellipse className="gloss-ombre" cx="60" cy="146" rx="28" ry="4" fill="#2A1A24" opacity="0.14" />

      <g className="gloss-flotte">
        {/* Étincelles de joie */}
        {content && (
          <g className="gloss-brille" fill="#E8836B">
            <path d="M6 34 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5Z" />
            <path d="M112 26 l2 4.5 4.5 2 -4.5 2 -2 4.5 -2 -4.5 -4.5 -2 4.5 -2Z" />
            <path d="M118 64 l1.5 3.5 3.5 1.5 -3.5 1.5 -1.5 3.5 -1.5 -3.5 -3.5 -1.5 3.5 -1.5Z" />
          </g>
        )}

        {/* Bras gauche */}
        <path
          d={content ? "M22 100 q-14 -6 -14 -28" : "M22 106 q-12 6 -10 20"}
          stroke="#5A1F38"
          strokeWidth="7"
          strokeLinecap="round"
          fill="none"
        />
        {content && <circle cx="8" cy="72" r="5.5" fill="#5A1F38" />}

        {/* Bras droit selon l'humeur */}
        {humeur === "salut" && (
          <g className="gloss-salue">
            <path d="M98 100 q16 -6 16 -30" stroke="#5A1F38" strokeWidth="7" strokeLinecap="round" fill="none" />
            <circle cx="114" cy="68" r="6" fill="#5A1F38" />
          </g>
        )}
        {humeur === "montre" && (
          <g className="gloss-montre">
            <path d="M98 100 q12 -2 22 -10" stroke="#5A1F38" strokeWidth="7" strokeLinecap="round" fill="none" />
            <circle cx="121" cy="89" r="5.5" fill="#5A1F38" />
          </g>
        )}
        {humeur === "explique" && <path d="M98 106 q12 6 10 20" stroke="#5A1F38" strokeWidth="7" strokeLinecap="round" fill="none" />}
        {content && (
          <>
            <path d="M98 100 q14 -6 14 -28" stroke="#5A1F38" strokeWidth="7" strokeLinecap="round" fill="none" />
            <circle cx="112" cy="72" r="5.5" fill="#5A1F38" />
          </>
        )}

        {/* Bouchon et bague */}
        <rect x="41" y="4" width="38" height="38" rx="11" fill={`url(#bouchon-${id})`} />
        <rect x="47" y="9" width="6" height="24" rx="3" fill="#FFFFFF" opacity="0.18" />
        <rect x="36" y="38" width="48" height="11" rx="4.5" fill="#2A1A24" />

        {/* Flacon */}
        <rect x="18" y="46" width="84" height="90" rx="30" fill={`url(#verre-${id})`} />
        <rect x="24" y="51" width="72" height="14" rx="9" fill="#FFFFFF" opacity="0.08" />
        <path d="M31 68 q-5 22 1 46" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" fill="none" opacity="0.32" />
        <circle cx="34" cy="122" r="2.6" fill="#FFFFFF" opacity="0.32" />

        {/* Yeux */}
        {content ? (
          <g stroke="#2A1A24" strokeWidth="3.2" strokeLinecap="round" fill="none">
            <path d="M43 88 q5 -7 10 0" />
            <path d="M67 88 q5 -7 10 0" />
          </g>
        ) : (
          <g className="gloss-cligne">
            <ellipse cx="48" cy="87" rx="5.2" ry="6.4" fill="#2A1A24" />
            <ellipse cx="72" cy="87" rx="5.2" ry="6.4" fill="#2A1A24" />
            <circle cx="49.8" cy="84.6" r="1.7" fill="#FFFFFF" />
            <circle cx="73.8" cy="84.6" r="1.7" fill="#FFFFFF" />
          </g>
        )}

        {/* Joues */}
        <ellipse cx="38" cy="99" rx="6.5" ry="3.8" fill="#E8836B" opacity="0.8" />
        <ellipse cx="82" cy="99" rx="6.5" ry="3.8" fill="#E8836B" opacity="0.8" />

        {/* Bouche */}
        {humeur === "salut" || content ? (
          <g>
            <path d="M52 98 q8 11 16 0 z" fill="#2A1A24" />
            <path d="M56 102.5 q4 3 8 0" fill="#E8836B" />
          </g>
        ) : (
          <path d="M54 99 q6 6 12 0" stroke="#2A1A24" strokeWidth="2.8" strokeLinecap="round" fill="none" />
        )}
      </g>
    </svg>
  );
}

const FEUILLE = `
  .gloss-flotte { animation: gloss-flotte 3.2s ease-in-out infinite; }
  .gloss-ombre { animation: gloss-ombre 3.2s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
  .gloss-cligne { animation: gloss-cligne 4.6s infinite; transform-box: fill-box; transform-origin: center; }
  .gloss-salue { animation: gloss-salue 1.1s ease-in-out infinite; transform-origin: 98px 100px; }
  .gloss-montre { animation: gloss-montre 1.4s ease-in-out infinite; transform-origin: 98px 100px; }
  .gloss-brille { animation: gloss-brille 1.6s ease-in-out infinite; }
  @keyframes gloss-flotte { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
  @keyframes gloss-ombre { 0%, 100% { transform: scaleX(1); opacity: 0.14; } 50% { transform: scaleX(0.86); opacity: 0.09; } }
  @keyframes gloss-cligne { 0%, 93%, 100% { transform: scaleY(1); } 96% { transform: scaleY(0.12); } }
  @keyframes gloss-salue { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(-16deg); } }
  @keyframes gloss-montre { 0%, 100% { transform: translateX(0); } 50% { transform: translateX(3px); } }
  @keyframes gloss-brille { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
  @media (prefers-reduced-motion: reduce) {
    .gloss-flotte, .gloss-ombre, .gloss-cligne, .gloss-salue, .gloss-montre, .gloss-brille { animation: none; }
  }
`;
