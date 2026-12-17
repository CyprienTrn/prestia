/**
 * Annuaire de la marketplace : tous les pros visibles en une requête (fonction SQL marketplace_annuaire,
 * lisible sans compte). Même lecture que l'application mobile (prestia-mobile/src/lib/marketplaceService.ts).
 * Aucune adresse privée n'en sort : les positions sont précises pour un salon à l'adresse affichée,
 * approximatives (commune, point décalé) sinon.
 */
import { supabase } from "@/lib/supabase";
import { urlPublique } from "@/lib/portfolioService";
import type { LieuPro, PositionPro, ProAnnuaire, PromoAnnuaire } from "@/lib/marketplace";

export const CLE_ANNUAIRE = ["marketplace", "annuaire"] as const;

type Brut = Record<string, unknown>;

const texte = (v: unknown) => (typeof v === "string" ? v : "");
const nombre = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);
const LIEUX_VALIDES: LieuPro[] = ["salon", "domicile", "deplacement"];

/** Adresse d'une photo : chemin du stockage → adresse publique (une adresse complète reste telle quelle). */
const adressePhoto = (chemin: string) => (/^https?:\/\//.test(chemin) ? chemin : urlPublique(chemin));

function position(v: unknown): PositionPro | null {
  if (!v || typeof v !== "object") return null;
  const p = v as Brut;
  const lat = nombre(p.lat);
  const lng = nombre(p.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng, precision: p.precision === "adresse" ? "adresse" : "commune" };
}

function promo(v: unknown): PromoAnnuaire | null {
  if (!v || typeof v !== "object") return null;
  const p = v as Brut;
  if (!texte(p.motif)) return null;
  return {
    motif: texte(p.motif),
    type: p.type === "montant" ? "montant" : "pourcentage",
    valeur: nombre(p.valeur) || 0,
    fin: texte(p.fin) || null,
    prixCentimes: nombre(p.prix) || 0,
    prixInitialCentimes: nombre(p.prix_initial) || 0,
  };
}

export function versProAnnuaire(l: Brut): ProAnnuaire {
  const typeLieu = LIEUX_VALIDES.includes(l.type_lieu as LieuPro) ? (l.type_lieu as LieuPro) : "salon";
  const photos = Array.isArray(l.photos) ? l.photos.filter((c): c is string => typeof c === "string" && c !== "").map(adressePhoto) : [];
  const rayon = nombre(l.rayon_km);
  return {
    slug: texte(l.slug),
    nomAtelier: texte(l.nom_atelier) || "Professionnel",
    teinte: texte(l.teinte) || "#7A2E4D",
    photoProfil: texte(l.photo_profil) ? adressePhoto(texte(l.photo_profil)) : null,
    photos,
    nbPhotos: Math.max(photos.length, nombre(l.nb_photos) || 0),
    promo: promo(l.promo),
    creeLe: texte(l.cree_le),
    position: position(l.position),
    quartier: texte(l.quartier),
    ville: texte(l.ville),
    codePostal: texte(l.code_postal),
    typeLieu,
    rayonKm: typeLieu === "deplacement" && Number.isFinite(rayon) && rayon > 0 ? rayon : null,
    prixMinCentimes: nombre(l.prix_min_centimes) || 0,
    description: texte(l.description),
    specialites: Array.isArray(l.specialites) ? l.specialites.filter((s): s is string => typeof s === "string" && s.trim() !== "") : [],
  };
}

export async function chargerAnnuaire(): Promise<ProAnnuaire[]> {
  const { data, error } = await supabase.rpc("marketplace_annuaire");
  if (error) throw new Error("Impossible de charger les professionnels. Vérifiez votre connexion, puis réessayez.");
  return (Array.isArray(data) ? (data as Brut[]) : []).map(versProAnnuaire).filter((p) => p.slug);
}
