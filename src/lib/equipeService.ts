import { supabase } from "@/lib/supabase";
import { FICHE_VIDE, type FicheTechnique } from "@/lib/clientesService";
import type { Collaborateur, SaisieCollaborateur } from "@/lib/equipe";
import { lireHorairesSemaine, versJson, type HorairesSemaine } from "@/lib/horairesSemaine";
import type { ExceptionPlanning, ExceptionSaisie } from "@/lib/exceptionsPlanningService";

/* ================================================================== */
/* Titulaire : son équipe                                              */
/* ================================================================== */

export const cleEquipe = (proId: string | undefined) => ["equipe", proId] as const;

type LigneCollaborateur = {
  id: string;
  prenom: string;
  nom: string | null;
  email: string | null;
  couleur: string;
  titulaire: boolean;
  actif: boolean;
  reservable: boolean;
  toutes_prestations: boolean;
  horaires_semaine: unknown;
  ordre: number;
  invitation_cle: string | null;
  invitation_expire_le: string | null;
  user_id: string | null;
  rejoint_le: string | null;
  created_at: string;
  collaborateur_prestations?: Array<{ prestation_id: string }> | null;
};

const COLONNES =
  "id, prenom, nom, email, couleur, titulaire, actif, reservable, toutes_prestations, horaires_semaine, ordre, invitation_cle, invitation_expire_le, user_id, rejoint_le, created_at, collaborateur_prestations(prestation_id)";

const SEMAINE_FERMEE = { joursOuverts: [], heureOuverture: 9, heureFermeture: 18 };

/** Horaires propres lus depuis la base (null : ceux du salon). */
export const horairesDepuisJson = (brut: unknown): HorairesSemaine | null =>
  brut && typeof brut === "object" && !Array.isArray(brut) ? lireHorairesSemaine(brut, SEMAINE_FERMEE) : null;

export function depuisLigne(l: LigneCollaborateur): Collaborateur {
  return {
    id: l.id,
    prenom: l.prenom,
    nom: l.nom ?? "",
    email: l.email ?? "",
    couleur: l.couleur,
    titulaire: l.titulaire,
    actif: l.actif,
    reservable: l.reservable,
    toutesPrestations: l.toutes_prestations,
    prestations: (l.collaborateur_prestations ?? []).map((p) => p.prestation_id),
    horaires: horairesDepuisJson(l.horaires_semaine),
    ordre: l.ordre,
    invitation: l.invitation_cle && l.invitation_expire_le ? { cle: l.invitation_cle, expireLe: l.invitation_expire_le } : null,
    compteRelie: !!l.user_id,
    rejointLe: l.rejoint_le,
    creeLe: l.created_at,
  };
}

function verifier(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function listerEquipe(proId: string): Promise<Collaborateur[]> {
  const { data, error } = await supabase.from("collaborateurs").select(COLONNES).eq("pro_id", proId).order("titulaire", { ascending: false }).order("ordre");
  verifier(error);
  return ((data ?? []) as LigneCollaborateur[]).map(depuisLigne);
}

const versLigne = (s: SaisieCollaborateur) => ({
  prenom: s.prenom.trim(),
  nom: s.nom.trim(),
  email: s.email.trim() || null,
  couleur: s.couleur,
  actif: s.actif,
  reservable: s.reservable,
  toutes_prestations: s.toutesPrestations,
  horaires_semaine: s.horaires ? versJson(s.horaires) : null,
});

/** Prestations faites : la liste remplace la précédente (vide quand elle fait tout). */
async function enregistrerPrestations(id: string, s: SaisieCollaborateur) {
  const { error } = await supabase.from("collaborateur_prestations").delete().eq("collaborateur_id", id);
  verifier(error);
  if (s.toutesPrestations || s.prestations.length === 0) return;
  const { error: erreurAjout } = await supabase
    .from("collaborateur_prestations")
    .insert(s.prestations.map((prestation_id) => ({ collaborateur_id: id, prestation_id })));
  verifier(erreurAjout);
}

/** Ajoute une personne (en fin d'équipe). Le titulaire ne s'ajoute pas : il existe déjà. */
export async function ajouterCollaborateur(proId: string, s: SaisieCollaborateur, ordre: number): Promise<string> {
  const { data, error } = await supabase
    .from("collaborateurs")
    .insert({ ...versLigne(s), pro_id: proId, ordre })
    .select("id")
    .single();
  verifier(error);
  const id = (data as { id: string }).id;
  await enregistrerPrestations(id, s);
  return id;
}

export async function modifierCollaborateur(c: Collaborateur, s: SaisieCollaborateur) {
  const ligne = versLigne(s);
  // Le titulaire reste actif ; on n'envoie que ce qui change pour lui.
  const { error } = await supabase
    .from("collaborateurs")
    .update(c.titulaire ? { ...ligne, actif: undefined } : ligne)
    .eq("id", c.id);
  verifier(error);
  await enregistrerPrestations(c.id, s);
}

/** Crée (ou renouvelle) le lien d'invitation ; l'envoie par e-mail si demandé. */
export async function inviterCollaborateur(id: string, envoyer: boolean): Promise<{ cle: string; expireLe: string }> {
  const { data, error } = await supabase.rpc("inviter_collaborateur", { p_collaborateur_id: id, p_envoyer: envoyer });
  verifier(error);
  const d = data as { cle: string; expire_le: string };
  return { cle: d.cle, expireLe: d.expire_le };
}

/** Retire une personne ; ses rendez-vous à venir reviennent au titulaire (nombre renvoyé). */
export async function retirerCollaborateur(id: string): Promise<number> {
  const { data, error } = await supabase.rpc("retirer_collaborateur", { p_collaborateur_id: id });
  verifier(error);
  return Number(data ?? 0);
}

/* ---------- Absences et ouvertures d'une personne ---------- */

type LigneException = {
  id: string;
  type: ExceptionPlanning["type"];
  date_debut: string;
  date_fin: string;
  heure_debut: string | null;
  heure_fin: string | null;
  motif: string | null;
  collaborateur_id: string | null;
};

const COLONNES_EXCEPTION = "id, type, date_debut, date_fin, heure_debut, heure_fin, motif, collaborateur_id";
const hhmm = (h: string | null) => (h ? h.slice(0, 5) : null);
const exceptionDepuisLigne = (l: LigneException): ExceptionPlanning => ({
  id: l.id,
  type: l.type,
  dateDebut: l.date_debut,
  dateFin: l.date_fin,
  heureDebut: hhmm(l.heure_debut),
  heureFin: hhmm(l.heure_fin),
  motif: l.motif ?? "",
  collaborateurId: l.collaborateur_id,
});

export async function listerAbsences(proId: string, collaborateurId: string, depuis: string): Promise<ExceptionPlanning[]> {
  const { data, error } = await supabase
    .from("exceptions_planning")
    .select(COLONNES_EXCEPTION)
    .eq("pro_id", proId)
    .eq("collaborateur_id", collaborateurId)
    .gte("date_fin", depuis)
    .order("date_debut");
  verifier(error);
  return ((data ?? []) as LigneException[]).map(exceptionDepuisLigne);
}

export async function ajouterAbsence(proId: string, collaborateurId: string, saisie: ExceptionSaisie): Promise<ExceptionPlanning> {
  const { data, error } = await supabase
    .from("exceptions_planning")
    .insert({
      pro_id: proId,
      collaborateur_id: collaborateurId,
      type: saisie.type,
      date_debut: saisie.dateDebut,
      date_fin: saisie.dateFin,
      heure_debut: saisie.type === "conges" ? null : saisie.heureDebut,
      heure_fin: saisie.type === "conges" ? null : saisie.heureFin,
      motif: saisie.motif.trim(),
    })
    .select(COLONNES_EXCEPTION)
    .single();
  verifier(error);
  return exceptionDepuisLigne(data as LigneException);
}

export async function supprimerAbsence(id: string) {
  const { error } = await supabase.from("exceptions_planning").delete().eq("id", id);
  verifier(error);
}

/* ---------- Planning de l'équipe ---------- */

export type RendezVousEquipe = {
  id: string;
  debut: string;
  fin: string;
  prestation: string;
  client: string;
  collaborateurId: string | null;
  annule: boolean;
};

export const clePlanningEquipe = (proId: string | undefined, debut: string) => ["planning-equipe", proId, debut] as const;

/** Rendez-vous du salon sur une période, avec la personne qui les fait. */
export async function planningEquipe(proId: string, debutIso: string, finIso: string): Promise<RendezVousEquipe[]> {
  const { data, error } = await supabase
    .from("rendez_vous")
    .select("*")
    .eq("pro_id", proId)
    .lt("debut", finIso)
    .gt("fin", debutIso)
    .order("debut");
  verifier(error);
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    debut: String(r.debut),
    fin: String(r.fin),
    prestation: String(r.prestation_nom ?? ""),
    client: String(r.cliente_nom ?? ""),
    collaborateurId: (r.collaborateur_id as string | null) ?? null,
    annule: r.statut === "annule",
  }));
}

/** Confie un rendez-vous à une autre personne (refusé si elle est déjà prise, sauf forcer). */
export async function attribuerRendezVous(rendezVousId: string, collaborateurId: string, forcer = false) {
  const { error } = await supabase.rpc("rdv_attribuer", { p_rendez_vous_id: rendezVousId, p_collaborateur_id: collaborateurId, p_forcer: forcer });
  verifier(error);
}

/* ================================================================== */
/* Invitation                                                          */
/* ================================================================== */

export type Invitation = { atelier: string; prenom: string; email: string; expireLe: string };

/** Ce que montre un lien d'invitation avant connexion (null : lien inconnu ou expiré). */
export async function lireInvitation(cle: string): Promise<Invitation | null> {
  const { data, error } = await supabase.rpc("invitation_equipe", { p_cle: cle });
  verifier(error);
  if (!data) return null;
  const d = data as { atelier: string; prenom: string; email: string; expire_le: string };
  return { atelier: d.atelier, prenom: d.prenom, email: d.email, expireLe: d.expire_le };
}

export async function rejoindreEquipe(cle: string): Promise<{ prenom: string }> {
  const { data, error } = await supabase.rpc("rejoindre_equipe", { p_cle: cle });
  verifier(error);
  return { prenom: String((data as { prenom?: string } | null)?.prenom ?? "") };
}

/* ================================================================== */
/* Collaborateur : son espace                                          */
/* ================================================================== */

export type MonEquipe = {
  id: string;
  prenom: string;
  nom: string;
  couleur: string;
  enService: boolean;
  horaires: HorairesSemaine | null;
  atelier: { nom: string; slug: string };
};

export const CLE_MON_EQUIPE = ["mon-equipe"] as const;

/** Place de la personne connectée dans une équipe (null : aucune). */
export async function monEquipe(): Promise<MonEquipe | null> {
  const { data, error } = await supabase.rpc("mon_equipe");
  // Base sans équipe (migration absente) : personne n'est collaborateur.
  if (error) {
    if (/mon_equipe|PGRST202|42883/.test(`${error.message} ${(error as { code?: string }).code ?? ""}`)) return null;
    throw new Error(error.message);
  }
  if (!data) return null;
  const d = data as Record<string, unknown>;
  const atelier = (d.atelier ?? {}) as { nom?: string; slug?: string };
  return {
    id: String(d.id),
    prenom: String(d.prenom ?? ""),
    nom: String(d.nom ?? ""),
    couleur: String(d.couleur ?? "#7A2E4D"),
    enService: d.en_service === true,
    horaires: horairesDepuisJson(d.horaires_semaine),
    atelier: { nom: atelier.nom ?? "", slug: atelier.slug ?? "" },
  };
}

export type RendezVousCollaborateur = {
  id: string;
  debut: string;
  fin: string;
  prestation: string;
  clienteId: string | null;
  client: string;
  telephone: string;
  note: string;
  options: string[];
  prixCentimes: number | null;
  annule: boolean;
};

export async function monAgenda(debutIso: string, finIso: string): Promise<RendezVousCollaborateur[]> {
  const { data, error } = await supabase.rpc("mon_agenda_equipe", { p_debut: debutIso, p_fin: finIso });
  verifier(error);
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    debut: String(r.debut),
    fin: String(r.fin),
    prestation: String(r.prestation_nom ?? ""),
    clienteId: (r.cliente_id as string | null) ?? null,
    client: String(r.cliente_nom ?? ""),
    telephone: String(r.cliente_telephone ?? ""),
    note: String(r.note ?? ""),
    options: Array.isArray(r.options_choisies)
      ? (r.options_choisies as Array<{ nom?: string; quantite?: number }>).map((o) => (o.quantite && o.quantite > 1 ? `${o.nom} × ${o.quantite}` : String(o.nom ?? "")))
      : [],
    prixCentimes: typeof r.prix_centimes === "number" ? r.prix_centimes : null,
    annule: r.statut === "annule",
  }));
}

export type ClientCollaborateur = {
  id: string;
  nom: string;
  telephone: string;
  nbRendezVous: number;
  dernier: string | null;
  prochain: string | null;
};

export async function mesClients(): Promise<ClientCollaborateur[]> {
  const { data, error } = await supabase.rpc("mes_clients_equipe");
  verifier(error);
  return ((data ?? []) as Array<Record<string, unknown>>).map((c) => ({
    id: String(c.id),
    nom: String(c.nom_complet ?? ""),
    telephone: String(c.telephone ?? ""),
    nbRendezVous: Number(c.nb_rendez_vous ?? 0),
    dernier: (c.dernier as string | null) ?? null,
    prochain: (c.prochain as string | null) ?? null,
  }));
}

export type FicheClientCollaborateur = {
  id: string;
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  instagram: string;
  ficheTechnique: FicheTechnique;
  rendezVous: Array<{ id: string; debut: string; prestation: string; note: string; annule: boolean }>;
};

export async function ficheClient(id: string): Promise<FicheClientCollaborateur> {
  const { data, error } = await supabase.rpc("fiche_client_equipe", { p_cliente_id: id });
  verifier(error);
  const d = (data ?? {}) as Record<string, unknown>;
  return {
    id: String(d.id),
    prenom: String(d.prenom ?? ""),
    nom: String(d.nom ?? ""),
    email: String(d.email ?? ""),
    telephone: String(d.telephone ?? ""),
    instagram: String(d.instagram ?? ""),
    ficheTechnique: { ...FICHE_VIDE, ...((d.fiche_technique as Partial<FicheTechnique> | null) ?? {}) },
    rendezVous: ((d.rendez_vous ?? []) as Array<Record<string, unknown>>).map((r) => ({
      id: String(r.id),
      debut: String(r.debut),
      prestation: String(r.prestation_nom ?? ""),
      note: String(r.note ?? ""),
      annule: r.statut === "annule",
    })),
  };
}
