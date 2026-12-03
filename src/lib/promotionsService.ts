import { supabase } from "@/lib/supabase";
import type { PromoPrestation, Promotion, PromotionSaisie, TypeRemise } from "@/lib/promotions";

type PromotionLigne = {
  id: string;
  motif: string;
  type: TypeRemise;
  valeur: number;
  toutes_prestations: boolean;
  prestations: string[] | null;
  debut: string;
  fin: string | null;
  arretee_at: string | null;
  created_at: string;
};

const COLONNES = "id, motif, type, valeur, toutes_prestations, prestations, debut, fin, arretee_at, created_at";

const depuisLigne = (l: PromotionLigne): Promotion => ({
  id: l.id,
  motif: l.motif,
  type: l.type,
  valeur: l.valeur,
  toutesPrestations: l.toutes_prestations,
  prestations: l.prestations ?? [],
  debut: l.debut,
  fin: l.fin,
  arreteeLe: l.arretee_at,
  creeeLe: l.created_at,
});

const versLigne = (s: PromotionSaisie) => ({
  motif: s.motif,
  type: s.type,
  valeur: s.valeur,
  toutes_prestations: s.toutesPrestations,
  prestations: s.prestations,
  debut: s.debut,
  fin: s.fin,
});

/** Message lisible pour les refus de la base. */
function erreur(e: { message: string; code?: string }) {
  if (e.code === "42P01" || /relation .*promotions.* does not exist/i.test(e.message)) {
    return new Error("Les promotions ne sont pas encore installées : appliquez la migration des promotions.");
  }
  if (e.code === "23514") return new Error("Cette promotion n'est pas valide : vérifiez la remise et les dates.");
  return new Error(e.message);
}

export async function listPromotions(proId: string): Promise<Promotion[]> {
  const { data, error } = await supabase.from("promotions").select(COLONNES).eq("pro_id", proId).order("debut", { ascending: false });
  if (error) throw erreur(error);
  return ((data ?? []) as PromotionLigne[]).map(depuisLigne);
}

/** Crée (sans id) ou modifie une promotion. */
export async function enregistrerPromotion(proId: string, saisie: PromotionSaisie, id?: string): Promise<Promotion> {
  const requete = id
    ? supabase.from("promotions").update(versLigne(saisie)).eq("id", id)
    : supabase.from("promotions").insert({ ...versLigne(saisie), pro_id: proId });
  const { data, error } = await requete.select(COLONNES).single();
  if (error) throw erreur(error);
  return depuisLigne(data as PromotionLigne);
}

/** Arrêt manuel, immédiat. */
export async function arreterPromotion(id: string) {
  const { error } = await supabase.from("promotions").update({ arretee_at: new Date().toISOString() }).eq("id", id);
  if (error) throw erreur(error);
}

/** Les rendez-vous déjà pris gardent leur prix et leur motif. */
export async function supprimerPromotion(id: string) {
  const { error } = await supabase.from("promotions").delete().eq("id", id);
  if (error) throw erreur(error);
}

/** Prix réduits en cours, par prestation, pour un ou plusieurs professionnels. */
export async function promotionsPubliques(proIds: string[]): Promise<Map<string, PromoPrestation>> {
  const resultat = new Map<string, PromoPrestation>();
  if (proIds.length === 0) return resultat;
  const { data, error } = await supabase.rpc("promotions_publiques", { p_pro_ids: proIds });
  // Migration pas encore appliquée, réseau… : la page s'affiche au prix habituel plutôt que pas du tout.
  if (error) return resultat;
  for (const l of (data ?? []) as Array<Record<string, unknown>>) {
    if (typeof l.prestation_id !== "string") continue;
    resultat.set(l.prestation_id, {
      prixInitialCentimes: Number(l.prix_initial),
      prixCentimes: Number(l.prix),
      motif: String(l.motif ?? ""),
      type: l.type === "montant" ? "montant" : "pourcentage",
      valeur: Number(l.valeur),
      fin: typeof l.fin === "string" ? l.fin : null,
    });
  }
  return resultat;
}
