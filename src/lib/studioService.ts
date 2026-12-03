import { supabase } from "@/lib/supabase";
import { getPagePublique } from "@/lib/pagePubliqueService";
import { listRealisations } from "@/lib/portfolioService";
import { listPrestations } from "@/lib/prestationsService";
import { documentPourModele, lireDocument, nettoyerPseudo, pseudoValide, type DocumentVisuel, type PrestationCarte, type TypeVisuel } from "@/lib/studio";

/** Données du Studio : prestations, photos (avec la cliente), comptes Instagram, modèles enregistrés. */

export class ErreurStudio extends Error {}

export type PhotoStudio = { id: string; url: string; vignette: string; legende: string; clienteId: string | null; prestationId: string | null; creeLe: string };
export type ClienteStudio = { id: string; nom: string; instagram: string };

export type DonneesStudio = {
  nomAtelier: string;
  teinte: string;
  instagram: string;
  prestations: PrestationCarte[];
  photos: PhotoStudio[];
  clientes: ClienteStudio[];
};

export const cleStudio = (proId: string) => ["studio", proId] as const;

export async function donneesStudio(proId: string, slug: string | undefined): Promise<DonneesStudio> {
  const [page, prestations, realisations, clientes] = await Promise.all([
    slug ? getPagePublique(slug).catch(() => null) : Promise.resolve(null),
    listPrestations(proId),
    listRealisations(proId).catch(() => []),
    supabase.from("clientes").select("id, prenom, nom, instagram").eq("pro_id", proId),
  ]);
  if (clientes.error) throw new ErreurStudio("Vos données n'ont pas pu se charger. Réessayez dans un instant.");
  return {
    nomAtelier: page?.nomAtelier ?? "",
    teinte: page?.teinte ?? "#7A2E4D",
    instagram: nettoyerPseudo(page?.instagram ?? ""),
    prestations: prestations
      .filter((p) => p.visible)
      .map((p) => ({ id: p.id, nom: p.nom, categorie: p.categorie ?? "", prixCentimes: p.prixCentimes, dureeMinutes: p.dureeMinutes, description: p.description ?? "" })),
    photos: realisations.map((r) => ({ id: r.id, url: r.url, vignette: r.urlVignette || r.url, legende: r.legende, clienteId: r.clienteId, prestationId: r.prestationId, creeLe: r.creeLe })),
    clientes: ((clientes.data ?? []) as Array<{ id: string; prenom: string | null; nom: string | null; instagram: string | null }>).map((c) => ({
      id: c.id,
      nom: [c.prenom, c.nom].filter(Boolean).join(" ").trim() || "Cliente",
      instagram: c.instagram ?? "",
    })),
  };
}

/** Compte Instagram noté sur la fiche de la cliente (vide : retiré). */
export async function enregistrerInstagramCliente(clienteId: string, saisie: string): Promise<string> {
  const compte = nettoyerPseudo(saisie);
  if (compte && !pseudoValide(compte)) throw new ErreurStudio("Ce compte Instagram n'est pas valide.");
  const { error } = await supabase.from("clientes").update({ instagram: compte || null }).eq("id", clienteId);
  if (error) throw new ErreurStudio("Le compte n'a pas pu être enregistré sur sa fiche.");
  return compte;
}

/* ------------------------------------------------------------------ */
/* Modèles enregistrés                                                 */
/* ------------------------------------------------------------------ */

export type ModeleEnregistre = { id: string; nom: string; type: TypeVisuel; document: DocumentVisuel; majLe: string };

export const cleModeles = (proId: string) => ["studio-modeles", proId] as const;

export async function listModeles(proId: string): Promise<ModeleEnregistre[]> {
  const { data, error } = await supabase.from("studio_modeles").select("id, nom, type, document, maj_at").eq("pro_id", proId).order("maj_at", { ascending: false });
  if (error) {
    // Base sans la migration du Studio : pas de modèles, le reste fonctionne.
    if (/studio_modeles/.test(error.message)) return [];
    throw new ErreurStudio("Vos modèles n'ont pas pu se charger.");
  }
  return ((data ?? []) as Array<{ id: string; nom: string; type: TypeVisuel; document: unknown; maj_at: string }>)
    .map((m) => ({ id: m.id, nom: m.nom, type: m.type, majLe: m.maj_at, document: lireDocument(m.document) }))
    .filter((m): m is ModeleEnregistre => m.document !== null);
}

export async function enregistrerModele(proId: string, nom: string, doc: DocumentVisuel): Promise<ModeleEnregistre> {
  const propre = nom.trim().slice(0, 60);
  if (!propre) throw new ErreurStudio("Donnez un nom à votre modèle.");
  const document = documentPourModele(doc);
  const { data, error } = await supabase
    .from("studio_modeles")
    .insert({ pro_id: proId, nom: propre, type: doc.type, document })
    .select("id, maj_at")
    .single();
  if (error) {
    if (/trop_de_modeles/.test(error.message)) throw new ErreurStudio("Vous avez déjà 40 modèles : supprimez-en un pour en enregistrer un autre.");
    throw new ErreurStudio("Le modèle n'a pas pu être enregistré.");
  }
  const v = data as { id: string; maj_at: string };
  return { id: v.id, nom: propre, type: doc.type, document, majLe: v.maj_at };
}

export async function supprimerModele(id: string) {
  const { error } = await supabase.from("studio_modeles").delete().eq("id", id);
  if (error) throw new ErreurStudio("Le modèle n'a pas pu être supprimé.");
}
