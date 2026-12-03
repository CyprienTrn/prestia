import { supabase } from "@/lib/supabase";
import { preparerImage } from "@/lib/images";

export type TypeLieu = "salon" | "domicile" | "deplacement";
/** Sort de l'acompte en cas d'annulation hors délai. */
export type AcompteAnnulation = "conserve" | "rembourse" | "report";

export type Reglages = {
  /* Profil */
  nomAtelier: string;
  photoProfilPath: string;
  description: string;
  specialites: string[];
  telephonePublic: string;
  afficherTelephone: boolean;
  instagram: string;
  /* Lieu */
  typeLieu: TypeLieu;
  ville: string;
  quartier: string;
  codePostal: string;
  /** Privée : envoyée dans l'e-mail de confirmation. */
  adresse: string;
  afficherAdresse: boolean;
  rayonKm: number;
  /* Page publique */
  slug: string;
  visibleAnnuaire: boolean;
  teinte: string;
  /* Réservation */
  delaiMinHeures: number;
  horizonJours: number;
  pasCreneauxMinutes: number;
  battementMinutes: number;
  /* Annulation */
  annulationDelaiHeures: number;
  annulationEnLigne: boolean;
  acompteAnnulation: AcompteAnnulation;
  politiqueTexte: string;
  /* E-mails et relances */
  rappelHeures: number | null;
  secondRappelHeures: number | null;
  messageEmails: string;
  relancesActives: boolean;
  relanceDefautSemaines: number;
};

export const REGLAGES_DEFAUT: Reglages = {
  nomAtelier: "",
  photoProfilPath: "",
  description: "",
  specialites: [],
  telephonePublic: "",
  afficherTelephone: false,
  instagram: "",
  typeLieu: "salon",
  ville: "",
  quartier: "",
  codePostal: "",
  adresse: "",
  afficherAdresse: false,
  rayonKm: 10,
  slug: "",
  visibleAnnuaire: true,
  teinte: "#7A2E4D",
  delaiMinHeures: 2,
  horizonJours: 60,
  pasCreneauxMinutes: 30,
  battementMinutes: 0,
  annulationDelaiHeures: 24,
  annulationEnLigne: true,
  acompteAnnulation: "conserve",
  politiqueTexte: "",
  rappelHeures: 24,
  secondRappelHeures: null,
  messageEmails: "",
  relancesActives: true,
  relanceDefautSemaines: 4,
};

/** Correspondance champ → colonne. */
const COLONNES = {
  nomAtelier: "nom_atelier",
  photoProfilPath: "photo_profil_path",
  description: "description",
  specialites: "specialites",
  telephonePublic: "telephone_public",
  afficherTelephone: "afficher_telephone",
  instagram: "instagram",
  typeLieu: "type_lieu",
  ville: "ville",
  quartier: "quartier",
  codePostal: "code_postal",
  adresse: "adresse",
  afficherAdresse: "afficher_adresse",
  rayonKm: "rayon_km",
  slug: "slug",
  visibleAnnuaire: "visible_annuaire",
  teinte: "teinte",
  delaiMinHeures: "delai_min_heures",
  horizonJours: "horizon_jours",
  pasCreneauxMinutes: "pas_creneaux_minutes",
  battementMinutes: "battement_minutes",
  annulationDelaiHeures: "annulation_delai_heures",
  annulationEnLigne: "annulation_en_ligne",
  acompteAnnulation: "acompte_annulation",
  politiqueTexte: "politique_texte",
  rappelHeures: "rappel_heures",
  secondRappelHeures: "second_rappel_heures",
  messageEmails: "message_emails",
  relancesActives: "relances_actives",
  relanceDefautSemaines: "relance_defaut_semaines",
} as const satisfies Record<keyof Reglages, string>;

const NULLABLES = new Set<keyof Reglages>(["rappelHeures", "secondRappelHeures"]);

function depuisLigne(ligne: Record<string, unknown>): Reglages {
  const reglages: Record<string, unknown> = { ...REGLAGES_DEFAUT };
  for (const [champ, colonne] of Object.entries(COLONNES)) {
    const valeur = ligne[colonne];
    if (valeur !== null && valeur !== undefined) reglages[champ] = valeur;
    else if (NULLABLES.has(champ as keyof Reglages) && colonne in ligne) reglages[champ] = null;
  }
  return reglages as Reglages;
}

function versLigne(reglages: Reglages) {
  const ligne: Record<string, unknown> = {};
  for (const [champ, colonne] of Object.entries(COLONNES)) {
    let valeur = reglages[champ as keyof Reglages];
    if (typeof valeur === "string") valeur = valeur.trim();
    ligne[colonne] = valeur;
  }
  ligne.slug = reglages.slug.trim() || null;
  ligne.instagram = reglages.instagram.trim().replace(/^@/, "");
  // Une adresse de domicile n'est jamais affichée.
  if (reglages.typeLieu !== "salon") ligne.afficher_adresse = false;
  return ligne;
}

/** Réglages de la pro, ou valeurs par défaut si la ligne n'existe pas encore. */
export async function getReglages(proId: string): Promise<Reglages> {
  const { data, error } = await supabase.from("reglages_pro").select("*").eq("pro_id", proId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? depuisLigne(data as Record<string, unknown>) : { ...REGLAGES_DEFAUT };
}

export async function enregistrerReglages(proId: string, reglages: Reglages): Promise<Reglages> {
  const { data, error } = await supabase
    .from("reglages_pro")
    .upsert({ pro_id: proId, ...versLigne(reglages) }, { onConflict: "pro_id" })
    .select("*")
    .single();
  if (error?.code === "23505") throw new Error("Cette adresse de page est déjà prise. Choisissez-en une autre.");
  if (error) throw new Error(error.message);
  return depuisLigne(data as Record<string, unknown>);
}

export async function televerserPhotoProfil(proId: string, fichier: File, ancienChemin?: string): Promise<string> {
  const image = await preparerImage(fichier);
  const extension = image.extension;
  const chemin = `profils/${proId}/${crypto.randomUUID()}.${extension}`;
  const { error: envoiErreur } = await supabase.storage
    .from("portfolio")
    .upload(chemin, image.grande, { upsert: false, contentType: image.grande.type });
  if (envoiErreur) throw new Error(envoiErreur.message);
  if (ancienChemin) await supabase.storage.from("portfolio").remove([ancienChemin]);
  return chemin;
}

/** Retire la photo publique professionnel et son fichier Storage. */
export async function supprimerPhotoProfil(proId: string, ancienChemin: string): Promise<void> {
  const { error } = await supabase
    .from("reglages_pro")
    .update({ photo_profil_path: "" })
    .eq("pro_id", proId);
  if (error) throw new Error(error.message);
  if (ancienChemin) {
    const { error: suppression } = await supabase.storage.from("portfolio").remove([ancienChemin]);
    if (suppression) throw new Error(suppression.message);
  }
}

export function urlPhotoProfil(chemin: string) {
  return chemin ? supabase.storage.from("portfolio").getPublicUrl(chemin).data.publicUrl : "";
}

/** Vérifie qu'aucune autre pro n'utilise déjà cette adresse de page (via la vue publique). */
export async function slugDisponible(slug: string, proId: string): Promise<boolean> {
  const { data, error } = await supabase.from("pages_publiques").select("pro_id").ilike("slug", slug).limit(1);
  if (error) return true; // la contrainte d'unicité tranchera à l'enregistrement
  return (data ?? []).every((ligne) => (ligne as { pro_id: string }).pro_id === proId);
}

/** « Atelier Léa » → « atelier-lea ». */
export function versSlug(texte: string) {
  return texte
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

/**
 * Export de toutes les données de la pro (cahier : export des données).
 * Chaque table est lue séparément : une table absente n'empêche pas l'export du reste.
 */
export async function exporterDonnees(proId: string) {
  const tables = ["reglages_pro", "prestations", "clientes", "rendez_vous", "exceptions_planning"];
  const contenu: Record<string, unknown> = { application: "Prestia", exporte_le: new Date().toISOString() };
  const ignorees: string[] = [];
  for (const table of tables) {
    const { data, error } = await supabase.from(table).select("*").eq("pro_id", proId);
    if (error) ignorees.push(table);
    else contenu[table] = data;
  }
  const blob = new Blob([JSON.stringify(contenu, null, 2)], { type: "application/json" });
  return { blob, ignorees };
}
