import { supabase } from "@/lib/supabase";
import { preparerImage } from "@/lib/images";

export const BUCKET_PORTFOLIO = "portfolio";
/** Doit rester aligné sur le déclencheur realisations_limite_une. */
export const MAX_A_LA_UNE = 6;

export type Realisation = {
  id: string;
  chemin: string;
  cheminVignette: string;
  url: string;
  urlVignette: string;
  largeur: number | null;
  hauteur: number | null;
  couleur: string;
  legende: string;
  prestationId: string | null;
  /** Privé : rattache la photo à la fiche client. */
  clienteId: string | null;
  visible: boolean;
  aLaUne: boolean;
  ordreUne: number;
  creeLe: string;
};

export type RealisationModification = Partial<
  Pick<Realisation, "legende" | "prestationId" | "clienteId" | "visible" | "aLaUne" | "ordreUne">
>;

type Ligne = {
  id: string;
  chemin: string;
  chemin_vignette: string;
  largeur: number | null;
  hauteur: number | null;
  couleur: string | null;
  legende: string | null;
  prestation_id: string | null;
  cliente_id: string | null;
  visible: boolean;
  a_la_une: boolean;
  ordre_une: number;
  created_at: string;
};

const COLONNES =
  "id, chemin, chemin_vignette, largeur, hauteur, couleur, legende, prestation_id, cliente_id, visible, a_la_une, ordre_une, created_at";

export const urlPublique = (chemin: string) => supabase.storage.from(BUCKET_PORTFOLIO).getPublicUrl(chemin).data.publicUrl;

function depuisLigne(ligne: Ligne): Realisation {
  return {
    id: ligne.id,
    chemin: ligne.chemin,
    cheminVignette: ligne.chemin_vignette,
    url: urlPublique(ligne.chemin),
    urlVignette: urlPublique(ligne.chemin_vignette),
    largeur: ligne.largeur,
    hauteur: ligne.hauteur,
    couleur: ligne.couleur ?? "#F2E6E0",
    legende: ligne.legende ?? "",
    prestationId: ligne.prestation_id,
    clienteId: ligne.cliente_id,
    visible: ligne.visible,
    aLaUne: ligne.a_la_une,
    ordreUne: ligne.ordre_une,
    creeLe: ligne.created_at,
  };
}

function verifier(error: { message: string } | null) {
  if (!error) return;
  if (error.message.includes("Six réalisations")) throw new Error(`${MAX_A_LA_UNE} réalisations à la une au maximum.`);
  throw new Error(error.message);
}

/** À la une d'abord (dans l'ordre choisi), puis les plus récentes. */
export async function listRealisations(proId: string): Promise<Realisation[]> {
  const { data, error } = await supabase
    .from("realisations")
    .select(COLONNES)
    .eq("pro_id", proId)
    .neq("chemin", "") // lignes antérieures sans fichier dans le stockage
    .order("a_la_une", { ascending: false })
    .order("ordre_une")
    .order("created_at", { ascending: false });
  verifier(error);
  return ((data ?? []) as Ligne[]).map(depuisLigne);
}

export async function listRealisationsCliente(clienteId: string): Promise<Realisation[]> {
  const { data, error } = await supabase
    .from("realisations")
    .select(COLONNES)
    .eq("cliente_id", clienteId)
    .neq("chemin", "")
    .order("created_at", { ascending: false });
  verifier(error);
  return ((data ?? []) as Ligne[]).map(depuisLigne);
}

export type EtapeEnvoi = "preparation" | "envoi" | "enregistrement";

/**
 * Prépare la photo (redimensionnée, sans métadonnées), envoie la photo et sa vignette,
 * puis crée la réalisation. En cas d'échec, les fichiers déjà envoyés sont supprimés.
 */
export async function ajouterRealisation(
  proId: string,
  fichier: File,
  options: { clienteId?: string | null; visible?: boolean; onEtape?: (etape: EtapeEnvoi) => void } = {},
): Promise<Realisation> {
  options.onEtape?.("preparation");
  const image = await preparerImage(fichier);

  const nom = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const chemin = `${proId}/${nom}.${image.extension}`;
  const cheminVignette = `${proId}/${nom}-vignette.${image.extension}`;
  const contentType = image.extension === "webp" ? "image/webp" : "image/jpeg";
  const stockage = supabase.storage.from(BUCKET_PORTFOLIO);

  options.onEtape?.("envoi");
  const envois = await Promise.all([
    stockage.upload(chemin, image.grande, { contentType, cacheControl: "31536000", upsert: false }),
    stockage.upload(cheminVignette, image.vignette, { contentType, cacheControl: "31536000", upsert: false }),
  ]);
  const erreurEnvoi = envois.find((e) => e.error)?.error;
  if (erreurEnvoi) {
    await stockage.remove([chemin, cheminVignette]);
    throw new Error("L'envoi de la photo n'a pas abouti. Vérifiez votre connexion.");
  }

  options.onEtape?.("enregistrement");
  const { data, error } = await supabase
    .from("realisations")
    .insert({
      pro_id: proId,
      chemin,
      chemin_vignette: cheminVignette,
      largeur: image.largeur,
      hauteur: image.hauteur,
      couleur: image.couleur,
      legende: "",
      cliente_id: options.clienteId ?? null,
      visible: options.visible ?? true,
    })
    .select(COLONNES)
    .single();
  if (error) {
    await stockage.remove([chemin, cheminVignette]);
    verifier(error);
  }
  return depuisLigne(data as Ligne);
}

export async function modifierRealisation(id: string, modification: RealisationModification) {
  const ligne: Record<string, unknown> = {};
  if (modification.legende !== undefined) ligne.legende = modification.legende.trim();
  if (modification.prestationId !== undefined) ligne.prestation_id = modification.prestationId;
  if (modification.clienteId !== undefined) ligne.cliente_id = modification.clienteId;
  if (modification.visible !== undefined) ligne.visible = modification.visible;
  if (modification.aLaUne !== undefined) ligne.a_la_une = modification.aLaUne;
  if (modification.ordreUne !== undefined) ligne.ordre_une = modification.ordreUne;
  const { error } = await supabase.from("realisations").update(ligne).eq("id", id);
  verifier(error);
}

/** Ordre des réalisations à la une (index dans le tableau). */
export async function reordonnerUne(ids: string[]) {
  const resultats = await Promise.all(ids.map((id, ordre) => supabase.from("realisations").update({ ordre_une: ordre }).eq("id", id)));
  resultats.forEach(({ error }) => verifier(error));
}

/** Supprime la réalisation puis ses fichiers. */
export async function supprimerRealisation(realisation: Pick<Realisation, "id" | "chemin" | "cheminVignette">) {
  const { error } = await supabase.from("realisations").delete().eq("id", realisation.id);
  verifier(error);
  await supabase.storage.from(BUCKET_PORTFOLIO).remove([realisation.chemin, realisation.cheminVignette]);
}
