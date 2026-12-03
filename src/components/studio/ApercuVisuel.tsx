import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cx } from "@/components/espace/EspaceUI";
import {
  FORMATS,
  aimanter,
  calqueSous,
  deplacerDansLaPile,
  dupliquerCalque,
  majCalque,
  supprimerCalque,
  type Boite,
  type Calque,
  type DocumentVisuel,
  type DonneesVisuel,
} from "@/lib/studio";
import { dessinerVisuel, type Images } from "@/lib/studioRendu";

type Props = {
  doc: DocumentVisuel;
  donnees: DonneesVisuel;
  images: Images;
  /** Mode libre : sélection, déplacement, taille, rotation, clavier. */
  interactif: boolean;
  selection: string | null;
  onSelection: (id: string | null) => void;
  /** clé : regroupe une série de modifications (un glisser) en une seule étape d'historique. */
  onChange: (doc: DocumentVisuel, cle?: string) => void;
  /** Version de chargement des polices : redessine quand elles arrivent. */
  version?: number;
};

type Geste =
  | { type: "deplacer"; id: string; depart: { x: number; y: number }; origine: Calque; cle: string }
  | { type: "taille"; id: string; depart: { x: number; y: number }; origine: Calque; boite: Boite; cle: string }
  | { type: "rotation"; id: string; centre: { x: number; y: number }; cle: string };

const POIGNEE = 22;

/**
 * Le visuel en taille réelle dans un canvas réduit à l'écran, et par-dessus, en mode libre,
 * le cadre de sélection (déplacer, agrandir, tourner) avec les repères d'alignement.
 */
export function ApercuVisuel({ doc, donnees, images, interactif, selection, onSelection, onChange, version = 0 }: Props) {
  const { largeur: W, hauteur: H } = FORMATS[doc.format];
  const canvas = useRef<HTMLCanvasElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  const [boites, setBoites] = useState<Map<string, Boite>>(new Map());
  const [echelle, setEchelle] = useState(0.4);
  const [geste, setGeste] = useState<Geste | null>(null);
  const [reperes, setReperes] = useState<Array<{ axe: "x" | "y"; position: number }>>([]);

  // Dessin (à chaque modification, sur l'image suivante).
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const image = requestAnimationFrame(() => setBoites(dessinerVisuel(ctx, doc, donnees, images)));
    return () => cancelAnimationFrame(image);
  }, [doc, donnees, images, version]);

  useEffect(() => {
    const element = zone.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observateur = new ResizeObserver(([e]) => setEchelle(e.contentRect.width / W || 0.4));
    observateur.observe(element);
    return () => observateur.disconnect();
  }, [W]);

  const choisi = doc.calques.find((c) => c.id === selection) ?? null;
  const boite = choisi ? boites.get(choisi.id) : undefined;

  const point = (e: PointerEvent) => {
    const r = zone.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };

  function commencer(e: PointerEvent<HTMLDivElement>) {
    if (!interactif) return;
    const p = point(e);
    const poignee = (e.target as HTMLElement).dataset.poignee;
    const cle = `geste-${Date.now()}`;
    if (choisi && boite && poignee === "taille") setGeste({ type: "taille", id: choisi.id, depart: p, origine: choisi, boite, cle });
    else if (choisi && boite && poignee === "rotation") setGeste({ type: "rotation", id: choisi.id, centre: { x: boite.x + boite.largeur / 2, y: boite.y + boite.hauteur / 2 }, cle });
    else {
      const sous = calqueSous(p.x, p.y, doc, boites, 6 / echelle);
      onSelection(sous?.id ?? null);
      if (sous) setGeste({ type: "deplacer", id: sous.id, depart: p, origine: sous, cle });
    }
    zone.current?.focus({ preventScroll: true });
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  }

  function bouger(e: PointerEvent<HTMLDivElement>) {
    if (!geste) return;
    const p = point(e);
    if (geste.type === "deplacer") {
      const b = boites.get(geste.id);
      if (!b) return;
      const autres = [...boites.entries()].filter(([id]) => id !== geste.id && !doc.calques.find((c) => c.id === id)?.masque).map(([, x]) => x);
      const brut = { x: geste.origine.x + p.x - geste.depart.x, y: geste.origine.y + p.y - geste.depart.y };
      const cale = e.altKey ? { ...brut, reperes: [] } : aimanter(brut.x, brut.y, b.largeur, b.hauteur, doc.format, autres, 10 / Math.max(echelle, 0.2));
      setReperes(cale.reperes);
      onChange(majCalque(doc, geste.id, { x: Math.round(cale.x), y: Math.round(cale.y) }), geste.cle);
    } else if (geste.type === "taille") {
      const o = geste.origine;
      const a = (-geste.boite.rotation * Math.PI) / 180;
      const dx = p.x - geste.depart.x;
      const dy = p.y - geste.depart.y;
      const lx = dx * Math.cos(a) - dy * Math.sin(a);
      const ly = dx * Math.sin(a) + dy * Math.cos(a);
      const largeur = Math.max(40, Math.round(geste.boite.largeur + lx));
      if (o.type === "image" || o.type === "forme") {
        // Photo : proportions gardées (Maj pour les libérer) ; forme : libre.
        const libre = o.type === "forme" ? !e.shiftKey : e.shiftKey;
        const hauteur = libre ? Math.max(4, Math.round(geste.boite.hauteur + ly)) : Math.round((largeur / geste.boite.largeur) * geste.boite.hauteur);
        onChange(majCalque(doc, geste.id, { largeur, hauteur } as Partial<Calque>), geste.cle);
      } else onChange(majCalque(doc, geste.id, { largeur }), geste.cle);
    } else {
      let angle = (Math.atan2(p.y - geste.centre.y, p.x - geste.centre.x) * 180) / Math.PI + 90;
      if (angle > 180) angle -= 360;
      const pas = e.shiftKey ? 15 : 0;
      if (pas) angle = Math.round(angle / pas) * pas;
      else for (const droit of [-180, -90, 0, 90, 180]) if (Math.abs(angle - droit) < 4) angle = droit;
      onChange(majCalque(doc, geste.id, { rotation: Math.round(angle) === -180 ? 180 : Math.round(angle) }), geste.cle);
    }
  }

  function finir() {
    setGeste(null);
    setReperes([]);
  }

  function clavier(e: KeyboardEvent<HTMLDivElement>) {
    if (!interactif || !choisi) return;
    const pas = e.shiftKey ? 10 : 1;
    const fleches: Record<string, [number, number]> = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] };
    if (fleches[e.key] && !choisi.verrouille) {
      e.preventDefault();
      const [dx, dy] = fleches[e.key];
      onChange(majCalque(doc, choisi.id, { x: choisi.x + dx, y: choisi.y + dy }), `clavier-${choisi.id}`);
    } else if ((e.key === "Delete" || e.key === "Backspace") && !choisi.verrouille) {
      e.preventDefault();
      onChange(supprimerCalque(doc, choisi.id));
      onSelection(null);
    } else if (e.key === "Escape") onSelection(null);
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
      e.preventDefault();
      const copie = dupliquerCalque(doc, choisi.id);
      onChange(copie.doc);
      onSelection(copie.id);
    } else if (e.key === "]" || e.key === "[") onChange(deplacerDansLaPile(doc, choisi.id, e.key === "]" ? 1 : -1));
  }

  const cadre = useMemo(() => {
    if (!interactif || !choisi || !boite || choisi.masque) return null;
    return {
      left: boite.x * echelle,
      top: boite.y * echelle,
      width: boite.largeur * echelle,
      height: boite.hauteur * echelle,
      transform: `rotate(${boite.rotation}deg)`,
    };
  }, [interactif, choisi, boite, echelle]);

  return (
    <div
      ref={zone}
      tabIndex={interactif ? 0 : -1}
      onKeyDown={clavier}
      className="relative w-full select-none overflow-hidden rounded-md shadow-[0_18px_50px_-20px_rgba(42,26,36,0.45)] outline-none focus-visible:ring-2 focus-visible:ring-prune"
      style={{ aspectRatio: `${W} / ${H}` }}
      aria-label={interactif ? "Visuel : cliquez un élément pour le choisir, faites-le glisser pour le déplacer" : "Aperçu du visuel"}
      role={interactif ? "application" : "img"}
    >
      <canvas ref={canvas} width={W} height={H} className="absolute inset-0 h-full w-full" data-testid="visuel" />
      {interactif && (
        <div className={cx("absolute inset-0 touch-none", geste?.type === "deplacer" ? "cursor-grabbing" : "cursor-default")} onPointerDown={commencer} onPointerMove={bouger} onPointerUp={finir} onPointerCancel={finir}>
          {reperes.map((r, i) => (
            <span
              key={i}
              aria-hidden="true"
              className="pointer-events-none absolute bg-[#E8836B]"
              style={r.axe === "x" ? { left: r.position * echelle, top: 0, bottom: 0, width: 1 } : { top: r.position * echelle, left: 0, right: 0, height: 1 }}
            />
          ))}
          {cadre && (
            <div className="pointer-events-none absolute origin-center border-2 border-[#E8836B]" style={cadre}>
              {!choisi!.verrouille && (
                <>
                  <span
                    data-poignee="taille"
                    aria-hidden="true"
                    className="pointer-events-auto absolute -bottom-3 -right-3 cursor-nwse-resize rounded-full border-2 border-white bg-[#E8836B] shadow"
                    style={{ width: POIGNEE, height: POIGNEE }}
                  />
                  <span aria-hidden="true" className="absolute -top-7 left-1/2 h-5 w-0.5 -translate-x-1/2 bg-[#E8836B]" />
                  <span
                    data-poignee="rotation"
                    aria-hidden="true"
                    className="pointer-events-auto absolute -top-10 left-1/2 -translate-x-1/2 cursor-grab rounded-full border-2 border-[#E8836B] bg-white shadow"
                    style={{ width: POIGNEE, height: POIGNEE }}
                  />
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
