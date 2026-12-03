/**
 * Marketplace : annuaire des professionnels, recherche, filtres, tri et géométrie de la carte.
 * Logique pure (aucun appel réseau), partagée avec le site web.
 *
 * Données : la fonction SQL marketplace_annuaire (voir marketplaceService.ts).
 */
import type { TypeRemise } from "@/lib/promotions";

/* ================================================================== */
/* Types                                                               */
/* ================================================================== */

export type LieuPro = "salon" | "domicile" | "deplacement";
export type Tri = "recommandes" | "prix" | "distance" | "nouveaux";
export type Coordonnees = { lat: number; lng: number };
/** « adresse » : point précis du salon ; « commune » : zone approximative (point décalé). */
export type PositionPro = Coordonnees & { precision: "adresse" | "commune" };
export type Bornes = { ouest: number; est: number; sud: number; nord: number };

export type PromoAnnuaire = {
  motif: string;
  type: TypeRemise;
  valeur: number;
  fin: string | null;
  prixCentimes: number;
  prixInitialCentimes: number;
};

export type ProAnnuaire = {
  slug: string;
  nomAtelier: string;
  teinte: string;
  photoProfil: string | null;
  /** Adresses des photos (les mieux mises en avant d'abord), 6 au plus. */
  photos: string[];
  nbPhotos: number;
  promo: PromoAnnuaire | null;
  creeLe: string;
  position: PositionPro | null;
  quartier: string;
  ville: string;
  codePostal: string;
  typeLieu: LieuPro;
  /** Rayon d'intervention d'un pro qui se déplace. */
  rayonKm: number | null;
  /** Prix de départ (au prix réduit s'il y a une promotion), 0 sans prestation. */
  prixMinCentimes: number;
  description: string;
  specialites: string[];
};

export type Criteres = {
  /** Ville, code postal ou nom du salon. */
  texte: string;
  specialite: string | null;
  lieu: LieuPro | null;
  tri: Tri;
};

export const CRITERES_DEFAUT: Criteres = { texte: "", specialite: null, lieu: null, tri: "recommandes" };

/* ================================================================== */
/* Libellés                                                            */
/* ================================================================== */

export const LIEUX: Record<LieuPro, string> = { salon: "Au salon", domicile: "À domicile", deplacement: "Se déplace" };

export const TRIS: Record<Tri, string> = {
  recommandes: "Recommandés",
  prix: "Prix croissant",
  distance: "Les plus proches",
  nouveaux: "Nouveaux",
};

/** Spécialités proposées quand l'annuaire est encore vide. */
export const SPECIALITES_BASE = ["Gel", "Semi-permanent", "Nail art", "Chablon", "Capsules", "Manucure russe"];

/** Un pro est « Nouveau » pendant ses 30 premiers jours. */
export const JOURS_NOUVEAU = 30;
/** Rayon des « alentours » d'une ville recherchée. */
export const RAYON_ALENTOURS_KM = 20;
/** Rayon de la zone approximative dessinée autour d'un point « commune » (le point est décalé de 1,15 km au plus). */
export const RAYON_ZONE_KM = 1.2;

/* ================================================================== */
/* Texte                                                               */
/* ================================================================== */

/** Minuscules, sans accents ni tirets : « Joué-lès-Tours » → « joue les tours ». */
export function normaliser(texte: string) {
  return texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[-'’_.,]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const estCodePostal = (q: string) => /^\d{2,5}$/.test(q.replace(/\s/g, ""));

/** Le pro correspond-il à la recherche (commune, code postal, quartier ou nom) ? */
export function correspond(pro: ProAnnuaire, texte: string) {
  const q = normaliser(texte);
  if (!q) return true;
  if (estCodePostal(q)) return pro.codePostal.replace(/\s/g, "").startsWith(q.replace(/\s/g, ""));
  const champs = [pro.ville, pro.quartier, pro.nomAtelier, pro.codePostal].map(normaliser);
  if (champs.some((c) => c.includes(q))) return true;
  // « atelier tours » : chaque mot trouvé quelque part.
  const tout = champs.join(" ");
  return q.split(" ").every((mot) => tout.includes(mot));
}

/** Le texte désigne-t-il la commune du pro (et pas seulement son nom) ? */
function designeLaCommune(pro: ProAnnuaire, texte: string) {
  const q = normaliser(texte);
  if (estCodePostal(q)) return true;
  const ville = normaliser(pro.ville);
  return !!ville && (ville === q || ville.startsWith(q) || q.startsWith(ville));
}

/* ================================================================== */
/* Géométrie                                                           */
/* ================================================================== */

const RAYON_TERRE_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Distance à vol d'oiseau, en kilomètres. */
export function distanceKm(a: Coordonnees, b: Coordonnees) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * RAYON_TERRE_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** « à 650 m », « à 2,4 km », « à 18 km ». */
export function libelleDistance(km: number) {
  const metres = Math.max(100, Math.round((km * 1000) / 50) * 50);
  if (metres < 1000) return `à ${metres} m`;
  const arrondi = km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
  return `à ${String(arrondi).replace(".", ",")} km`;
}

/** Cadre qui contient tous les pros placés, ou null s'il n'y en a aucun. */
export function bornesDe(pros: Pick<ProAnnuaire, "position">[]): Bornes | null {
  const points = pros.flatMap((p) => (p.position ? [p.position] : []));
  if (points.length === 0) return null;
  const b = points.reduce<Bornes>(
    (acc, p) => ({ ouest: Math.min(acc.ouest, p.lng), est: Math.max(acc.est, p.lng), sud: Math.min(acc.sud, p.lat), nord: Math.max(acc.nord, p.lat) }),
    { ouest: Infinity, est: -Infinity, sud: Infinity, nord: -Infinity },
  );
  // Un seul point (ou des points très proches) : un cadre de quelques kilomètres autour.
  const marge = 0.02;
  if (b.est - b.ouest < marge) {
    b.ouest -= marge;
    b.est += marge;
  }
  if (b.nord - b.sud < marge) {
    b.sud -= marge;
    b.nord += marge;
  }
  return b;
}

export const dansBornes = (p: Coordonnees, b: Bornes) => p.lat >= b.sud && p.lat <= b.nord && p.lng >= b.ouest && p.lng <= b.est;

/** Polygone circulaire (GeoJSON : [lng, lat]), pour les zones de la carte. */
export function cercle(centre: Coordonnees, rayonKm: number, cotes = 48): [number, number][] {
  const points: [number, number][] = [];
  const dLat = rayonKm / 111.32;
  const dLng = rayonKm / (111.32 * Math.max(Math.cos(rad(centre.lat)), 0.01));
  for (let i = 0; i <= cotes; i++) {
    const a = (2 * Math.PI * i) / cotes;
    points.push([round6(centre.lng + dLng * Math.sin(a)), round6(centre.lat + dLat * Math.cos(a))]);
  }
  return points;
}
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

type Point = { type: "Feature"; geometry: { type: "Point"; coordinates: [number, number] }; properties: Record<string, string | number> };
type Zone = { type: "Feature"; geometry: { type: "Polygon"; coordinates: [number, number][][] }; properties: { slug: string; nature: "approximative" | "deplacement" } };
export type GeojsonCarte = {
  points: { type: "FeatureCollection"; features: Point[] };
  zones: { type: "FeatureCollection"; features: Zone[] };
};

/**
 * Données de la carte : un point par pro placé (avec son libellé), et les zones :
 * zone approximative autour d'un point « commune », rayon d'intervention d'un pro qui se déplace.
 */
export function geojsonCarte(pros: ProAnnuaire[], euros: (centimes: number) => string = String): GeojsonCarte {
  const points: Point[] = [];
  const zones: Zone[] = [];
  for (const p of pros) {
    if (!p.position) continue;
    points.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [p.position.lng, p.position.lat] },
      properties: {
        slug: p.slug,
        nom: p.nomAtelier,
        prix: p.prixMinCentimes > 0 ? euros(p.prixMinCentimes) : "",
        precision: p.position.precision,
        teinte: p.teinte,
        libelle: `${p.nomAtelier}${p.prixMinCentimes > 0 ? `, dès ${euros(p.prixMinCentimes)}` : ""}. ${libellePosition(p)}`,
      },
    });
    if (p.typeLieu === "deplacement" && p.rayonKm) {
      zones.push({ type: "Feature", geometry: { type: "Polygon", coordinates: [cercle(p.position, p.rayonKm)] }, properties: { slug: p.slug, nature: "deplacement" } });
    } else if (p.position.precision === "commune") {
      zones.push({ type: "Feature", geometry: { type: "Polygon", coordinates: [cercle(p.position, RAYON_ZONE_KM)] }, properties: { slug: p.slug, nature: "approximative" } });
    }
  }
  return { points: { type: "FeatureCollection", features: points }, zones: { type: "FeatureCollection", features: zones } };
}

/** Ce que montre le repère : « Adresse du salon, Tours », « Zone approximative, Tours »… */
export function libellePosition(p: Pick<ProAnnuaire, "position" | "typeLieu" | "rayonKm" | "ville" | "quartier">) {
  const ou = p.ville || p.quartier || "sa commune";
  if (!p.position) return "Pas encore placé sur la carte";
  if (p.typeLieu === "deplacement") return p.rayonKm ? `Se déplace jusqu'à ${p.rayonKm} km autour de ${ou}` : `Se déplace autour de ${ou}`;
  if (p.position.precision === "adresse") return `Adresse du salon, ${ou}`;
  return `Zone approximative, ${ou}`;
}

/* ================================================================== */
/* Recherche                                                           */
/* ================================================================== */

export const estNouveau = (p: Pick<ProAnnuaire, "creeLe">, maintenant: Date) => {
  const cree = Date.parse(p.creeLe);
  return Number.isFinite(cree) && maintenant.getTime() - cree < JOURS_NOUVEAU * 86_400_000;
};

const memeTexte = (a: string, b: string) => normaliser(a) === normaliser(b);

/** Score « Recommandés » : une page complète (photos, prix, description) et une promotion passent devant. */
function score(p: ProAnnuaire) {
  return (
    Math.min(p.nbPhotos, 6) * 2 +
    (p.prixMinCentimes > 0 ? 3 : 0) +
    (p.description.trim() ? 2 : 0) +
    (p.specialites.length > 0 ? 1 : 0) +
    (p.promo ? 2 : 0) +
    (p.position ? 1 : 0)
  );
}

export type ResultatRecherche = {
  resultats: ProAnnuaire[];
  /** Titre de la liste : « À Tours et alentours », « Autour de vous », « Tous les professionnels »… */
  titre: string;
  /** Point de référence des distances (votre position, ou le centre de la ville recherchée). */
  centre: Coordonnees | null;
  /** Distance au centre, par slug. */
  distances: Map<string, number>;
  /** Nombre de pros avant les filtres de spécialité et de lieu (pour « Tout revoir »). */
  avantFiltres: number;
};

/**
 * Recherche dans l'annuaire :
 * - texte : la commune, le code postal, le quartier ou le nom ; pour une commune, les pros des alentours
 *   (moins de 20 km) suivent ;
 * - depuis (« Autour de moi ») : distances à votre position ;
 * - bornes (« Rechercher dans cette zone ») : les pros placés dans le cadre de la carte ;
 * - puis les filtres (spécialité, lieu) et le tri.
 */
export function rechercher(
  pros: ProAnnuaire[],
  criteres: Criteres,
  options: { depuis?: Coordonnees | null; bornes?: Bornes | null; maintenant?: Date } = {},
): ResultatRecherche {
  const texte = criteres.texte.trim();
  let base = pros;
  let titre = "Tous les professionnels";
  let centre: Coordonnees | null = options.depuis ?? null;

  if (options.bornes) {
    const b = options.bornes;
    base = pros.filter((p) => p.position && dansBornes(p.position, b));
    titre = "Dans la zone de la carte";
    if (!centre) centre = { lat: (b.nord + b.sud) / 2, lng: (b.est + b.ouest) / 2 };
  } else if (texte) {
    const directs = pros.filter((p) => correspond(p, texte));
    const communes = directs.filter((p) => designeLaCommune(p, texte));
    const places = (communes.length ? communes : directs).flatMap((p) => (p.position ? [p.position] : []));
    if (!options.depuis && places.length > 0) {
      centre = { lat: moyenne(places.map((p) => p.lat)), lng: moyenne(places.map((p) => p.lng)) };
    }
    const alentours =
      communes.length > 0 && centre
        ? pros.filter((p) => !directs.includes(p) && p.position && distanceKm(centre!, p.position) <= RAYON_ALENTOURS_KM)
        : [];
    base = [...directs, ...alentours];
    const villes = new Set(communes.map((p) => normaliser(p.ville)));
    if (directs.length === 0) titre = `Aucun résultat pour « ${texte} »`;
    else if (communes.length > 0 && villes.size === 1 && !estCodePostal(normaliser(texte))) titre = `À ${communes[0].ville} et alentours`;
    else if (estCodePostal(normaliser(texte))) titre = `Autour de ${texte}`;
    else titre = `Résultats pour « ${texte} »`;
  } else if (options.depuis) {
    titre = "Autour de vous";
  }

  const avantFiltres = base.length;
  const filtres = base.filter(
    (p) =>
      (!criteres.specialite || p.specialites.some((s) => memeTexte(s, criteres.specialite!))) &&
      (!criteres.lieu || p.typeLieu === criteres.lieu),
  );

  const distances = new Map<string, number>();
  if (centre) for (const p of filtres) if (p.position) distances.set(p.slug, distanceKm(centre, p.position));

  const parNom = (a: ProAnnuaire, b: ProAnnuaire) => a.nomAtelier.localeCompare(b.nomAtelier, "fr");
  const parDistance = (a: ProAnnuaire, b: ProAnnuaire) => (distances.get(a.slug) ?? Infinity) - (distances.get(b.slug) ?? Infinity);
  const tri = criteres.tri === "distance" && !centre ? "recommandes" : criteres.tri;
  const resultats = [...filtres].sort((a, b) => {
    switch (tri) {
      case "prix":
        return (a.prixMinCentimes || Infinity) - (b.prixMinCentimes || Infinity) || parNom(a, b);
      case "distance":
        return parDistance(a, b) || parNom(a, b);
      case "nouveaux":
        return Date.parse(b.creeLe) - Date.parse(a.creeLe) || parNom(a, b);
      default: {
        // Une recherche par commune garde ses pros devant ceux des alentours.
        const proches = texte && !options.bornes ? Number(correspond(b, texte)) - Number(correspond(a, texte)) : 0;
        return proches || score(b) - score(a) || (centre ? parDistance(a, b) : 0) || parNom(a, b);
      }
    }
  });

  return { resultats, titre, centre, distances, avantFiltres };
}

const moyenne = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;

/** Communes les plus représentées, pour les raccourcis « Populaires ». */
export function villesPopulaires(pros: ProAnnuaire[], nombre = 6): Array<{ nom: string; nombre: number }> {
  const parVille = new Map<string, { nom: string; nombre: number }>();
  for (const p of pros) {
    const cle = normaliser(p.ville);
    if (!cle || cle === "a configurer") continue;
    const v = parVille.get(cle) ?? { nom: p.ville.trim(), nombre: 0 };
    v.nombre++;
    parVille.set(cle, v);
  }
  return [...parVille.values()].sort((a, b) => b.nombre - a.nombre || a.nom.localeCompare(b.nom, "fr")).slice(0, nombre);
}

/** Spécialités des pros de l'annuaire, les plus fréquentes d'abord (liste de base si l'annuaire est vide). */
export function specialitesDe(pros: ProAnnuaire[], nombre = 8): string[] {
  const compte = new Map<string, { nom: string; nombre: number }>();
  for (const p of pros)
    for (const s of p.specialites) {
      const cle = normaliser(s);
      if (!cle) continue;
      const v = compte.get(cle) ?? { nom: s.trim(), nombre: 0 };
      v.nombre++;
      compte.set(cle, v);
    }
  if (compte.size === 0) return SPECIALITES_BASE.slice(0, nombre);
  return [...compte.values()]
    .sort((a, b) => b.nombre - a.nombre || a.nom.localeCompare(b.nom, "fr"))
    .slice(0, nombre)
    .map((v) => v.nom);
}

/* ================================================================== */
/* Adresse de la recherche (/?q=Tours&lieu=domicile), partageable      */
/* ================================================================== */

type Params = Record<string, string | string[] | undefined>;
const premier = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function criteresDepuisParams(params: Params): Criteres {
  const lieu = premier(params.lieu);
  const tri = premier(params.tri);
  return {
    texte: premier(params.q).slice(0, 80),
    specialite: premier(params.specialite) || null,
    lieu: lieu in LIEUX ? (lieu as LieuPro) : null,
    tri: tri in TRIS ? (tri as Tri) : "recommandes",
  };
}

/** Paramètres d'adresse ; les valeurs par défaut sont retirées (undefined). */
export function parametresDe(c: Criteres): Record<"q" | "specialite" | "lieu" | "tri", string | undefined> {
  return {
    q: c.texte.trim() || undefined,
    specialite: c.specialite ?? undefined,
    lieu: c.lieu ?? undefined,
    tri: c.tri !== "recommandes" && c.tri !== "distance" ? c.tri : undefined,
  };
}
