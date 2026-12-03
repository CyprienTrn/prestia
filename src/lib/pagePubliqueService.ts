import type { PromoPrestation } from "@/lib/promotions";
import { supabase } from "@/lib/supabase";
import type { ExceptionPlanning, SemaineType } from "@/lib/exceptionsPlanningService";
import { plagesParJourDepuisJson, semaineDepuisJson } from "@/lib/horairesSemaine";
import type { AcompteAnnulation, TypeLieu } from "@/lib/reglagesService";

export type OptionPublique = {
  id: string;
  nom: string;
  description: string;
  prixCentimes: number;
  dureeMinutes: number;
  unite: "forfait" | "ongle";
};

export type PrestationPublique = {
  id: string;
  nom: string;
  description: string;
  dureeMinutes: number;
  prixCentimes: number;
  pauseMinutes: number;
  categorie: string | null;
  options: OptionPublique[];
  acompteType: "aucun" | "fixe" | "pourcentage";
  acompteValeur: number;
  /** Promotion en cours : prixCentimes est alors le prix réduit, et promo.prixInitialCentimes le prix habituel. */
  promo?: PromoPrestation | null;
};

export type RealisationPublique = {
  id: string;
  url: string;
  urlVignette: string;
  largeur: number | null;
  hauteur: number | null;
  couleur: string;
  legende: string;
  prestationId: string | null;
  aLaUne: boolean;
  creeLe: string;
};

/** Personne de l'équipe réservable en ligne (prénom seulement). */
export type PersonneEquipe = {
  id: string;
  prenom: string;
  couleur: string;
  titulaire: boolean;
  toutesPrestations: boolean;
  /** Prestations qu'elle fait, quand elle ne les fait pas toutes. */
  prestations: string[];
  /** Ses propres horaires ; null : ceux du salon. */
  semaine: SemaineType | null;
};

export type PagePublique = {
  proId: string;
  slug: string;
  nomAtelier: string;
  description: string;
  /** Photo d'accueil choisie dans Réglages (adresse publique), ou "" : la première photo à la une la remplace. */
  photoProfilUrl: string;
  specialites: string[];
  telephone: string | null;
  instagram: string;
  typeLieu: TypeLieu;
  ville: string;
  quartier: string;
  adresse: string | null;
  codePostal: string | null;
  rayonKm: number | null;
  teinte: string;
  delaiMinHeures: number;
  horizonJours: number;
  pasCreneauxMinutes: number;
  battementMinutes: number;
  annulationDelaiHeures: number;
  annulationEnLigne: boolean;
  acompteAnnulation: AcompteAnnulation;
  politiqueTexte: string;
  /** null si les horaires de la pro ne sont pas lisibles. */
  semaine: SemaineType | null;
  prestations: PrestationPublique[];
  /** Exceptions du salon (tout le monde), sans motif. */
  exceptions: ExceptionPlanning[];
  /** Absences et ouvertures propres à une personne de l'équipe (collaborateurId renseigné). */
  exceptionsEquipe?: ExceptionPlanning[];
  /** Personnes réservables, titulaire d'abord. undefined : base sans équipe (une seule personne). */
  equipe?: PersonneEquipe[];
  /** Publiées, à la une d'abord. Jamais de lien vers la cliente. */
  realisations: RealisationPublique[];
  /** Créneaux déjà pris (ISO). null : disponibilités non calculables, on ne les affiche pas. */
  occupes: Array<{ debut: string; fin: string; collaborateurId?: string | null }> | null;
};

/* ------------------------------------------------------------------ */
/* Lecture tolérante : la fonction SQL renvoie les lignes brutes en JSON */
/* ------------------------------------------------------------------ */

type Brut = Record<string, unknown>;

const lire = (objet: Brut, ...cles: string[]) => {
  for (const cle of cles) if (objet[cle] !== undefined && objet[cle] !== null) return objet[cle];
  return undefined;
};
const texte = (objet: Brut, ...cles: string[]) => {
  const v = lire(objet, ...cles);
  return typeof v === "string" ? v : v === undefined ? "" : String(v);
};
const nombre = (objet: Brut, ...cles: string[]) => {
  const v = Number(lire(objet, ...cles));
  return Number.isFinite(v) ? v : 0;
};

/** Centimes, que la colonne soit en centimes ou en euros. */
function centimes(objet: Brut) {
  const enCentimes = lire(objet, "prix_centimes", "prixCentimes");
  if (enCentimes !== undefined) return Math.round(Number(enCentimes));
  const enEuros = lire(objet, "prix", "tarif");
  return enEuros === undefined ? 0 : Math.round(Number(enEuros) * 100);
}

function option(brut: Brut): OptionPublique {
  return {
    id: texte(brut, "id"),
    nom: texte(brut, "nom", "name"),
    description: texte(brut, "description"),
    prixCentimes: centimes(brut),
    dureeMinutes: nombre(brut, "duree_minutes", "dureeMinutes", "duree"),
    unite: texte(brut, "unite") === "ongle" ? "ongle" : "forfait",
  };
}

const hhmm = (v: unknown) => (typeof v === "string" ? v.slice(0, 5) : null);

/** Conversion du JSON de page_publique (exportée pour les tests). */
export function versPage(donnees: Brut): PagePublique {
  const page = (donnees.page ?? {}) as Brut;
  const semaineBrute = (donnees.semaine ?? {}) as Brut;
  const catalogueOptions = ((donnees.options as Brut[] | undefined) ?? []).map(option);
  const categories = new Map(((donnees.categories as Brut[] | undefined) ?? []).map((c) => [texte(c, "id"), texte(c, "nom", "name")]));

  const jours = semaineBrute.jours_ouverts;
  const semaine: SemaineType | null =
    Array.isArray(jours) && semaineBrute.heure_ouverture != null && semaineBrute.heure_fermeture != null
      ? {
          joursOuverts: jours.map(Number),
          heureOuverture: Number(semaineBrute.heure_ouverture),
          heureFermeture: Number(semaineBrute.heure_fermeture),
          plagesParJour: plagesParJourDepuisJson(semaineBrute.horaires_semaine),
        }
      : null;

  const prestations = ((donnees.prestations as Brut[] | undefined) ?? []).map((p): PrestationPublique => {
    // Options : objets complets (JSON dans la prestation) ou identifiants à retrouver dans le catalogue.
    const optionsBrutes = (lire(p, "options", "option_ids", "options_ids") as unknown[] | undefined) ?? [];
    const options = optionsBrutes
      .map((o) =>
        typeof o === "string" || typeof o === "number"
          ? catalogueOptions.find((c) => c.id === String(o))
          : o && typeof o === "object"
            ? (() => {
                const complete = option(o as Brut);
                return complete.nom ? complete : catalogueOptions.find((c) => c.id === complete.id);
              })()
            : undefined,
      )
      .filter((o): o is OptionPublique => !!o && !!o.nom);

    const categorieId = lire(p, "categorie_id", "category_id");
    const categorie = texte(p, "categorie", "categorie_nom") || (categorieId ? categories.get(String(categorieId)) ?? "" : "");

    const acompte = texte(p, "acompte_type", "acompteType");
    return {
      id: texte(p, "id"),
      nom: texte(p, "nom", "name"),
      description: texte(p, "description"),
      dureeMinutes: nombre(p, "duree_minutes", "dureeMinutes", "duree") || 60,
      prixCentimes: centimes(p),
      pauseMinutes: nombre(p, "pause_minutes", "pauseMinutes"),
      categorie: categorie || null,
      options,
      acompteType: acompte === "fixe" || acompte === "pourcentage" ? acompte : "aucun",
      acompteValeur: nombre(p, "acompte_valeur", "acompteValeur"),
    };
  });

  const toutesExceptions = ((donnees.exceptions as Brut[] | undefined) ?? []).map(
    (e): ExceptionPlanning => ({
      id: texte(e, "id"),
      type: texte(e, "type") as ExceptionPlanning["type"],
      dateDebut: texte(e, "date_debut"),
      dateFin: texte(e, "date_fin"),
      heureDebut: hhmm(e.heure_debut),
      heureFin: hhmm(e.heure_fin),
      motif: "",
      collaborateurId: (lire(e, "collaborateur_id") as string | null | undefined) ?? null,
    }),
  );
  const exceptions = toutesExceptions.filter((e) => !e.collaborateurId);
  const exceptionsEquipe = toutesExceptions.filter((e) => !!e.collaborateurId);

  const equipe = Array.isArray(donnees.equipe)
    ? (donnees.equipe as Brut[]).map(
        (c): PersonneEquipe => ({
          id: texte(c, "id"),
          prenom: texte(c, "prenom"),
          couleur: texte(c, "couleur") || "#7A2E4D",
          titulaire: lire(c, "titulaire") === true,
          toutesPrestations: lire(c, "toutes_prestations") !== false,
          prestations: Array.isArray(c.prestations) ? (c.prestations as unknown[]).map(String) : [],
          semaine: c.horaires_semaine && typeof c.horaires_semaine === "object" ? semaineDepuisJson(c.horaires_semaine) : null,
        }),
      )
    : undefined;

  const urlPhoto = (chemin: string) => supabase.storage.from("portfolio").getPublicUrl(chemin).data.publicUrl;
  const realisations = ((donnees.realisations as Brut[] | undefined) ?? []).map(
    (r): RealisationPublique => ({
      id: texte(r, "id"),
      url: urlPhoto(texte(r, "chemin")),
      urlVignette: urlPhoto(texte(r, "chemin_vignette") || texte(r, "chemin")),
      largeur: (lire(r, "largeur") as number | undefined) ?? null,
      hauteur: (lire(r, "hauteur") as number | undefined) ?? null,
      couleur: texte(r, "couleur") || "#F2E6E0",
      legende: texte(r, "legende"),
      prestationId: (lire(r, "prestation_id") as string | undefined) ?? null,
      aLaUne: lire(r, "a_la_une") === true,
      creeLe: texte(r, "cree_le"),
    }),
  );

  const occupes = Array.isArray(donnees.occupes)
    ? (donnees.occupes as Brut[]).map((o) => {
        const collaborateurId = lire(o, "collaborateur_id") as string | null | undefined;
        return collaborateurId ? { debut: texte(o, "debut"), fin: texte(o, "fin"), collaborateurId } : { debut: texte(o, "debut"), fin: texte(o, "fin") };
      })
    : null;

  return {
    proId: texte(page, "pro_id"),
    slug: texte(page, "slug"),
    nomAtelier: texte(page, "nom_atelier"),
    description: texte(page, "description"),
    photoProfilUrl: (() => {
      const chemin = texte(page, "photo_profil_path", "photoProfilPath");
      const url = texte(page, "photo_profil_url", "photoProfilUrl");
      return url || (chemin ? supabase.storage.from("portfolio").getPublicUrl(chemin).data.publicUrl : "");
    })(),
    specialites: Array.isArray(page.specialites) ? (page.specialites as string[]) : [],
    telephone: (lire(page, "telephone") as string | undefined) ?? null,
    instagram: texte(page, "instagram"),
    typeLieu: (texte(page, "type_lieu") || "salon") as TypeLieu,
    ville: texte(page, "ville"),
    quartier: texte(page, "quartier"),
    adresse: (lire(page, "adresse") as string | undefined) ?? null,
    codePostal: (lire(page, "code_postal") as string | undefined) ?? null,
    rayonKm: (lire(page, "rayon_km") as number | undefined) ?? null,
    teinte: texte(page, "teinte") || "#7A2E4D",
    delaiMinHeures: nombre(page, "delai_min_heures"),
    horizonJours: nombre(page, "horizon_jours") || 60,
    pasCreneauxMinutes: nombre(page, "pas_creneaux_minutes") || 30,
    battementMinutes: nombre(page, "battement_minutes"),
    annulationDelaiHeures: nombre(page, "annulation_delai_heures"),
    annulationEnLigne: lire(page, "annulation_en_ligne") !== false,
    acompteAnnulation: (texte(page, "acompte_annulation") || "conserve") as AcompteAnnulation,
    politiqueTexte: texte(page, "politique_texte"),
    semaine,
    prestations,
    exceptions,
    ...(exceptionsEquipe.length > 0 ? { exceptionsEquipe } : {}),
    ...(equipe ? { equipe } : {}),
    realisations,
    occupes,
  };
}

/** Page publique d'une pro, ou null si l'adresse n'existe pas. */
export async function getPagePublique(slug: string): Promise<PagePublique | null> {
  const { data, error } = await supabase.rpc("page_publique", { p_slug: slug });
  if (error) throw new Error(error.message);
  if (!data) return null;
  const page = versPage(data as Brut);
  if (page.photoProfilUrl) return page;
  // page_publique ne renvoie pas toujours la photo d'accueil : fonction dédiée (supabase-migration-photo-profil.sql).
  // Une erreur ici (fonction absente de la base) ne doit pas bloquer la page : la photo à la une prend le relais.
  const { data: chemin, error: photoError } = await supabase.rpc("photo_profil_publique", { p_slug: slug });
  if (!photoError && typeof chemin === "string" && chemin) {
    page.photoProfilUrl = supabase.storage.from("portfolio").getPublicUrl(chemin).data.publicUrl;
  }
  return page;
}
