import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cx } from "@/components/espace/EspaceUI";
import {
  CLE_APERCU,
  MESSAGE_APERCU_CONFIG,
  MESSAGE_APERCU_PRET,
  MESSAGE_WIDGET,
  largeurFenetre,
  texteSurTeinte,
  type ConfigWidget,
} from "@/lib/widget";

export type AppareilWidget = "ordinateur" | "telephone";

const LARGEURS = { ordinateur: 1280, telephone: 390 } as const;
const TELEPHONE = { largeur: 390, hauteur: 780, bordure: 10 };
const MARGE = 24;
const ADRESSE = `/widget/${CLE_APERCU}`;

type Props = {
  config: ConfigWidget;
  slug: string;
  appareil: AppareilWidget;
  onAppareil: (a: AppareilWidget) => void;
  /** Sur un vrai téléphone : tout l'écran, sans choix d'appareil. */
  pleinEcran?: boolean;
};

/**
 * Aperçu du widget sur un site d'exemple, à la vraie largeur d'un écran.
 * Le widget est le vrai (même page que sur le site du professionnel), réglé en direct par message ;
 * une réservation y est simulée, jamais enregistrée.
 */
export function ApercuWidget({ config, slug, appareil, onAppareil, pleinEcran = false }: Props) {
  const zone = useRef<HTMLDivElement>(null);
  const cadre = useRef<HTMLIFrameElement | null>(null);
  const [taille, setTaille] = useState({ largeur: 0, hauteur: 0 });
  const [pret, setPret] = useState(false);
  const [hauteur, setHauteur] = useState(640);
  const [fenetre, setFenetre] = useState(false);
  const [siteSombre, setSiteSombre] = useState(false);
  const mode = config.integration.mode;
  const vue: AppareilWidget = pleinEcran ? "telephone" : appareil;
  /** Un widget est affiché (intégré, ou fenêtre ouverte par le bouton). */
  const avecCadre = mode === "integre" || fenetre;

  useEffect(() => {
    const element = zone.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observateur = new ResizeObserver(([e]) => setTaille({ largeur: e.contentRect.width, hauteur: e.contentRect.height }));
    observateur.observe(element);
    return () => observateur.disconnect();
  }, []);

  // Le cadre change (mode, fenêtre, appareil) : on attend qu'il se déclare prêt.
  const cleCadre = `${vue}:${mode}:${fenetre}`;
  useEffect(() => setPret(false), [cleCadre]);
  useEffect(() => setFenetre(false), [mode]);

  const envoyer = useCallback(() => {
    cadre.current?.contentWindow?.postMessage({ type: MESSAGE_APERCU_CONFIG, slug, config }, window.location.origin);
  }, [slug, config]);

  useEffect(() => {
    const ecouter = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || !cadre.current || event.source !== cadre.current.contentWindow) return;
      const d = event.data as { type?: string; evenement?: string; hauteur?: number } | null;
      if (d?.type === MESSAGE_APERCU_PRET) setPret(true);
      if (d?.type === MESSAGE_WIDGET && d.evenement === "hauteur" && typeof d.hauteur === "number") setHauteur(Math.max(240, Math.min(d.hauteur, 6000)));
      if (d?.type === MESSAGE_WIDGET && d.evenement === "fermer") setFenetre(false);
    };
    window.addEventListener("message", ecouter);
    return () => window.removeEventListener("message", ecouter);
  }, []);

  useEffect(() => {
    if (pret) envoyer();
  }, [pret, envoyer]);

  const largeurVirtuelle = LARGEURS[vue];
  const echelle =
    vue === "ordinateur"
      ? taille.largeur
        ? Math.min(1, taille.largeur / largeurVirtuelle)
        : 1
      : pleinEcran
        ? 1
        : taille.largeur
          ? Math.min(1, (taille.largeur - 2 * MARGE) / (TELEPHONE.largeur + 2 * TELEPHONE.bordure), (taille.hauteur - 2 * MARGE) / (TELEPHONE.hauteur + 2 * TELEPHONE.bordure))
          : 1;
  const hauteurEcran = vue === "ordinateur" ? taille.hauteur / echelle : pleinEcran ? taille.hauteur : TELEPHONE.hauteur;

  const iframe = (classe: string, style?: CSSProperties) => (
    <iframe
      key={cleCadre}
      ref={cadre}
      title="Aperçu du widget de réservation"
      src={ADRESSE}
      className={cx("block w-full border-0 bg-transparent transition-opacity", !pret && "opacity-0", classe)}
      style={style}
    />
  );

  const ecran = (
    <SiteExemple
      sombre={siteSombre}
      largeur={largeurVirtuelle}
      hauteur={hauteurEcran}
      mode={mode}
      bouton={<BoutonApercu config={config} onClick={() => setFenetre(true)} />}
      flottant={mode === "flottant" && !fenetre ? <BoutonApercu config={config} flottant onClick={() => setFenetre(true)} /> : null}
      widget={mode === "integre" ? iframe("", { height: hauteur }) : null}
      fenetre={
        fenetre ? (
          <Fenetre largeur={largeurFenetre(config.style)} petit={vue === "telephone"} onFermer={() => setFenetre(false)}>
            {iframe("h-full")}
          </Fenetre>
        ) : null
      }
    />
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
        <div role="radiogroup" aria-label="Votre site" className="inline-flex rounded-full bg-nude p-1">
          {(
            [
              [false, "Site clair"],
              [true, "Site sombre"],
            ] as const
          ).map(([valeur, libelle]) => (
            <button
              key={libelle}
              type="button"
              role="radio"
              aria-checked={siteSombre === valeur}
              onClick={() => setSiteSombre(valeur)}
              className={cx("h-8 rounded-full px-3.5 text-small transition-colors", siteSombre === valeur ? "bg-raised font-semibold text-ink shadow-card" : "text-ink-muted hover:text-ink")}
            >
              {libelle}
            </button>
          ))}
        </div>
        {!pleinEcran && (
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
                className={cx("h-8 rounded-full px-3.5 text-small transition-colors", appareil === valeur ? "bg-raised font-semibold text-ink shadow-card" : "text-ink-muted hover:text-ink")}
              >
                {libelle}
              </button>
            ))}
          </div>
        )}
      </div>

      <div ref={zone} className={cx("relative min-h-0 flex-1 overflow-hidden rounded-lg border border-line", vue === "telephone" && !pleinEcran ? "bg-gradient-to-b from-nude to-[#EADBD3]" : "bg-nude")}>
        {avecCadre && !pret && (
          <p role="status" className="pointer-events-none absolute inset-x-0 top-1/3 z-10 text-center text-small text-ink-muted">
            Préparation de l'aperçu…
          </p>
        )}
        {vue === "ordinateur" && (
          <div className="absolute left-0 top-0 origin-top-left" style={{ width: largeurVirtuelle, height: hauteurEcran, transform: `scale(${echelle})` }}>
            {ecran}
          </div>
        )}
        {vue === "telephone" && pleinEcran && <div className="absolute inset-0">{ecran}</div>}
        {vue === "telephone" && !pleinEcran && (
          <div
            className="absolute left-1/2 top-1/2 overflow-hidden rounded-[44px] bg-[#1C1519] shadow-[0_30px_60px_-25px_rgba(42,26,36,0.55)]"
            style={{
              width: TELEPHONE.largeur + 2 * TELEPHONE.bordure,
              height: TELEPHONE.hauteur + 2 * TELEPHONE.bordure,
              padding: TELEPHONE.bordure,
              transform: `translate(-50%, -50%) scale(${echelle})`,
            }}
          >
            <div className="h-full w-full overflow-hidden rounded-[34px]">{ecran}</div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Le bouton tel que widget.js le dessine sur le site. */
function BoutonApercu({ config, flottant, onClick }: { config: ConfigWidget; flottant?: boolean; onClick: () => void }) {
  const { integration: i, style } = config;
  const grand = i.tailleBouton === "grand";
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center justify-center gap-2 font-semibold leading-tight transition-transform hover:-translate-y-px"
      style={{
        background: style.teinte,
        color: texteSurTeinte(style.teinte),
        borderRadius: style.formeBoutons === "pilule" ? 999 : style.formeBoutons === "arrondi" ? 10 : 2,
        fontSize: grand ? 18 : 16,
        padding: grand ? "16px 30px" : "12px 22px",
        boxShadow: flottant ? "0 2px 6px rgba(0,0,0,.14),0 12px 32px rgba(0,0,0,.22)" : "0 1px 2px rgba(0,0,0,.08),0 6px 18px rgba(0,0,0,.12)",
        ...(flottant ? { position: "absolute", bottom: 20, [i.position === "gauche" ? "left" : "right"]: 20, zIndex: 5 } : {}),
      }}
    >
      {i.iconeBouton && (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4.5" width="18" height="16.5" rx="3" />
          <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
        </svg>
      )}
      {i.texteBouton}
    </button>
  );
}

/** Fenêtre ouverte par le bouton (comme sur le site). */
function Fenetre({ largeur, petit, onFermer, children }: { largeur: number; petit: boolean; onFermer: () => void; children: ReactNode }) {
  return (
    <div className={cx("absolute inset-0 z-10 flex items-center justify-center bg-[rgba(20,12,16,0.55)]", !petit && "p-6")} onClick={(e) => e.target === e.currentTarget && onFermer()}>
      <div className={cx("relative h-full w-full overflow-hidden bg-white shadow-[0_24px_80px_rgba(0,0,0,0.35)]", !petit && "max-h-[880px] rounded-[20px]")} style={{ maxWidth: petit ? undefined : largeur }}>
        {children}
        <button
          type="button"
          aria-label="Fermer la fenêtre de réservation"
          onClick={onFermer}
          className="absolute right-2.5 top-2.5 z-10 flex size-10 items-center justify-center rounded-full bg-white/90 text-[#2A1A24] shadow"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    </div>
  );
}

/** Un site d'exemple, neutre, pour juger le widget dans son contexte. */
function SiteExemple({
  sombre,
  largeur,
  hauteur,
  mode,
  bouton,
  flottant,
  widget,
  fenetre,
}: {
  sombre: boolean;
  largeur: number;
  hauteur: number;
  mode: ConfigWidget["integration"]["mode"];
  bouton: ReactNode;
  flottant: ReactNode;
  widget: ReactNode;
  fenetre: ReactNode;
}) {
  const c = sombre ? { fond: "#141414", texte: "#EDEDED", doux: "#2A2A2A", ligne: "#262626" } : { fond: "#FFFFFF", texte: "#1F1F1F", doux: "#ECECEC", ligne: "#EFEFEF" };
  const petit = largeur < 640;
  const lignes = (n: number, largeurs = ["100%", "92%", "70%"]) =>
    Array.from({ length: n }, (_, k) => <span key={k} aria-hidden="true" className="block h-2.5 rounded-full" style={{ width: largeurs[k % largeurs.length], background: c.doux }} />);

  return (
    <div className="relative overflow-hidden" style={{ width: "100%", height: hauteur, background: c.fond, color: c.texte }}>
      <div className="h-full overflow-y-auto">
        <header className="flex items-center justify-between border-b px-6 py-4" style={{ borderColor: c.ligne }}>
          <span className="text-[18px] font-bold tracking-tight">Votre site</span>
          {!petit && (
            <span className="flex gap-6 text-[14px] opacity-70">
              <span>Accueil</span>
              <span>Prestations</span>
              <span>Contact</span>
            </span>
          )}
        </header>
        <main className={cx("mx-auto max-w-[1120px]", petit ? "px-4 py-6" : "px-8 py-10")}>
          <div className="max-w-[620px]">
            <p className={cx("font-bold leading-tight", petit ? "text-[26px]" : "text-[36px]")}>Prendre rendez-vous</p>
            <div className="mt-4 grid gap-2.5">{lignes(3)}</div>
          </div>
          {mode === "bouton" && <div className="mt-6">{bouton}</div>}
          {widget && <div className="mt-8">{widget}</div>}
          <div className="mt-10 grid max-w-[620px] gap-2.5 pb-16">{lignes(mode === "integre" ? 3 : 9, ["100%", "96%", "88%", "60%"])}</div>
        </main>
      </div>
      {flottant}
      {fenetre}
    </div>
  );
}
