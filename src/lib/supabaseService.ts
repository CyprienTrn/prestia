import { supabase } from "./supabase";
import { promotionsPubliques } from "./promotionsService";
import type { PromoPrestation } from "./promotions";
import type { Pro, Prestation, Realisation, RendezVous, Indisponibilite } from "./types";

/* ------------------------------------------------------------------ */
/*  Types internes Supabase (noms de colonnes en snake_case)           */
/* ------------------------------------------------------------------ */

type DbPro = {
  id: string;
  slug: string;
  nom: string;
  metier: string;
  zone: string;
  ville: string;
  lieu: "salon" | "domicile";
  specialites: string[];
  bio: string;
  horaires_label: string;
  politique_annulation: string;
  jours_ouverts: number[];
  heure_ouverture: number;
  heure_fermeture: number;
  teinte: string;
  user_id: string | null;
  created_at: string;
};

type DbPrestation = {
  id: string;
  pro_id: string;
  nom: string;
  description: string | null;
  duree_min: number | null;
  duree_minutes?: number | null;
  prix: number | null;
  prix_centimes?: number | null;
  created_at: string;
};

type DbRealisation = {
  id: string;
  pro_id: string;
  legende: string;
  teinte: string | null;
  couleur?: string | null;
  nouveau: boolean;
  a_la_une?: boolean;
  visible?: boolean;
  storage_path?: string | null;
  chemin?: string | null;
  created_at: string;
};

type DbRendezVous = {
  id: string;
  pro_id: string;
  cliente_nom: string;
  cliente_email: string;
  cliente_telephone: string | null;
  prestation_id: string | null;
  prestation_nom: string;
  debut: string;
  fin: string;
  en_ligne: boolean;
  note: string | null;
  created_at: string;
};

type DbIndisponibilite = {
  id: string;
  pro_id: string;
  motif: string;
  debut: string;
  fin: string;
  created_at: string;
};

/* ------------------------------------------------------------------ */
/*  Mappers DB → Front                                                 */
/* ------------------------------------------------------------------ */

function mapPro(db: DbPro, prestations: Prestation[], realisations: Realisation[]): Pro {
  return {
    id: db.id,
    slug: db.slug,
    nom: db.nom,
    initiale: db.nom.charAt(0).toUpperCase(),
    metier: db.metier,
    zone: db.zone,
    ville: db.ville,
    lieu: db.lieu,
    specialites: db.specialites,
    bio: db.bio,
    horairesLabel: db.horaires_label,
    politiqueAnnulation: db.politique_annulation,
    joursOuverts: db.jours_ouverts,
    heureOuverture: db.heure_ouverture,
    heureFermeture: db.heure_fermeture,
    prochainCreneauLabel: "",
    teinte: db.teinte,
    prestations,
    options: [],
    realisations,
  };
}

function mapPrestation(db: DbPrestation): Prestation {
  // Les colonnes récentes (page Prestations) font foi ; les anciennes ne servent qu'en secours.
  const dureeMin = db.duree_minutes ?? db.duree_min ?? 60;
  const prix = db.prix_centimes != null ? db.prix_centimes : Math.round((db.prix ?? 0) * 100);
  return {
    id: db.id,
    nom: db.nom,
    description: db.description ?? undefined,
    dureeMin: dureeMin,
    prix,
  };
}

function mapRealisation(db: DbRealisation): Realisation {
  const chemin = db.chemin ?? db.storage_path;
  const imageUrl = chemin
    ? supabase.storage.from("portfolio").getPublicUrl(chemin).data.publicUrl
    : undefined;
  return {
    id: db.id,
    legende: db.legende,
    teinte: db.teinte ?? db.couleur ?? "#7a2e4d",
    nouveau: db.nouveau,
    imageUrl,
    aLaUne: db.a_la_une === true,
  };
}

function mapRendezVous(db: DbRendezVous, indexJour: number): RendezVous {
  return {
    id: db.id,
    jour: indexJour,
    debut: db.debut.slice(11, 16),
    fin: db.fin.slice(11, 16),
    cliente: db.cliente_nom,
    prestation: db.prestation_nom,
    enLigne: db.en_ligne,
    telephone: db.cliente_telephone ?? undefined,
    note: db.note ?? undefined,
  };
}

function mapIndisponibilite(db: DbIndisponibilite, indexJour: number): Indisponibilite {
  return {
    id: db.id,
    jour: indexJour,
    debut: db.debut.slice(11, 16),
    fin: db.fin.slice(11, 16),
    motif: db.motif,
  };
}

/** Prix réduits des promotions en cours (calculés par la base, comme à la réservation). */
function appliquerPromos(prestations: Prestation[], promos: Map<string, PromoPrestation>): Prestation[] {
  if (promos.size === 0) return prestations;
  return prestations.map((p) => {
    const promo = promos.get(p.id);
    return promo ? { ...p, prix: promo.prixCentimes, promo } : p;
  });
}

/* ------------------------------------------------------------------ */
/*  API Supabase                                                       */
/* ------------------------------------------------------------------ */

/**
 * Récupère tous les professionnels avec leurs prestations et réalisations.
 */
export async function getPros(): Promise<Pro[]> {
  const { data: pros, error } = await supabase
    .from("pros")
    .select("*")
    .order("nom");

  if (error || !pros) throw error ?? new Error("Impossible de charger les professionnels");

  // Un seul appel pour les promotions de tous les professionnels affichés.
  const promos = await promotionsPubliques(pros.map((p) => p.id));
  const prosWithData: Pro[] = [];
  for (const pro of pros) {
    const [prestationsData, realisationsData] = await Promise.all([
      supabase.from("prestations").select("*").eq("pro_id", pro.id),
      supabase.from("realisations").select("*").eq("pro_id", pro.id),
    ]);

    const prestations = appliquerPromos((prestationsData.data ?? []).map(mapPrestation), promos);
    const realisations = (realisationsData.data ?? []).map(mapRealisation);
    prosWithData.push(mapPro(pro, prestations, realisations));
  }
  return prosWithData;
}

/**
 * Récupère un professionnel par son slug, avec prestations et réalisations.
 */
export async function getPro(slug: string): Promise<Pro | null> {
  const { data: pro, error } = await supabase
    .from("pros")
    .select("*")
    .eq("slug", slug)
    .single();

  if (error || !pro) return null;

  const [prestationsData, realisationsData, promos] = await Promise.all([
    supabase.from("prestations").select("*").eq("pro_id", pro.id),
    supabase.from("realisations").select("*").eq("pro_id", pro.id),
    promotionsPubliques([pro.id]),
  ]);

  const prestations = appliquerPromos((prestationsData.data ?? []).map(mapPrestation), promos);
  const realisations = (realisationsData.data ?? []).map(mapRealisation);
  return mapPro(pro, prestations, realisations);
}

/**
 * Récupère le professionnel lié à l'utilisateur authentifié.
 */
export async function getMyPro(): Promise<Pro | null> {
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) return null;

  const { data: pro, error } = await supabase
    .from("pros")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) throw error;
  if (!pro) return null;

  const [prestationsData, realisationsData] = await Promise.all([
    supabase.from("prestations").select("*").eq("pro_id", pro.id),
    supabase.from("realisations").select("*").eq("pro_id", pro.id),
  ]);

  if (prestationsData.error) throw prestationsData.error;
  if (realisationsData.error) throw realisationsData.error;

  return mapPro(
    pro,
    (prestationsData.data ?? []).map(mapPrestation),
    (realisationsData.data ?? []).map(mapRealisation),
  );
}

/**
 * Crée le profil professionnel minimal d'un compte pro s'il n'en possède pas.
 */
export async function getOrCreateMyPro(): Promise<Pro | null> {
  const existing = await getMyPro();
  if (existing) return existing;

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) return null;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  const metadataRole = user.user_metadata?.role;
  if (profile?.role !== "pro" && metadataRole !== "pro") return null;

  const fullName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim() : "";
  const nom = fullName || user.email?.split("@")[0] || "Ma professionnel";
  const slug = `pro-${user.id.slice(0, 8)}`;
  const { data, error } = await supabase
    .from("pros")
    .insert({
      user_id: user.id,
      slug,
      nom,
      metier: "Prothésiste ongulaire",
      zone: "À configurer",
      ville: "À configurer",
      lieu: "salon",
      specialites: [],
      bio: "",
      horaires_label: "À configurer",
      politique_annulation: "Annulation gratuite jusqu'à 24 h avant le rendez-vous.",
      jours_ouverts: [1, 2, 3, 4, 5],
      heure_ouverture: 9,
      heure_fermeture: 18,
      teinte: "#7a2e4d",
    })
    .select("*")
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    throw new Error(
      "Le profil professionnel n'a pas pu être créé. Vérifiez la policy INSERT sur la table pros.",
    );
  }
  return mapPro(data, [], []);
}

/**
 * Enregistre les horaires hebdomadaires du professionnel connecté.
 */
export async function updateMyProHours({
  joursOuverts,
  heureOuverture,
  heureFermeture,
}: {
  joursOuverts: number[];
  heureOuverture: number;
  heureFermeture: number;
}): Promise<Pro | null> {
  if (heureOuverture < 0 || heureFermeture > 24 || heureOuverture >= heureFermeture) {
    throw new Error("Les horaires d'ouverture sont invalides.");
  }

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("Vous devez être connecté pour modifier vos horaires.");

  const { data: pro, error } = await supabase
    .from("pros")
    .update({
      jours_ouverts: joursOuverts,
      heure_ouverture: heureOuverture,
      heure_fermeture: heureFermeture,
      horaires_label: `${heureOuverture}h – ${heureFermeture}h`,
    })
    .eq("user_id", user.id)
    .select("*")
    .single();

  if (error || !pro) throw error ?? new Error("Impossible d'enregistrer les horaires");
  return mapPro(pro, [], []);
}

/**
 * Récupère les créneaux libres pour une pro, une date et une durée (via RPC).
 */
export async function getCreneaux(
  proId: string,
  date: Date,
  dureeMin: number
): Promise<{ heure: string; libre: boolean }[]> {
  const dateStr = date.toISOString().slice(0, 10);

  const { data, error } = await supabase.rpc("get_creneaux_libres", {
    p_pro_id: proId,
    p_date: dateStr,
    p_duree_min: dureeMin,
  });

  if (error) throw error;
  return (data ?? []).map((row: { heure: string; libre: boolean }) => row);
}

/**
 * Récupère l'agenda d'une semaine pour une pro donnée.
 */
export async function getAgendaSemaine(
  proId: string,
  lundi: Date
): Promise<{ rendezVous: RendezVous[]; indisponibilites: Indisponibilite[] }> {
  const debut = new Date(lundi);
  debut.setHours(0, 0, 0, 0);
  const fin = new Date(lundi);
  fin.setDate(fin.getDate() + 7);
  fin.setHours(23, 59, 59, 999);

  const [rdvData, indispoData] = await Promise.all([
    supabase
      .from("rendez_vous")
      .select("*")
      .eq("pro_id", proId)
      .gte("debut", debut.toISOString())
      .lt("debut", fin.toISOString())
      .order("debut"),
    supabase
      .from("indisponibilites")
      .select("*")
      .eq("pro_id", proId)
      .gte("debut", debut.toISOString())
      .lt("debut", fin.toISOString())
      .order("debut"),
  ]);

  if (rdvData.error) throw rdvData.error;
  if (indispoData.error) throw indispoData.error;

  const getJourIndex = (dateStr: string): number => {
    const d = new Date(dateStr);
    return (d.getDay() + 6) % 7;
  };

  const rendezVous: RendezVous[] = [];
  const indisponibilites: Indisponibilite[] = [];

  (rdvData.data ?? []).forEach((r) => {
    rendezVous.push(mapRendezVous(r, getJourIndex(r.debut)));
  });

  (indispoData.data ?? []).forEach((i) => {
    indisponibilites.push(mapIndisponibilite(i, getJourIndex(i.debut)));
  });

  return { rendezVous, indisponibilites };
}

/**
 * Réserve un créneau via RPC reserver_creneau.
 */
export async function reserverCreneau({
  proId,
  clienteNom,
  clienteEmail,
  clienteTelephone,
  prestationId,
  debut,
  fin,
  note,
}: {
  proId: string;
  clienteNom: string;
  clienteEmail: string;
  clienteTelephone: string;
  prestationId: string;
  debut: string;
  fin: string;
  note?: string;
}) {
  const { data, error } = await supabase.rpc("reserver_creneau", {
    p_pro_id: proId,
    p_cliente_nom: clienteNom,
    p_cliente_email: clienteEmail,
    p_cliente_telephone: clienteTelephone,
    p_prestation_id: prestationId,
    p_debut: debut,
    p_fin: fin,
    p_note: note ?? null,
    p_en_ligne: true,
  });

  if (error) throw error;
  return data;
}

/**
 * Récupère le profil de l'utilisateur connecté.
 */
export async function getMyProfile() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (error) return null;
  return data;
}

/**
 * Calcule le prix minimum parmi les prestations d'une pro.
 */
export function prixMinimum(prestations: Prestation[]): number {
  if (prestations.length === 0) return 0;
  return Math.min(...prestations.map((p) => p.prix));
}

/**
 * Liste des spécialités disponibles pour les filtres de recherche.
 */
export const FILTRES_SPECIALITES = ["Gel", "Semi-permanent", "Nail art", "Chablon", "À domicile"];