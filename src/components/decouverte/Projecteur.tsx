import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router";
import { placerBulle, type Placement, type Rect } from "@/lib/decouverte";

const ATTENTE_MAX = 2500;
const LARGEUR_BULLE = 380;
const ECRAN_TELEPHONE = 640;
/** Durée du glissement d'un élément à l'autre. */
const DUREE = 480;
/** Courbe douce au départ comme à l'arrivée. */
const COURBE = "cubic-bezier(0.65, 0, 0.35, 1)";
/** Défilement jugé terminé quand l'élément n'a pas bougé pendant ce nombre d'images. */
const IMAGES_STABLES = 5;
const ATTENTE_DEFILEMENT_MAX = 1200;
const MARGE = 8;
const VOILE = "rgba(42, 26, 36, 0.55)";
const CORAIL = "232, 131, 107";

/** Premier élément visible parmi les sélecteurs, dans l'ordre. */
export function trouverCible(cibles: string[] | undefined): HTMLElement | null {
  for (const selecteur of cibles ?? []) {
    let elements: NodeListOf<HTMLElement>;
    try {
      elements = document.querySelectorAll<HTMLElement>(selecteur);
    } catch {
      continue;
    }
    for (const el of elements) {
      if (el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden") return el;
    }
  }
  return null;
}

const mouvementsReduits = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Fait défiler la page jusqu'à l'élément, sans décaler les barres d'onglets horizontales.
 * Sur téléphone, l'élément est placé dans le haut de l'écran : la bulle occupe le bas.
 */
function amenerEnVue(el: HTMLElement) {
  if (!el.scrollIntoView) return;
  if (window.innerWidth < ECRAN_TELEPHONE) {
    el.scrollIntoView({ block: "start", inline: "nearest" });
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.15 && window.scrollY > 0) window.scrollBy(0, r.top - window.innerHeight * 0.18);
  } else {
    el.scrollIntoView({ block: "center", inline: "nearest", behavior: mouvementsReduits() ? "auto" : "smooth" });
  }
}

const mesure = (el: HTMLElement): Rect => {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
};

const memeRect = (a: Rect | null, b: Rect) => !!a && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height;

/**
 * Appelle `fini` quand l'élément ne bouge plus (fin du défilement doux), ou au bout d'un délai.
 * Renvoie de quoi annuler l'attente.
 */
function attendreImmobile(el: HTMLElement, fini: () => void): () => void {
  let image = 0;
  let stables = 0;
  let avant = mesure(el);
  const debut = performance.now();
  const suivre = () => {
    const r = mesure(el);
    stables = r.top === avant.top && r.left === avant.left ? stables + 1 : 0;
    avant = r;
    if (stables >= IMAGES_STABLES || performance.now() - debut > ATTENTE_DEFILEMENT_MAX) return fini();
    image = requestAnimationFrame(suivre);
  };
  image = requestAnimationFrame(suivre);
  return () => cancelAnimationFrame(image);
}

/**
 * Met un élément en lumière (le reste de l'écran est assombri) et pose une bulle à côté.
 *
 * D'une étape à l'autre, la zone éclairée ne disparaît pas : elle reste sur l'élément précédent
 * le temps que la page de l'étape s'ouvre et défile, puis glisse jusqu'au suivant. La bulle s'efface
 * pendant ce trajet et réapparaît en fondu à côté du nouvel élément. Une fois arrivée, la zone suit
 * l'élément sans animation (défilement, redimensionnement), pour rester collée à lui.
 *
 * Une page qui se charge remplace souvent ses éléments (chargement, puis contenu) : si l'élément montré
 * disparaît, ou si un repère plus précis apparaît, la zone glisse vers lui au lieu de s'éteindre.
 * Sans élément trouvé, la zone se referme au centre : tout l'écran est assombri.
 * Sur téléphone, la bulle est toujours posée en bas de l'écran.
 */
export function Projecteur({
  cibles,
  cle,
  route,
  children,
  etiquette,
  onEchap,
}: {
  cibles?: string[];
  /** Change à chaque étape : relance la recherche de l'élément. */
  cle: string;
  /** Page où se trouve l'élément : rien n'est cherché avant d'y être (sinon, la page précédente prêterait le sien). */
  route?: string;
  children: ReactNode;
  etiquette: string;
  onEchap?: () => void;
}) {
  const { pathname } = useLocation();
  const surLaPage = !route || pathname === route;
  const [rect, setRect] = useState<Rect | null>(null);
  /** Le prochain changement de zone glisse (changement d'élément) ou suit sans animation. */
  const [anime, setAnime] = useState(false);
  /** Bulle montrée : fausse pendant la recherche et le glissement. */
  const [bulleVisible, setBulleVisible] = useState(false);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [telephone, setTelephone] = useState(() => window.innerWidth < ECRAN_TELEPHONE);
  const bulle = useRef<HTMLDivElement>(null);
  const cible = useRef<HTMLElement | null>(null);
  const ciblesCourantes = useRef(cibles);
  ciblesCourantes.current = cibles;
  /** recherche : on attend la page, l'élément ou la fin du défilement ; glisse : animation en cours ; suit : collée à l'élément. */
  const phase = useRef<"recherche" | "glisse" | "suit">("recherche");
  /** Depuis quand plus aucun élément n'est trouvé, pendant le suivi. */
  const perduDepuis = useRef<number | null>(null);
  /** Minuteurs et attente du trajet en cours : un nouveau trajet annule le précédent. */
  const trajet = useRef<{ minuteurs: number[]; annuler: () => void }>({ minuteurs: [], annuler: () => {} });

  function annulerTrajet() {
    trajet.current.annuler();
    trajet.current.minuteurs.forEach((m) => window.clearTimeout(m));
    trajet.current = { minuteurs: [], annuler: () => {} };
  }

  /** Glisse jusqu'à la zone donnée (null : le centre), puis suit l'élément. */
  function arriver(r: Rect | null) {
    const reduit = mouvementsReduits();
    phase.current = "glisse";
    perduDepuis.current = null;
    setAnime(!reduit);
    setRect(r);
    // La bulle apparaît pendant la seconde moitié du glissement : l'œil suit la zone, puis lit.
    trajet.current.minuteurs.push(window.setTimeout(() => setBulleVisible(true), reduit ? 0 : DUREE * 0.45));
    trajet.current.minuteurs.push(
      window.setTimeout(() => {
        phase.current = "suit";
        setAnime(false);
      }, reduit ? 0 : DUREE),
    );
  }

  /** Amène l'élément à l'écran, attend la fin du défilement, puis y glisse. */
  function allerVers(el: HTMLElement) {
    annulerTrajet();
    phase.current = "recherche";
    cible.current = el;
    setBulleVisible(false);
    amenerEnVue(el);
    trajet.current.annuler = attendreImmobile(el, () => {
      if (el.isConnected) return arriver(mesure(el));
      // Remplacé pendant le défilement : on reprend avec le nouvel élément.
      const autre = trouverCible(ciblesCourantes.current);
      if (autre) allerVers(autre);
      else arriver(null);
    });
  }

  // À chaque étape, une fois sur sa page : chercher l'élément, puis y aller.
  useEffect(() => {
    annulerTrajet();
    phase.current = "recherche";
    cible.current = null;
    setBulleVisible(false);
    // Pas encore sur la page de l'étape : la zone reste où elle est, en attendant.
    if (!surLaPage) return;

    if (!cibles || cibles.length === 0) {
      arriver(null);
      return annulerTrajet;
    }
    const debut = Date.now();
    const chercher = () => {
      const el = trouverCible(cibles);
      if (el) return allerVers(el);
      if (Date.now() - debut < ATTENTE_MAX) trajet.current.minuteurs.push(window.setTimeout(chercher, 120));
      else arriver(null);
    };
    chercher();
    return annulerTrajet;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, surLaPage]);

  // Une fois arrivée, la zone suit l'élément (défilement, redimensionnement, contenu qui bouge), sans animation.
  // Si l'élément est remplacé, ou si un repère plus précis apparaît, elle glisse vers lui.
  useEffect(() => {
    let image = 0;
    const suivre = () => {
      if (image) return;
      image = requestAnimationFrame(() => {
        image = 0;
        setTelephone(window.innerWidth < ECRAN_TELEPHONE);
        if (phase.current !== "suit") return;
        const cibles = ciblesCourantes.current;
        if (!cibles || cibles.length === 0) return;

        const meilleur = trouverCible(cibles);
        if (meilleur && meilleur !== cible.current) return allerVers(meilleur);
        if (!meilleur) {
          // Élément momentanément absent (page qui se redessine) : la zone l'attend, puis se referme.
          perduDepuis.current ??= Date.now();
          if (Date.now() - perduDepuis.current > ATTENTE_MAX) {
            cible.current = null;
            perduDepuis.current = null;
            setAnime(!mouvementsReduits());
            setRect(null);
          }
          return;
        }
        perduDepuis.current = null;
        const r = mesure(meilleur);
        setRect((avant) => (memeRect(avant, r) ? avant : r));
      });
    };
    window.addEventListener("resize", suivre);
    window.addEventListener("scroll", suivre, true);
    const intervalle = window.setInterval(suivre, 300);
    return () => {
      window.removeEventListener("resize", suivre);
      window.removeEventListener("scroll", suivre, true);
      window.clearInterval(intervalle);
      cancelAnimationFrame(image);
      annulerTrajet();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    const b = bulle.current;
    if (!b) return;
    const largeur = Math.min(LARGEUR_BULLE, window.innerWidth - 32);
    setPlacement(placerBulle(rect, { largeur, hauteur: b.offsetHeight || 220 }, { largeur: window.innerWidth, hauteur: window.innerHeight }));
  }, [rect, cle, telephone, bulleVisible]);

  useEffect(() => {
    if (!onEchap) return;
    const touche = (e: KeyboardEvent) => e.key === "Escape" && onEchap();
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [onEchap]);

  // Sans élément : une zone de taille nulle au centre, donc tout l'écran voilé. La zone ne quitte jamais l'écran,
  // ce qui permet de glisser d'un élément au centre et inversement.
  const zone = rect
    ? { top: rect.top - MARGE, left: rect.left - MARGE, width: rect.width + 2 * MARGE, height: rect.height + 2 * MARGE }
    : { top: window.innerHeight / 2, left: window.innerWidth / 2, width: 0, height: 0 };
  const glissement = (proprietes: string[]) => (anime ? proprietes.map((p) => `${p} ${DUREE}ms ${COURBE}`).join(", ") : "none");

  return createPortal(
    <div data-decouverte="" className="fixed inset-0 z-[70]">
      <div
        aria-hidden="true"
        data-projecteur={rect ? "" : undefined}
        className="pointer-events-none absolute rounded-lg"
        style={{
          ...zone,
          // Contour corail et voile dans la même ombre : l'un et l'autre glissent ensemble.
          boxShadow: `0 0 0 2px rgba(${CORAIL}, ${rect ? 1 : 0}), 0 0 0 9999px ${VOILE}`,
          transition: glissement(["top", "left", "width", "height", "box-shadow"]),
          willChange: anime ? "top, left, width, height" : undefined,
        }}
      />
      <div
        ref={bulle}
        role="dialog"
        aria-modal="true"
        aria-label={etiquette}
        className={telephone ? "absolute inset-x-3 bottom-3 rounded-lg bg-raised p-4 shadow-card" : "absolute rounded-lg bg-raised p-5 shadow-card"}
        style={{
          ...(telephone
            ? {}
            : { width: Math.min(LARGEUR_BULLE, window.innerWidth - 32), top: placement?.top ?? "50%", left: placement?.left ?? "50%" }),
          // Au changement d'étape, la bulle s'efface aussitôt (le nouveau texte n'apparaît pas à l'ancienne place),
          // se repositionne, puis réapparaît en fondu avec une légère montée.
          opacity: bulleVisible && (placement || telephone) ? 1 : 0,
          transform: bulleVisible ? "translateY(0)" : "translateY(6px)",
          transition: bulleVisible ? "opacity 240ms ease-out, transform 240ms ease-out" : "none",
        }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
