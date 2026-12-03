import { supabase } from "@/lib/supabase";

/** P1 — fiche technique détaillée. Stockée en JSON : facile à faire évoluer. */
export type FicheTechnique = {
  forme: string | null;
  longueur: string | null;
  techniques: string[];
  teintes: string;
  produits: string;
  sensibilites: string;
  preferences: string;
};

export const FICHE_VIDE: FicheTechnique = {
  forme: null,
  longueur: null,
  techniques: [],
  teintes: "",
  produits: "",
  sensibilites: "",
  preferences: "",
};

export type Cliente = {
  id: string;
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  /** Visibles uniquement par la pro, jamais sur la page publique ni dans les e-mails. */
  notesPrivees: string;
  ficheTechnique: FicheTechnique;
  /** Consentement aux propositions de nouveau rendez-vous par e-mail. */
  accepteRelances: boolean;
  creeLe: string;
  /* Statistiques calculées par la vue clientes_avec_stats. */
  visites: number;
  derniereVisite: string | null;
  prochainRdv: string | null;
  totalCentimes: number;
  prestationHabituelle: string | null;
};

export type ClienteCoordonnees = Pick<Cliente, "prenom" | "nom" | "email" | "telephone" | "accepteRelances">;

export type RendezVousCliente = {
  id: string;
  debut: string;
  fin: string;
  statut: string;
  prestationNom: string | null;
  prixCentimes: number | null;
};

type ClienteLigne = {
  id: string;
  prenom: string;
  nom: string;
  email: string | null;
  telephone: string | null;
  notes_privees: string;
  fiche_technique: Partial<FicheTechnique> | null;
  accepte_relances: boolean;
  created_at: string;
  visites: number | null;
  derniere_visite: string | null;
  prochain_rdv: string | null;
  total_centimes: number | null;
  prestation_habituelle: string | null;
};

function depuisLigne(ligne: ClienteLigne): Cliente {
  return {
    id: ligne.id,
    prenom: ligne.prenom,
    nom: ligne.nom ?? "",
    email: ligne.email ?? "",
    telephone: ligne.telephone ?? "",
    notesPrivees: ligne.notes_privees ?? "",
    ficheTechnique: { ...FICHE_VIDE, ...(ligne.fiche_technique ?? {}) },
    accepteRelances: ligne.accepte_relances,
    creeLe: ligne.created_at,
    visites: ligne.visites ?? 0,
    derniereVisite: ligne.derniere_visite,
    prochainRdv: ligne.prochain_rdv,
    totalCentimes: ligne.total_centimes ?? 0,
    prestationHabituelle: ligne.prestation_habituelle,
  };
}

function verifier(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function listClientes(proId: string): Promise<Cliente[]> {
  const { data, error } = await supabase.from("clientes_avec_stats").select("*").eq("pro_id", proId);
  verifier(error);
  return ((data ?? []) as ClienteLigne[]).map(depuisLigne);
}

/** Crée (sans id) ou met à jour les coordonnées. Renvoie l'id. */
export async function enregistrerCliente(proId: string, saisie: ClienteCoordonnees, id?: string): Promise<string> {
  const ligne = {
    prenom: saisie.prenom.trim(),
    nom: saisie.nom.trim(),
    email: saisie.email.trim() || null,
    telephone: saisie.telephone.trim() || null,
    accepte_relances: saisie.accepteRelances,
  };
  const requete = id
    ? supabase.from("clientes").update(ligne).eq("id", id)
    : supabase.from("clientes").insert({ ...ligne, pro_id: proId });
  const { data, error } = await requete.select("id").single();
  if (error?.code === "23505") throw new Error("Une fiche existe déjà avec cette adresse e-mail.");
  if (error?.code === "23514") throw new Error("Indiquez au moins un téléphone ou une adresse e-mail.");
  verifier(error);
  return (data as { id: string }).id;
}

export async function enregistrerSuivi(id: string, suivi: { ficheTechnique: FicheTechnique; notesPrivees: string }) {
  const { error } = await supabase
    .from("clientes")
    .update({ fiche_technique: suivi.ficheTechnique, notes_privees: suivi.notesPrivees })
    .eq("id", id);
  verifier(error);
}

/** Supprime la fiche. Les rendez-vous restent dans l'agenda, sans lien vers le client. */
export async function supprimerCliente(id: string) {
  const { error } = await supabase.from("clientes").delete().eq("id", id);
  verifier(error);
}

type RendezVousLigne = {
  id: string;
  debut: string;
  fin: string;
  statut: string;
  prix_centimes: number | null;
  prestation: { nom: string } | { nom: string }[] | null;
};

export async function getHistoriqueCliente(clienteId: string): Promise<RendezVousCliente[]> {
  const { data, error } = await supabase
    .from("rendez_vous")
    .select("id, debut, fin, statut, prix_centimes, prestation:prestations(nom)")
    .eq("cliente_id", clienteId)
    .order("debut", { ascending: false });
  verifier(error);
  return ((data ?? []) as RendezVousLigne[]).map((ligne) => {
    const prestation = Array.isArray(ligne.prestation) ? ligne.prestation[0] : ligne.prestation;
    return {
      id: ligne.id,
      debut: ligne.debut,
      fin: ligne.fin,
      statut: ligne.statut,
      prestationNom: prestation?.nom ?? null,
      prixCentimes: ligne.prix_centimes,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Segments (P1 : clients réguliers, relances).                      */
/* ------------------------------------------------------------------ */

const JOUR_MS = 86_400_000;

/** Seuils volontairement simples, à déplacer dans les réglages quand ils existeront. */
export const SEUILS = {
  visitesFidele: 3,
  semainesAvantRelance: 4,
  joursNouvelle: 30,
};

export type Segments = { fidele: boolean; aRelancer: boolean; nouvelle: boolean };

export function segmenter(cliente: Cliente, maintenant = Date.now()): Segments {
  const fidele = cliente.visites >= SEUILS.visitesFidele;
  const aRelancer =
    cliente.accepteRelances &&
    !cliente.prochainRdv &&
    !!cliente.derniereVisite &&
    maintenant - Date.parse(cliente.derniereVisite) > SEUILS.semainesAvantRelance * 7 * JOUR_MS;
  const nouvelle = cliente.visites <= 1 && maintenant - Date.parse(cliente.creeLe) < SEUILS.joursNouvelle * JOUR_MS;
  return { fidele, aRelancer, nouvelle };
}

export function nomComplet(cliente: Pick<Cliente, "prenom" | "nom">) {
  return [cliente.prenom, cliente.nom].filter(Boolean).join(" ");
}

export function initiales(cliente: Pick<Cliente, "prenom" | "nom">) {
  return `${cliente.prenom.charAt(0)}${cliente.nom.charAt(0)}`.toUpperCase();
}
