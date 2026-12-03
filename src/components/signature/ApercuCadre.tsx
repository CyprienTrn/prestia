import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cx } from "@/components/espace/EspaceUI";
import { fondDe, type ConfigSignature } from "@/lib/pageSignature";

/** Messages échangés avec la page d'aperçu (même origine uniquement). */
export const MESSAGE_CONFIG = "prestia:signature-config";
export const MESSAGE_PRET = "prestia:signature-pret";
/** Demande à l'aperçu de faire défiler la page jusqu'à un bloc (par exemple la grille de réservation). */
export const MESSAGE_CIBLE = "prestia:signature-cible";
export const ADRESSE_APERCU = "/apercu-signature";

export type Appareil = "ordinateur" | "telephone";
const LARGEUR_ORDINATEUR = 1280;

/** Téléphone de référence : écran de 390 × 844 (taille CSS d'un iPhone récent). */
const ECRAN = { largeur: 390, hauteur: 844 };
const BORDURE = 12;
const TELEPHONE = { largeur: ECRAN.largeur + 2 * BORDURE, hauteur: ECRAN.hauteur + 2 * BORDURE };
/** Place laissée autour du téléphone (et pour ses boutons latéraux). */
const MARGE = 24;

type Props = {
  config: ConfigSignature;
  appareil: Appareil;
  onAppareil: (a: Appareil) => void;
  /** Sur un vrai téléphone : la page occupe tout l'écran, sans cadre ni choix d'appareil. */
  pleinEcran?: boolean;
  /** Bloc à montrer dans l'aperçu (« grille:… ») ; chaque nouvelle valeur fait défiler la page jusqu'à lui. */
  cible?: string | null;
};

/**
 * Aperçu dans un cadre : la page est rendue à la vraie largeur d'un écran (ordinateur réduit à l'échelle,
 * ou téléphone dessiné à taille réelle puis réduit), et reçoit chaque modification instantanément,
 * avant même l'enregistrement du brouillon.
 */
export function ApercuCadre({ config, appareil, onAppareil, pleinEcran = false, cible = null }: Props) {
  const cadre = useRef<HTMLIFrameElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  const [pret, setPret] = useState(false);
  const [taille, setTaille] = useState({ largeur: 0, hauteur: 0 });
  const vue: Appareil | "plein" = pleinEcran ? "plein" : appareil;

  // La page d'aperçu annonce qu'elle est prête à recevoir la configuration.
  useEffect(() => {
    const ecouter = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== cadre.current?.contentWindow) return;
      if ((event.data as { type?: string } | null)?.type === MESSAGE_PRET) setPret(true);
    };
    window.addEventListener("message", ecouter);
    return () => window.removeEventListener("message", ecouter);
  }, []);

  // Nouveau cadre (changement d'appareil) : on attend qu'il se déclare prêt.
  useEffect(() => setPret(false), [vue]);

  useEffect(() => {
    if (!pret) return;
    cadre.current?.contentWindow?.postMessage({ type: MESSAGE_CONFIG, config }, window.location.origin);
  }, [config, pret]);

  useEffect(() => {
    if (!pret || !cible) return;
    cadre.current?.contentWindow?.postMessage({ type: MESSAGE_CIBLE, cible: cible.split(":")[0] }, window.location.origin);
  }, [cible, pret]);

  useEffect(() => {
    const element = zone.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observateur = new ResizeObserver(([entree]) =>
      setTaille({ largeur: entree.contentRect.width, hauteur: entree.contentRect.height }),
    );
    observateur.observe(element);
    return () => observateur.disconnect();
  }, []);

  const echelleOrdinateur = taille.largeur ? Math.min(1, taille.largeur / LARGEUR_ORDINATEUR) : 1;
  const echelleTelephone = taille.largeur
    ? Math.min(1, (taille.largeur - 2 * MARGE) / TELEPHONE.largeur, (taille.hauteur - 2 * MARGE) / TELEPHONE.hauteur)
    : 1;

  const iframe = (titre: string, classe: string, style?: CSSProperties) => (
    <iframe ref={cadre} key={vue} title={titre} src={ADRESSE_APERCU} className={cx("border-0 transition-opacity", !pret && "opacity-0", classe)} style={style} />
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      {!pleinEcran && (
        <div className="flex items-center justify-between gap-3 pb-3">
          <p className="text-small text-ink-muted">Aperçu en direct</p>
          <div role="radiogroup" aria-label="Aperçu" className="inline-flex rounded-full bg-nude p-1">
            {(
              [
                ["ordinateur", "Ordinateur"],
                ["telephone", "Téléphone"],
              ] as const
            ).map(([valeur, libelle]) => (
              <button
                key={valeur}
                type="button"
                role="radio"
                aria-checked={appareil === valeur}
                onClick={() => onAppareil(valeur)}
                className={cx(
                  "h-8 rounded-full px-3.5 text-small transition-colors",
                  appareil === valeur ? "bg-raised font-semibold text-ink shadow-card" : "text-ink-muted hover:text-ink",
                )}
              >
                {libelle}
              </button>
            ))}
          </div>
        </div>
      )}

      <div
        ref={zone}
        className={cx("relative min-h-0 flex-1 overflow-hidden", pleinEcran ? "rounded-md border border-line" : "rounded-lg border border-line", vue === "telephone" ? "bg-gradient-to-b from-nude to-[#EADBD3]" : "bg-nude")}
      >
        {!pret && (
          <p role="status" className="absolute inset-0 z-10 flex items-center justify-center text-small text-ink-muted">
            Préparation de l'aperçu…
          </p>
        )}
        {vue === "ordinateur" &&
          iframe("Aperçu de votre page sur ordinateur", "absolute left-0 top-0 origin-top-left bg-surface", {
            width: LARGEUR_ORDINATEUR,
            height: taille.hauteur / echelleOrdinateur || "100%",
            transform: `scale(${echelleOrdinateur})`,
          })}
        {vue === "plein" && iframe("Aperçu de votre page sur téléphone", "h-full w-full bg-surface")}
        {vue === "telephone" && (
          <div
            data-telephone=""
            className="absolute left-1/2 top-1/2"
            style={{ width: TELEPHONE.largeur, height: TELEPHONE.hauteur, transform: `translate(-50%, -50%) scale(${echelleTelephone})` }}
          >
            <Telephone fond={fondDe(config.style.fond).couleur}>{iframe("Aperçu de votre page sur téléphone", "h-full w-full bg-surface")}</Telephone>
          </div>
        )}
      </div>
    </div>
  );
}

/** Coque de téléphone dessinée à taille réelle (390 × 844 d'écran). */
function Telephone({ fond, children }: { fond: string; children: ReactNode }) {
  return (
    <div
      className="relative h-full w-full rounded-[60px] bg-[#1C1519]"
      style={{
        padding: BORDURE,
        boxShadow: "inset 0 0 0 2px #3A3036, inset 0 0 0 4px #120D10, 0 40px 80px -30px rgba(42, 26, 36, 0.55), 0 18px 36px -18px rgba(42, 26, 36, 0.4)",
      }}
    >
      {/* Boutons latéraux */}
      <span aria-hidden="true" className="absolute -left-[3px] top-[118px] h-[30px] w-[3px] rounded-l-sm bg-[#2A2126]" />
      <span aria-hidden="true" className="absolute -left-[3px] top-[178px] h-[62px] w-[3px] rounded-l-sm bg-[#2A2126]" />
      <span aria-hidden="true" className="absolute -left-[3px] top-[252px] h-[62px] w-[3px] rounded-l-sm bg-[#2A2126]" />
      <span aria-hidden="true" className="absolute -right-[3px] top-[200px] h-[96px] w-[3px] rounded-r-sm bg-[#2A2126]" />

      <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[48px]" style={{ backgroundColor: fond }}>
        {/* Barre d'état et îlot */}
        <div aria-hidden="true" className="relative flex h-[54px] flex-none items-center justify-between px-8 pt-1 text-[15px] font-semibold text-ink">
          <span className="w-[54px] text-center tracking-tight">9:41</span>
          <span className="absolute left-1/2 top-[11px] h-[34px] w-[122px] -translate-x-1/2 rounded-full bg-black" />
          <span className="flex items-center gap-[6px]">
            <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor">
              <rect x="0" y="8" width="3" height="4" rx="1" />
              <rect x="5" y="5.5" width="3" height="6.5" rx="1" />
              <rect x="10" y="3" width="3" height="9" rx="1" />
              <rect x="15" y="0" width="3" height="12" rx="1" />
            </svg>
            <svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor">
              <path d="M8 2.4c2.3 0 4.4.9 6 2.4l1.2-1.3A10.4 10.4 0 0 0 8 .6 10.4 10.4 0 0 0 .8 3.5L2 4.8a8.6 8.6 0 0 1 6-2.4Zm0 3.6c1.3 0 2.5.5 3.4 1.3l1.3-1.3A6.6 6.6 0 0 0 8 4.2a6.6 6.6 0 0 0-4.7 1.8l1.3 1.3C5.5 6.5 6.7 6 8 6Zm0 3.6c.5 0 .9.2 1.2.5L8 11.4 6.8 10.1c.3-.3.7-.5 1.2-.5Z" />
            </svg>
            <svg width="27" height="13" viewBox="0 0 27 13" fill="none">
              <rect x="0.5" y="0.5" width="23" height="12" rx="3.5" stroke="currentColor" opacity="0.4" />
              <rect x="2" y="2" width="20" height="9" rx="2" fill="currentColor" />
              <path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2Z" fill="currentColor" opacity="0.4" />
            </svg>
          </span>
        </div>
        <div className="relative min-h-0 flex-1">{children}</div>
        {/* Barre d'accueil */}
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-1/2 h-[5px] w-[134px] -translate-x-1/2 rounded-full bg-ink/80" />
      </div>
    </div>
  );
}
