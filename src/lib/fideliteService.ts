import { supabase } from "@/lib/supabase";

/* ================================================================== */
/* Types                                                               */
/* ================================================================== */

export type ModeFidelite = "points" | "tampons";
export type MotifCarte = "capsules" | "paillettes" | "lignes" | "uni";
export type Palier = { nom: string; seuil: number; avantage: string };

export type Programme = {
  proId: string;
  actif: boolean;
  nom: string;
  mode: ModeFidelite;
  pointsParEuro: number;
  pointsParVisite: number;
  tamponsCarte: number;
  montantMinCentimes: number;
  bonusBienvenue: number;
  expirationMois: number | null;
  dateDepart: string;
  couleur: string;
  motif: MotifCarte;
  message: string;
  paliersActifs: boolean;
  paliers: Palier[];
  /** Faux tant que le programme n'a jamais été enregistré. */
  existe: boolean;
};

export type TypeRecompense = "remise_euros" | "remise_pourcent" | "prestation_offerte" | "option_offerte" | "cadeau";

export type Recompense = {
  id: string;
  type: TypeRecompense;
  seuil: number;
  valeur: number;
  prestationId: string | null;
  prestationNom: string | null;
  libelle: string;
  actif: boolean;
  ordre: number;
};

export type Mouvement = {
  type: "visite" | "bienvenue" | "ajustement" | "recompense" | "annulation" | "expiration";
  points: number;
  libelle: string;
  createdAt: string;
};

export type Bon = {
  id: string;
  titre: string;
  points: number;
  code: string;
  statut: "actif" | "utilise" | "annule";
  createdAt: string;
  utiliseAt: string | null;
};

/** Carte vue par la professionnelle (liste). */
export type CarteCliente = {
  id: string;
  numero: string;
  solde: number;
  totalCumule: number;
  derniereVisite: string | null;
  createdAt: string;
  cliente: { id: string; prenom: string; nom: string; email: string | null; telephone: string | null };
  bonsActifs: number;
};

/** Carte vue par la cliente (tout ce qu'il faut pour l'afficher). */
export type MaCarte = {
  id: string;
  numero: string;
  solde: number;
  totalCumule: number;
  derniereVisite: string | null;
  createdAt: string;
  titulaire: string;
  pro: { id: string; nom: string; slug: string | null };
  programme: Programme;
  recompenses: Array<Recompense & { titre: string }>;
  bons: Bon[];
  mouvements: Mouvement[];
};

export type ProgrammePublic = {
  nom: string;
  mode: ModeFidelite;
  pointsParEuro: number;
  pointsParVisite: number;
  tamponsCarte: number;
  montantMinCentimes: number;
  bonusBienvenue: number;
  couleur: string;
  motif: MotifCarte;
  message: string;
  recompenses: Array<{ seuil: number; titre: string }>;
};

export type PrestationFidelite = { id: string; nom: string; prixCentimes: number; points: number | null };

/* ================================================================== */
/* Constantes d'affichage                                              */
/* ================================================================== */

export const PALETTE_CARTES = [
  { nom: "Prune", valeur: "#7A2E4D" },
  { nom: "Nuit", valeur: "#2A1A24" },
  { nom: "Framboise", valeur: "#A8325E" },
  { nom: "Corail", valeur: "#E07A63" },
  { nom: "Sauge", valeur: "#47735C" },
  { nom: "Encre", valeur: "#2F3E5C" },
  { nom: "Nude", valeur: "#E9D6CD" },
] as const;

export const MOTIFS: Array<{ valeur: MotifCarte; libelle: string }> = [
  { valeur: "capsules", libelle: "Capsules" },
  { valeur: "paillettes", libelle: "Paillettes" },
  { valeur: "lignes", libelle: "Lignes" },
  { valeur: "uni", libelle: "Uni" },
];

export const PALIERS_DEFAUT: Palier[] = [
  { nom: "Nude", seuil: 0, avantage: "" },
  { nom: "Corail", seuil: 300, avantage: "Un soin des mains offert à chaque visite" },
  { nom: "Prune", seuil: 800, avantage: "Accès prioritaire aux créneaux du samedi" },
];

export const TYPES_RECOMPENSE: Array<{ valeur: TypeRecompense; libelle: string; aide: string }> = [
  { valeur: "remise_euros", libelle: "Remise en euros", aide: "Un montant déduit de la prochaine prestation." },
  { valeur: "remise_pourcent", libelle: "Remise en pourcentage", aide: "Un pourcentage sur la prochaine prestation." },
  { valeur: "prestation_offerte", libelle: "Prestation offerte", aide: "Une de vos prestations, entièrement offerte." },
  { valeur: "option_offerte", libelle: "Option offerte", aide: "Nail art, French, soin… ajouté gratuitement." },
  { valeur: "cadeau", libelle: "Cadeau", aide: "Un flacon de vernis, une huile à cuticules…" },
];

export function programmeParDefaut(proId: string): Programme {
  return {
    proId,
    actif: false,
    nom: "Carte fidélité",
    mode: "points",
    pointsParEuro: 1,
    pointsParVisite: 0,
    tamponsCarte: 10,
    montantMinCentimes: 0,
    bonusBienvenue: 0,
    expirationMois: null,
    dateDepart: new Date().toISOString().slice(0, 10),
    couleur: "#7A2E4D",
    motif: "capsules",
    message: "",
    paliersActifs: false,
    paliers: PALIERS_DEFAUT,
    existe: false,
  };
}

/* ================================================================== */
/* Règles d'affichage (identiques côté pro, cliente et page publique)  */
/* ================================================================== */

const euros = (centimes: number) =>
  new Intl.NumberFormat("fr-FR", { minimumFractionDigits: centimes % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(centimes / 100) + " €";

/** « 120 pts », « 1 pt », « 7 tampons ». */
export function formatUnites(n: number, mode: ModeFidelite) {
  if (mode === "tampons") return `${n} tampon${n > 1 ? "s" : ""}`;
  return `${new Intl.NumberFormat("fr-FR").format(n)} pt${n > 1 ? "s" : ""}`;
}

/** Même intitulé que la fonction SQL fidelite_titre. */
export function titreRecompense(r: Pick<Recompense, "type" | "valeur" | "libelle" | "prestationNom">) {
  switch (r.type) {
    case "remise_euros":
      return `${euros(r.valeur)} de réduction`;
    case "remise_pourcent":
      return `${r.valeur} % de réduction`;
    case "prestation_offerte":
      return `Prestation offerte : ${r.prestationNom ?? "au choix"}`;
    case "option_offerte":
      return `Option offerte : ${r.libelle || "au choix"}`;
    default:
      return r.libelle || "Cadeau";
  }
}

/** « 1 point par euro dépensé, + 5 points par visite » ou « 1 tampon par rendez-vous dès 40 € ». */
export function regleCumul(p: Pick<Programme, "mode" | "pointsParEuro" | "pointsParVisite" | "montantMinCentimes" | "tamponsCarte">) {
  if (p.mode === "tampons") {
    const seuil = p.montantMinCentimes > 0 ? ` dès ${euros(p.montantMinCentimes)}` : "";
    return `1 tampon par rendez-vous${seuil}, carte de ${p.tamponsCarte} cases`;
  }
  const morceaux: string[] = [];
  if (p.pointsParEuro > 0) {
    const n = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(p.pointsParEuro);
    morceaux.push(`${n} point${p.pointsParEuro > 1 ? "s" : ""} par euro dépensé`);
  }
  if (p.pointsParVisite > 0) morceaux.push(`${p.pointsParVisite} point${p.pointsParVisite > 1 ? "s" : ""} par visite`);
  return morceaux.length ? morceaux.join(", + ") : "Points attribués selon la prestation";
}

/** Palier atteint selon le cumul (jamais diminué par les récompenses utilisées). */
export function palierActuel(total: number, paliers: Palier[]) {
  const tries = [...paliers].sort((a, b) => a.seuil - b.seuil);
  return [...tries].reverse().find((p) => total >= p.seuil) ?? null;
}

export function palierSuivant(total: number, paliers: Palier[]) {
  return [...paliers].sort((a, b) => a.seuil - b.seuil).find((p) => p.seuil > total) ?? null;
}

/** Première récompense pas encore atteinte. */
export function prochaineRecompense<T extends { seuil: number }>(solde: number, recompenses: T[]) {
  return [...recompenses].sort((a, b) => a.seuil - b.seuil).find((r) => r.seuil > solde) ?? null;
}

/** Texte lisible sur une couleur de fond : encre sur les teintes claires, blanc sinon. */
export function couleurTexte(hex: string) {
  const v = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return luminance > 0.36 ? "#2A1A24" : "#FFFFFF";
}

/* ================================================================== */
/* Erreurs                                                             */
/* ================================================================== */

const MESSAGES: Record<string, string> = {
  points_insuffisants: "Le solde de la carte ne suffit pas pour cette récompense.",
  recompense_introuvable: "Cette récompense n'est plus proposée.",
  carte_introuvable: "Cette carte n'est plus disponible.",
  cliente_introuvable: "Cette cliente est introuvable.",
  bon_introuvable: "Ce bon est introuvable.",
  bon_deja_traite: "Ce bon a déjà été utilisé ou annulé.",
  ajustement_invalide: "Indiquez un nombre de points différent de zéro.",
};

export class ErreurFidelite extends Error {}

function erreur(e: { message: string; code?: string }) {
  const cle = Object.keys(MESSAGES).find((c) => e.message.includes(c));
  if (cle) return new ErreurFidelite(MESSAGES[cle]);
  if (e.code === "42P01" || e.code === "PGRST205" || /fidelite_/.test(e.message)) {
    return new ErreurFidelite("La base n'est pas encore prête : exécutez la migration de la fidélité.");
  }
  return new ErreurFidelite("La connexion a échoué. Vérifiez votre réseau puis réessayez.");
}

/* ================================================================== */
/* Lecture des lignes                                                  */
/* ================================================================== */

type Brut = Record<string, unknown>;
const nombre = (v: unknown, defaut = 0) => (v === null || v === undefined || v === "" ? defaut : Number(v));

function versPaliers(brut: unknown): Palier[] {
  if (!Array.isArray(brut)) return [];
  return brut
    .filter((p): p is Brut => !!p && typeof p === "object")
    .map((p) => ({ nom: String(p.nom ?? ""), seuil: nombre(p.seuil), avantage: String(p.avantage ?? "") }));
}

export function versProgramme(l: Brut, proId: string): Programme {
  return {
    proId,
    actif: l.actif === true,
    nom: String(l.nom ?? "Carte fidélité"),
    mode: l.mode === "tampons" ? "tampons" : "points",
    pointsParEuro: nombre(l.points_par_euro, 1),
    pointsParVisite: nombre(l.points_par_visite),
    tamponsCarte: nombre(l.tampons_carte, 10),
    montantMinCentimes: nombre(l.montant_min_centimes),
    bonusBienvenue: nombre(l.bonus_bienvenue),
    expirationMois: l.expiration_mois === null || l.expiration_mois === undefined ? null : nombre(l.expiration_mois),
    dateDepart: String(l.date_depart ?? new Date().toISOString().slice(0, 10)),
    couleur: String(l.couleur ?? "#7A2E4D"),
    motif: (["capsules", "paillettes", "lignes", "uni"].includes(String(l.motif)) ? l.motif : "capsules") as MotifCarte,
    message: String(l.message ?? ""),
    paliersActifs: l.paliers_actifs === true,
    paliers: versPaliers(l.paliers).length ? versPaliers(l.paliers) : PALIERS_DEFAUT,
    existe: true,
  };
}

function versRecompense(l: Brut): Recompense {
  const prestation = l.prestation as { nom?: string } | null | undefined;
  return {
    id: String(l.id),
    type: l.type as TypeRecompense,
    seuil: nombre(l.seuil),
    valeur: nombre(l.valeur),
    prestationId: (l.prestation_id as string | null) ?? null,
    prestationNom: prestation?.nom ?? (l.prestation_nom as string | null) ?? null,
    libelle: String(l.libelle ?? ""),
    actif: l.actif !== false,
    ordre: nombre(l.ordre),
  };
}

const versBon = (l: Brut): Bon => ({
  id: String(l.id),
  titre: String(l.titre),
  points: nombre(l.points),
  code: String(l.code),
  statut: l.statut as Bon["statut"],
  createdAt: String(l.created_at),
  utiliseAt: (l.utilise_at as string | null) ?? null,
});

const versMouvement = (l: Brut): Mouvement => ({
  type: l.type as Mouvement["type"],
  points: nombre(l.points),
  libelle: String(l.libelle ?? ""),
  createdAt: String(l.created_at),
});

/* ================================================================== */
/* Professionnelle : programme, récompenses, prestations               */
/* ================================================================== */

export async function getProgramme(proId: string): Promise<Programme> {
  const { data, error } = await supabase.from("fidelite_programmes").select("*").eq("pro_id", proId).maybeSingle();
  if (error) throw erreur(error);
  return data ? versProgramme(data as Brut, proId) : programmeParDefaut(proId);
}

export async function enregistrerProgramme(p: Programme): Promise<Programme> {
  const { data, error } = await supabase
    .from("fidelite_programmes")
    .upsert({
      pro_id: p.proId,
      actif: p.actif,
      nom: p.nom.trim() || "Carte fidélité",
      mode: p.mode,
      points_par_euro: p.pointsParEuro,
      points_par_visite: p.pointsParVisite,
      tampons_carte: p.tamponsCarte,
      montant_min_centimes: p.montantMinCentimes,
      bonus_bienvenue: p.bonusBienvenue,
      expiration_mois: p.expirationMois,
      date_depart: p.dateDepart,
      couleur: p.couleur,
      motif: p.motif,
      message: p.message.trim(),
      paliers_actifs: p.paliersActifs,
      paliers: [...p.paliers].sort((a, b) => a.seuil - b.seuil),
    })
    .select("*")
    .single();
  if (error) throw erreur(error);
  return versProgramme(data as Brut, p.proId);
}

export async function listerRecompenses(proId: string): Promise<Recompense[]> {
  const { data, error } = await supabase
    .from("fidelite_recompenses")
    .select("*, prestation:prestations(nom)")
    .eq("pro_id", proId)
    .order("seuil")
    .order("ordre");
  if (error) throw erreur(error);
  return ((data ?? []) as Brut[]).map(versRecompense);
}

export async function enregistrerRecompense(proId: string, r: Omit<Recompense, "id" | "prestationNom"> & { id?: string }) {
  const ligne = {
    ...(r.id ? { id: r.id } : {}),
    pro_id: proId,
    type: r.type,
    seuil: r.seuil,
    valeur: r.valeur,
    prestation_id: r.type === "prestation_offerte" ? r.prestationId : null,
    libelle: r.libelle.trim(),
    actif: r.actif,
    ordre: r.ordre,
  };
  const { error } = await supabase.from("fidelite_recompenses").upsert(ligne);
  if (error) throw erreur(error);
}

export async function supprimerRecompense(id: string) {
  const { error } = await supabase.from("fidelite_recompenses").delete().eq("id", id);
  if (error) throw erreur(error);
}

export async function listerPrestationsFidelite(proId: string): Promise<PrestationFidelite[]> {
  const { data, error } = await supabase.from("prestations").select("*").eq("pro_id", proId);
  if (error) throw erreur(error);
  return ((data ?? []) as Brut[])
    .filter((p) => p.archivee !== true)
    .map((p) => ({
      id: String(p.id),
      nom: String(p.nom ?? ""),
      prixCentimes: p.prix_centimes !== undefined && p.prix_centimes !== null ? nombre(p.prix_centimes) : Math.round(nombre(p.prix) * 100),
      points: p.points_fidelite === null || p.points_fidelite === undefined ? null : nombre(p.points_fidelite),
    }))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

export async function enregistrerPointsPrestations(changements: Array<{ id: string; points: number | null }>) {
  for (const c of changements) {
    const { error } = await supabase.from("prestations").update({ points_fidelite: c.points }).eq("id", c.id);
    if (error) throw erreur(error);
  }
}

/* ================================================================== */
/* Professionnelle : cartes                                            */
/* ================================================================== */

/** Crédite les rendez-vous terminés depuis la dernière visite de la page. */
export async function synchroniser() {
  const { data, error } = await supabase.rpc("fidelite_synchroniser");
  if (error) throw erreur(error);
  return Number(data ?? 0);
}

export async function listerCartes(): Promise<CarteCliente[]> {
  const { data, error } = await supabase
    .from("fidelite_cartes")
    .select("*, cliente:clientes(id, prenom, nom, email, telephone), bons:fidelite_bons(statut)")
    .order("derniere_visite", { ascending: false, nullsFirst: false });
  if (error) throw erreur(error);
  return ((data ?? []) as Brut[]).map((l) => {
    const cl = (l.cliente ?? {}) as Brut;
    return {
      id: String(l.id),
      numero: String(l.numero),
      solde: nombre(l.solde),
      totalCumule: nombre(l.total_cumule),
      derniereVisite: (l.derniere_visite as string | null) ?? null,
      createdAt: String(l.created_at),
      cliente: {
        id: String(cl.id ?? ""),
        prenom: String(cl.prenom ?? ""),
        nom: String(cl.nom ?? ""),
        email: (cl.email as string | null) ?? null,
        telephone: (cl.telephone as string | null) ?? null,
      },
      bonsActifs: ((l.bons ?? []) as Brut[]).filter((b) => b.statut === "actif").length,
    };
  });
}

export async function detailCarte(carteId: string) {
  const [mouvements, bons] = await Promise.all([
    supabase.from("fidelite_mouvements").select("*").eq("carte_id", carteId).order("created_at", { ascending: false }).limit(60),
    supabase.from("fidelite_bons").select("*").eq("carte_id", carteId).order("created_at", { ascending: false }),
  ]);
  if (mouvements.error) throw erreur(mouvements.error);
  if (bons.error) throw erreur(bons.error);
  return {
    mouvements: ((mouvements.data ?? []) as Brut[]).map(versMouvement),
    bons: ((bons.data ?? []) as Brut[]).map(versBon),
  };
}

export async function listerClientesPourCarte(): Promise<Array<{ id: string; nom: string; email: string | null }>> {
  const { data, error } = await supabase.from("clientes").select("id, prenom, nom, email").order("prenom").limit(500);
  if (error) throw erreur(error);
  return ((data ?? []) as Brut[]).map((c) => ({
    id: String(c.id),
    nom: `${c.prenom ?? ""} ${c.nom ?? ""}`.trim() || String(c.email ?? "Cliente"),
    email: (c.email as string | null) ?? null,
  }));
}

export async function ouvrirCarte(clienteId: string): Promise<string> {
  const { data, error } = await supabase.rpc("fidelite_ouvrir_carte", { p_cliente_id: clienteId });
  if (error) throw erreur(error);
  return String(data);
}

export async function ajusterPoints(carteId: string, points: number, motif: string) {
  const { error } = await supabase.rpc("fidelite_ajuster", { p_carte_id: carteId, p_points: points, p_motif: motif });
  if (error) throw erreur(error);
}

export async function offrirRecompense(carteId: string, recompenseId: string) {
  const { error } = await supabase.rpc("fidelite_offrir_recompense", { p_carte_id: carteId, p_recompense_id: recompenseId });
  if (error) throw erreur(error);
}

export async function traiterBon(bonId: string, action: "utiliser" | "annuler") {
  const { error } = await supabase.rpc("fidelite_traiter_bon", { p_bon_id: bonId, p_action: action });
  if (error) throw erreur(error);
}

/* ================================================================== */
/* Cliente                                                             */
/* ================================================================== */

export async function mesCartes(): Promise<MaCarte[]> {
  const { data, error } = await supabase.rpc("mes_cartes_fidelite");
  if (error) throw erreur(error);
  return ((data ?? []) as Brut[]).map((c) => {
    const pro = (c.pro ?? {}) as Brut;
    return {
      id: String(c.id),
      numero: String(c.numero),
      solde: nombre(c.solde),
      totalCumule: nombre(c.total_cumule),
      derniereVisite: (c.derniere_visite as string | null) ?? null,
      createdAt: String(c.created_at),
      titulaire: String(c.titulaire ?? ""),
      pro: { id: String(pro.id), nom: String(pro.nom ?? ""), slug: (pro.slug as string | null) ?? null },
      programme: versProgramme((c.programme ?? {}) as Brut, String(pro.id)),
      recompenses: ((c.recompenses ?? []) as Brut[]).map((r) => ({ ...versRecompense(r), titre: String(r.titre) })),
      bons: ((c.bons ?? []) as Brut[]).map(versBon),
      mouvements: ((c.mouvements ?? []) as Brut[]).map(versMouvement),
    };
  });
}

export async function activerRecompense(carteId: string, recompenseId: string) {
  const { error } = await supabase.rpc("fidelite_activer_recompense", { p_carte_id: carteId, p_recompense_id: recompenseId });
  if (error) throw erreur(error);
}

/* ================================================================== */
/* Page publique                                                       */
/* ================================================================== */

export async function programmePublic(proId: string): Promise<ProgrammePublic | null> {
  const { data, error } = await supabase.rpc("fidelite_publique", { p_pro_id: proId });
  if (error || !data) return null;
  const l = data as Brut;
  return {
    nom: String(l.nom ?? ""),
    mode: l.mode === "tampons" ? "tampons" : "points",
    pointsParEuro: nombre(l.points_par_euro, 1),
    pointsParVisite: nombre(l.points_par_visite),
    tamponsCarte: nombre(l.tampons_carte, 10),
    montantMinCentimes: nombre(l.montant_min_centimes),
    bonusBienvenue: nombre(l.bonus_bienvenue),
    couleur: String(l.couleur ?? "#7A2E4D"),
    motif: (l.motif as MotifCarte) ?? "capsules",
    message: String(l.message ?? ""),
    recompenses: ((l.recompenses ?? []) as Brut[]).map((r) => ({ seuil: nombre(r.seuil), titre: String(r.titre) })),
  };
}
