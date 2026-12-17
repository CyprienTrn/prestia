import { useEffect, useRef, useState } from "react";
import type { GeoJSONSource, Map as CarteMapLibre, Marker } from "maplibre-gl";
import { Link } from "react-router";
import { cx } from "@/components/espace/EspaceUI";
import { euros } from "@/lib/seo";
import { bornesDe, geojsonCarte, libellePosition, LIEUX, type Bornes, type ProAnnuaire } from "@/lib/marketplace";

/**
 * Fond de carte : OpenFreeMap (données OpenStreetMap), gratuit, sans clé ni cookie.
 * Remplaçable par VITE_CARTE_STYLE (MapTiler, Stadia, style auto-hébergé…).
 */
export const STYLE_CARTE = (import.meta.env.VITE_CARTE_STYLE as string | undefined) || "https://tiles.openfreemap.org/styles/positron";
const FRANCE = { centre: [2.45, 46.6] as [number, number], zoom: 4.7 };

type Props = {
  pros: ProAnnuaire[];
  /** Pro choisi (sur la carte ou dans la liste). */
  selection: string | null;
  /** Pro survolé dans la liste : son repère s'allume. */
  survol: string | null;
  onSelection: (slug: string | null) => void;
  /** Appelé quand le visiteur déplace ou zoome la carte. */
  onBornes?: (b: Bornes) => void;
  /** Change à chaque nouvelle recherche : la carte se recadre sur les résultats. */
  cadrage: number;
  /** Position du visiteur (« Autour de moi »). */
  depuis: { lat: number; lng: number } | null;
  className?: string;
  /** Espace laissé sous la fiche du pro choisi (px) : le bouton Liste / Carte flotte en bas sur téléphone. */
  margeBas?: number;
};

/** Teintes du fond de carte, accordées à la charte (crème, mauve, sauge). */
function accorderLeFond(carte: CarteMapLibre) {
  for (const calque of carte.getStyle().layers ?? []) {
    const id = calque.id.toLowerCase();
    try {
      if (calque.type === "background") carte.setPaintProperty(calque.id, "background-color", "#F8F3F0");
      else if (calque.type === "fill" && id.includes("water")) carte.setPaintProperty(calque.id, "fill-color", "#DCE3EA");
      else if (calque.type === "fill" && /park|wood|grass|landcover|landuse/.test(id)) carte.setPaintProperty(calque.id, "fill-color", "#ECEFE6");
      else if (calque.type === "fill" && id.includes("building")) carte.setPaintProperty(calque.id, "fill-color", "#EFE6E2");
      else if (calque.type === "line" && id.includes("water")) carte.setPaintProperty(calque.id, "line-color", "#CBD6E0");
      else if (calque.type === "symbol" && /place|label/.test(id)) carte.setPaintProperty(calque.id, "text-color", "#6E5A66");
    } catch {
      /* calque sans cette propriété : on le laisse tel quel */
    }
  }
}

/** Repère d'un pro : pastille avec son prix de départ. Pointillés pour une zone approximative. */
function creerRepere(p: ProAnnuaire, onClic: () => void) {
  const el = document.createElement("button");
  el.type = "button";
  el.dataset.slug = p.slug;
  el.dataset.precision = p.position?.precision ?? "";
  el.setAttribute("aria-label", `${p.nomAtelier}, dès ${euros(p.prixMinCentimes)}. ${libellePosition(p)}`);
  el.className =
    "repere-pro group/repere flex items-center gap-1 rounded-full border px-2.5 py-1 text-[13px] font-semibold shadow-[0_2px_8px_rgba(42,26,36,0.18)] transition-[transform,background-color,color] duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-prune";
  const pastille = document.createElement("span");
  pastille.setAttribute("aria-hidden", "true");
  pastille.className = "size-2 rounded-full";
  pastille.style.backgroundColor = p.teinte;
  const prix = document.createElement("span");
  prix.textContent = p.prixMinCentimes ? euros(p.prixMinCentimes) : p.nomAtelier;
  el.append(pastille, prix);
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    onClic();
  });
  return el;
}

function styliserRepere(el: HTMLElement, actif: boolean) {
  const approx = el.dataset.precision === "commune";
  el.classList.toggle("bg-prune", actif);
  el.classList.toggle("text-on-prune", actif);
  el.classList.toggle("border-prune", actif);
  el.classList.toggle("scale-110", actif);
  el.classList.toggle("bg-raised", !actif);
  el.classList.toggle("text-ink", !actif);
  el.classList.toggle("border-dashed", approx && !actif);
  el.classList.toggle("border-prune/60", approx && !actif);
  el.classList.toggle("border-line", !approx && !actif);
  el.style.zIndex = actif ? "3" : approx ? "1" : "2";
}

export function CartePros({ pros, selection, survol, onSelection, onBornes, cadrage, depuis, className, margeBas = 12 }: Props) {
  const conteneur = useRef<HTMLDivElement>(null);
  const carte = useRef<CarteMapLibre | null>(null);
  const lib = useRef<typeof import("maplibre-gl") | null>(null);
  const reperes = useRef(new Map<string, Marker>());
  const repereMoi = useRef<Marker | null>(null);
  const [etat, setEtat] = useState<"chargement" | "prete" | "indisponible">("chargement");
  const derniers = useRef({ pros, onSelection, onBornes, selection, survol, cadrage });
  derniers.current = { pros, onSelection, onBornes, selection, survol, cadrage };
  // Dernier cadrage appliqué : la carte se cadre au chargement, puis à chaque nouvelle recherche seulement.
  const cadrageFait = useRef<number | null>(null);

  // Création de la carte (une fois).
  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const maplibre = await import("maplibre-gl");
        await import("maplibre-gl/dist/maplibre-gl.css");
        if (annule || !conteneur.current) return;
        lib.current = maplibre;
        const m = new maplibre.Map({
          container: conteneur.current,
          style: STYLE_CARTE,
          center: FRANCE.centre,
          zoom: FRANCE.zoom,
          attributionControl: { compact: true },
          cooperativeGestures: false,
          dragRotate: false,
          pitchWithRotate: false,
          locale: {
            "NavigationControl.ZoomIn": "Zoomer",
            "NavigationControl.ZoomOut": "Dézoomer",
            "AttributionControl.ToggleAttribution": "Afficher les crédits",
          },
        });
        m.touchZoomRotate.disableRotation();
        m.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
        carte.current = m;

        m.on("load", () => {
          accorderLeFond(m);
          const { points, zones } = geojsonCarte(derniers.current.pros);
          m.addSource("zones", { type: "geojson", data: zones });
          m.addSource("pros", { type: "geojson", data: points, cluster: true, clusterRadius: 46, clusterMaxZoom: 12 });
          m.addLayer({
            id: "zones-fond",
            type: "fill",
            source: "zones",
            paint: { "fill-color": "#7A2E4D", "fill-opacity": ["match", ["get", "nature"], "deplacement", 0.05, 0.09] },
          });
          m.addLayer({
            id: "zones-bord",
            type: "line",
            source: "zones",
            paint: { "line-color": "#7A2E4D", "line-opacity": 0.45, "line-width": 1.4, "line-dasharray": [2, 2] },
          });
          m.addLayer({
            id: "groupes",
            type: "circle",
            source: "pros",
            filter: ["has", "point_count"],
            paint: {
              "circle-color": "#7A2E4D",
              "circle-radius": ["step", ["get", "point_count"], 18, 5, 22, 15, 28],
              "circle-stroke-color": "#FBF7F4",
              "circle-stroke-width": 3,
            },
          });
          // Le nombre s'écrit avec les polices du fond de carte (absentes d'un fond minimal).
          if (m.getStyle().glyphs) m.addLayer({
            id: "groupes-nombre",
            type: "symbol",
            source: "pros",
            filter: ["has", "point_count"],
            layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": 13, "text-font": ["Noto Sans Bold"], "text-allow-overlap": true },
            paint: { "text-color": "#FFFFFF" },
          });
          m.on("click", "groupes", async (e) => {
            const f = e.features?.[0];
            const source = m.getSource("pros") as GeoJSONSource | undefined;
            if (!f || !source) return;
            const zoom = await source.getClusterExpansionZoom(f.properties?.cluster_id as number);
            m.easeTo({ center: (f.geometry as unknown as { coordinates: [number, number] }).coordinates, zoom: Math.min(zoom + 0.3, 15) });
          });
          m.on("mouseenter", "groupes", () => (m.getCanvas().style.cursor = "pointer"));
          m.on("mouseleave", "groupes", () => (m.getCanvas().style.cursor = ""));
          m.on("click", (e) => {
            if (!m.queryRenderedFeatures(e.point, { layers: ["groupes"] }).length) derniers.current.onSelection(null);
          });
          m.on("moveend", (e) => {
            if (!(e as { originalEvent?: unknown }).originalEvent) return;
            const b = m.getBounds();
            derniers.current.onBornes?.({ ouest: b.getWest(), est: b.getEast(), sud: b.getSouth(), nord: b.getNorth() });
          });
          m.on("render", () => majReperes());
          cadrer(false);
          cadrageFait.current = derniers.current.cadrage;
          setEtat("prete");
        });
        m.on("error", (e) => {
          // Fond de carte injoignable (hors ligne, bloqué) : on le dit plutôt que d'afficher un cadre vide.
          if (!m.isStyleLoaded() && /style|fetch|load/i.test(String((e as { error?: Error }).error?.message ?? ""))) setEtat("indisponible");
        });
      } catch {
        if (!annule) setEtat("indisponible");
      }
    })();
    return () => {
      annule = true;
      reperes.current.forEach((r) => r.remove());
      reperes.current.clear();
      carte.current?.remove();
      carte.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Repères HTML des pros non regroupés : créés ou retirés au fil des déplacements. */
  function majReperes() {
    const m = carte.current;
    const maplibre = lib.current;
    if (!m || !maplibre || !m.getSource("pros")) return;
    const visibles = new Set<string>();
    for (const f of m.querySourceFeatures("pros")) {
      if (f.properties?.cluster) continue;
      const slug = String(f.properties?.slug ?? "");
      if (!slug || visibles.has(slug)) continue;
      visibles.add(slug);
      if (reperes.current.has(slug)) continue;
      const p = derniers.current.pros.find((x) => x.slug === slug);
      if (!p?.position) continue;
      const el = creerRepere(p, () => derniers.current.onSelection(slug));
      styliserRepere(el, slug === derniers.current.selection || slug === derniers.current.survol);
      reperes.current.set(slug, new maplibre.Marker({ element: el, anchor: "bottom" }).setLngLat([p.position.lng, p.position.lat]).addTo(m));
    }
    for (const [slug, r] of reperes.current) {
      if (!visibles.has(slug)) {
        r.remove();
        reperes.current.delete(slug);
      }
    }
  }

  function cadrer(anime: boolean) {
    const m = carte.current;
    if (!m) return;
    const b = bornesDe(derniers.current.pros);
    if (!b) return m.jumpTo({ center: FRANCE.centre, zoom: FRANCE.zoom });
    m.fitBounds(
      [
        [b.ouest, b.sud],
        [b.est, b.nord],
      ],
      { padding: 48, maxZoom: 13.5, duration: anime ? 700 : 0 },
    );
  }

  // Nouveaux résultats : données de la carte mises à jour.
  useEffect(() => {
    const m = carte.current;
    if (etat !== "prete" || !m) return;
    const { points, zones } = geojsonCarte(pros);
    (m.getSource("pros") as GeoJSONSource | undefined)?.setData(points);
    (m.getSource("zones") as GeoJSONSource | undefined)?.setData(zones);
    reperes.current.forEach((r) => r.remove());
    reperes.current.clear();
    m.once("idle", majReperes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pros, etat]);

  // Nouvelle recherche : recadrage.
  useEffect(() => {
    if (etat !== "prete" || cadrageFait.current === cadrage) return;
    cadrageFait.current = cadrage;
    cadrer(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cadrage, etat]);

  // Sélection et survol : repères allumés ; le pro choisi est ramené dans le cadre si besoin.
  useEffect(() => {
    reperes.current.forEach((r, slug) => styliserRepere(r.getElement(), slug === selection || slug === survol));
    const m = carte.current;
    const p = pros.find((x) => x.slug === selection);
    if (m && p?.position && !m.getBounds().contains([p.position.lng, p.position.lat])) {
      m.easeTo({ center: [p.position.lng, p.position.lat], duration: 500 });
    }
  }, [selection, survol, pros]);

  // Position du visiteur.
  useEffect(() => {
    const m = carte.current;
    const maplibre = lib.current;
    repereMoi.current?.remove();
    repereMoi.current = null;
    if (!m || !maplibre || !depuis || etat !== "prete") return;
    const el = document.createElement("span");
    el.setAttribute("aria-label", "Votre position");
    el.className = "block size-4 rounded-full border-[3px] border-white bg-[#2F6FDB] shadow-[0_0_0_6px_rgba(47,111,219,0.18)]";
    repereMoi.current = new maplibre.Marker({ element: el }).setLngLat([depuis.lng, depuis.lat]).addTo(m);
    m.easeTo({ center: [depuis.lng, depuis.lat], zoom: Math.max(m.getZoom(), 11.5), duration: 700 });
  }, [depuis, etat]);

  const choisi = pros.find((p) => p.slug === selection) ?? null;
  const nonPlaces = pros.filter((p) => !p.position).length;

  return (
    <div role="region" aria-label="Carte des professionnels" className={cx("relative isolate overflow-hidden bg-[#F3ECE8]", className)}>
      {/* MapLibre impose position: relative à ce conteneur : sa taille doit venir de h-full / w-full. */}
      <div ref={conteneur} className="h-full w-full" />

      {etat === "chargement" && (
        <div className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <span className="size-8 animate-spin rounded-full border-[3px] border-prune-soft border-t-prune" />
        </div>
      )}
      {etat === "indisponible" && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
          <p className="max-w-[260px] text-small text-ink-muted">La carte ne peut pas s'afficher sur cet appareil. La liste des professionnels reste complète.</p>
        </div>
      )}

      {etat === "prete" && (
        <div className={cx("pointer-events-none absolute left-3 top-3 rounded-md bg-raised/95 px-3 py-2 text-[12px] leading-5 text-ink shadow-card backdrop-blur", choisi && "max-sm:hidden")}>
          <p className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-3 w-5 rounded-full border border-line bg-raised" /> Adresse du salon
          </p>
          <p className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-3 w-5 rounded-full border border-dashed border-prune/60 bg-prune/10" /> Zone approximative
          </p>
          {nonPlaces > 0 && (
            <p className="mt-1 text-ink-muted">
              {nonPlaces} professionnel{nonPlaces > 1 ? "s" : ""} pas encore placé{nonPlaces > 1 ? "s" : ""}
            </p>
          )}
        </div>
      )}

      {choisi && (
        <article
          style={{ bottom: margeBas }}
          className="absolute inset-x-3 z-10 mx-auto flex max-w-[420px] gap-3 rounded-[20px] border border-line bg-raised p-2.5 shadow-[0_12px_32px_rgba(42,26,36,0.22)]"
        >
          <div className="size-24 flex-none overflow-hidden rounded-[14px]" style={{ backgroundColor: choisi.teinte }}>
            {choisi.photos[0] && <img src={choisi.photos[0]} alt="" className="h-full w-full object-cover" />}
          </div>
          <div className="min-w-0 flex-1 py-0.5">
            <div className="flex items-start justify-between gap-2">
              <h3 className="truncate font-display text-[17px] font-semibold leading-tight text-ink">{choisi.nomAtelier}</h3>
              <button
                type="button"
                onClick={() => onSelection(null)}
                aria-label="Fermer"
                className="-mr-1 -mt-1 flex size-8 flex-none items-center justify-center rounded-full text-ink-muted hover:bg-surface hover:text-ink"
              >
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="M2 2l10 10M12 2L2 12" />
                </svg>
              </button>
            </div>
            <p className="truncate text-small text-ink-muted">{[choisi.quartier || choisi.ville, LIEUX[choisi.typeLieu]].filter(Boolean).join(" · ")}</p>
            <p className="mt-0.5 text-[12px] text-ink-muted">{libellePosition(choisi)}</p>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              {choisi.prixMinCentimes > 0 && <span className="text-small font-semibold text-ink">dès {euros(choisi.prixMinCentimes)}</span>}
              <Link to={`/pros/${choisi.slug}`} className="text-small font-semibold text-prune">
                Voir la page<span className="sr-only"> de {choisi.nomAtelier}</span>
              </Link>
            </div>
          </div>
        </article>
      )}
    </div>
  );
}

export default CartePros;
