import { supabase } from "@/lib/supabase";

export type UniteOption = "forfait" | "ongle";

/** Option ajoutable à une prestation (ex. nail art + 5 € / ongle). Stockée en JSON dans la prestation. */
export type OptionPrestation = {
  id: string;
  nom: string;
  description: string;
  prixCentimes: number;
  dureeMinutes: number;
  unite: UniteOption;
};

export type TypeAcompte = "aucun" | "fixe" | "pourcentage";

export type Prestation = {
  id: string;
  categorie: string;
  nom: string;
  description: string;
  dureeMinutes: number;
  prixCentimes: number;
  /** Temps de battement après le rendez-vous, non affiché à le client. */
  pauseMinutes: number;
  /** Proposée à la réservation sur la page publique. */
  visible: boolean;
  ordre: number;
  options: OptionPrestation[];
  /** P1 — acompte : montant fixe en centimes, ou pourcentage entier. */
  acompteType: TypeAcompte;
  acompteValeur: number;
  /** P1 — relance « reprendre rendez-vous » après N semaines (null = pas de relance). */
  relanceSemaines: number | null;
};

export type PrestationSaisie = Omit<Prestation, "id" | "ordre">;

export type CategoriePrestation = {
  id: string;
  nom: string;
};

export type OptionCatalogue = {
  id: string;
  nom: string;
  description: string;
  prixCentimes: number;
  dureeMinutes: number;
  unite: UniteOption;
};

type PrestationLigne = {
  id: string;
  categorie: string | null;
  nom: string;
  description: string;
  duree_minutes: number;
  prix_centimes: number;
  pause_minutes: number;
  visible: boolean;
  ordre: number;
  options: OptionPrestation[] | null;
  acompte_type: TypeAcompte;
  acompte_valeur: number;
  relance_semaines: number | null;
};

const COLONNES =
  "id, categorie, nom, description, duree_minutes, prix_centimes, pause_minutes, visible, ordre, options, acompte_type, acompte_valeur, relance_semaines";

function depuisLigne(ligne: PrestationLigne): Prestation {
  return {
    id: ligne.id,
    categorie: ligne.categorie ?? "Sans catégorie",
    nom: ligne.nom,
    description: ligne.description ?? "",
    dureeMinutes: ligne.duree_minutes,
    prixCentimes: ligne.prix_centimes,
    pauseMinutes: ligne.pause_minutes,
    visible: ligne.visible,
    ordre: ligne.ordre,
    options: ligne.options ?? [],
    acompteType: ligne.acompte_type,
    acompteValeur: ligne.acompte_valeur,
    relanceSemaines: ligne.relance_semaines,
  };
}

function versLigne(saisie: PrestationSaisie) {
  return {
    categorie: saisie.categorie.trim() || "Sans catégorie",
    nom: saisie.nom.trim(),
    description: saisie.description.trim(),
    duree_minutes: saisie.dureeMinutes,
    prix_centimes: saisie.prixCentimes,
    pause_minutes: saisie.pauseMinutes,
    visible: saisie.visible,
    options: saisie.options.map((option) => ({ ...option, nom: option.nom.trim() })),
    acompte_type: saisie.acompteType,
    acompte_valeur: saisie.acompteType === "aucun" ? 0 : saisie.acompteValeur,
    relance_semaines: saisie.relanceSemaines,
  };
}

function verifier(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** Prestations actives (non archivées), dans l'ordre choisi par la pro. */
export async function listPrestations(proId: string): Promise<Prestation[]> {
  const { data, error } = await supabase
    .from("prestations")
    .select(COLONNES)
    .eq("pro_id", proId)
    .eq("archivee", false)
    .order("ordre")
    .order("created_at");
  verifier(error);
  return ((data ?? []) as PrestationLigne[]).map(depuisLigne);
}

/** Crée (sans id) ou met à jour une prestation. */
export async function enregistrerPrestation(
  proId: string,
  saisie: PrestationSaisie,
  id?: string,
  ordre = 0,
): Promise<Prestation> {
  const requete = id
    ? supabase.from("prestations").update(versLigne(saisie)).eq("id", id)
    : supabase.from("prestations").insert({ ...versLigne(saisie), pro_id: proId, ordre });
  const { data, error } = await requete.select(COLONNES).single();
  verifier(error);
  return depuisLigne(data as PrestationLigne);
}

/**
 * Archive plutôt que supprimer : les rendez-vous passés gardent le nom et le tarif de la prestation.
 */
export async function archiverPrestation(id: string) {
  const { error } = await supabase.from("prestations").update({ archivee: true, visible: false }).eq("id", id);
  verifier(error);
}

export async function changerVisibilitePrestation(id: string, visible: boolean) {
  const { error } = await supabase.from("prestations").update({ visible }).eq("id", id);
  verifier(error);
}

/** Enregistre l'ordre d'affichage (index dans le tableau). */
export async function reordonnerPrestations(ids: string[]) {
  const resultats = await Promise.all(
    ids.map((id, ordre) => supabase.from("prestations").update({ ordre }).eq("id", id)),
  );
  resultats.forEach(({ error }) => verifier(error));
}

export async function listCategories(proId: string): Promise<CategoriePrestation[]> {
  const { data, error } = await supabase
    .from("categories_prestations")
    .select("id, nom")
    .eq("pro_id", proId)
    .order("nom");
  verifier(error);
  return (data ?? []) as CategoriePrestation[];
}

export async function creerCategorie(proId: string, nom: string): Promise<CategoriePrestation> {
  const propre = nom.trim();
  if (!propre) throw new Error("Indiquez un nom de catégorie.");

  const { data, error } = await supabase
    .from("categories_prestations")
    .insert({ pro_id: proId, nom: propre })
    .select("id, nom")
    .single();
  verifier(error);
  return data as CategoriePrestation;
}

export async function modifierCategorie(id: string, nom: string): Promise<CategoriePrestation> {
  const propre = nom.trim();
  if (!propre) throw new Error("Indiquez un nom de catégorie.");
  const { data, error } = await supabase
    .from("categories_prestations")
    .update({ nom: propre })
    .eq("id", id)
    .select("id, nom")
    .single();
  verifier(error);
  return data as CategoriePrestation;
}

export async function supprimerCategorie(id: string) {
  const { error } = await supabase.from("categories_prestations").delete().eq("id", id);
  verifier(error);
}

export async function listOptions(proId: string): Promise<OptionCatalogue[]> {
  const { data, error } = await supabase
    .from("options_prestations")
    .select("id, nom, description, prix_centimes, duree_minutes, unite")
    .eq("pro_id", proId)
    .order("nom");
  verifier(error);
  return (data ?? []).map((option) => ({
    id: option.id,
    nom: option.nom,
    description: option.description ?? "",
    prixCentimes: option.prix_centimes,
    dureeMinutes: option.duree_minutes,
    unite: option.unite,
  }));
}

export async function creerOption(
  proId: string,
  option: Omit<OptionCatalogue, "id">,
): Promise<OptionCatalogue> {
  if (!option.nom.trim()) throw new Error("Indiquez un nom d'option.");
  if (option.prixCentimes < 0) throw new Error("Le prix de l'option est invalide.");

  const { data, error } = await supabase
    .from("options_prestations")
    .insert({
      pro_id: proId,
      nom: option.nom.trim(),
      description: option.description.trim(),
      prix_centimes: option.prixCentimes,
      duree_minutes: option.dureeMinutes,
      unite: option.unite,
    })
    .select("id, nom, description, prix_centimes, duree_minutes, unite")
    .single();
  verifier(error);
  if (!data) throw new Error("Impossible de créer l'option.");
  return {
    id: data.id,
    nom: data.nom,
    description: data.description ?? "",
    prixCentimes: data.prix_centimes,
    dureeMinutes: data.duree_minutes,
    unite: data.unite,
  };
}

export async function modifierOption(id: string, option: Omit<OptionCatalogue, "id">): Promise<OptionCatalogue> {
  if (!option.nom.trim()) throw new Error("Indiquez un nom d'option.");
  if (option.prixCentimes < 0 || option.dureeMinutes < 0) throw new Error("Les valeurs de l'option sont invalides.");
  const { data, error } = await supabase
    .from("options_prestations")
    .update({
      nom: option.nom.trim(),
      description: option.description.trim(),
      prix_centimes: option.prixCentimes,
      duree_minutes: option.dureeMinutes,
      unite: option.unite,
    })
    .eq("id", id)
    .select("id, nom, description, prix_centimes, duree_minutes, unite")
    .single();
  verifier(error);
  if (!data) throw new Error("Impossible de modifier l'option.");
  return {
    id: data.id,
    nom: data.nom,
    description: data.description ?? "",
    prixCentimes: data.prix_centimes,
    dureeMinutes: data.duree_minutes,
    unite: data.unite,
  };
}

export async function supprimerOption(id: string) {
  const { error } = await supabase.from("options_prestations").delete().eq("id", id);
  verifier(error);
}
