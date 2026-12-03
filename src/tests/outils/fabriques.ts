/**
 * Lignes telles que les renvoie la base, pour alimenter le faux client Supabase.
 * Chaque fabrique accepte des modifications partielles.
 */

let numero = 0;
const suivant = (prefixe: string) => `${prefixe}-${++numero}`;
const ilYA = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

export function ligneNotification(modifs: Record<string, unknown> = {}) {
  return {
    id: suivant("notif"),
    type: "pro_reservation",
    niveau: "important",
    titre: "Nouvelle réservation",
    corps: "Léa Martin · Pose complète gel · mar. 24 nov. à 10:00",
    lien: "/espace/agenda",
    nombre: 1,
    lu_at: null,
    created_at: ilYA(5),
    maj_at: ilYA(5),
    ...modifs,
  };
}

export function ligneConversation(modifs: Record<string, unknown> = {}) {
  return {
    id: suivant("conv"),
    mon_role: "pro",
    interlocuteur_id: "11111111-1111-4111-8111-111111111111",
    interlocuteur_nom: "Léa Martin",
    interlocuteur_avatar: null,
    pro_slug: "atelier-cyp",
    pro_teinte: "#7A2E4D",
    created_at: ilYA(600),
    dernier_message_at: ilYA(3),
    apercu: "Bonjour, avez-vous un créneau samedi ?",
    dernier_auteur_est_moi: false,
    non_lus: 1,
    bloquee: false,
    bloquee_par_moi: false,
    lu_par_autre_at: null,
    ...modifs,
  };
}

export function ligneMessage(modifs: Record<string, unknown> = {}) {
  return {
    id: suivant("msg"),
    conversation_id: "conv-1",
    auteur_id: "11111111-1111-4111-8111-111111111111",
    contenu: "Bonjour, avez-vous un créneau samedi ?",
    created_at: ilYA(3),
    supprime_at: null,
    ...modifs,
  };
}

export function ligneCarte(modifs: Record<string, unknown> = {}) {
  return {
    id: suivant("carte"),
    numero: "AB12 CD34",
    solde: 120,
    total_cumule: 340,
    derniere_visite: ilYA(60 * 24 * 10),
    created_at: "2026-01-04T10:00:00Z",
    titulaire: "Léa Martin",
    pro: { id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp" },
    programme: {
      actif: true,
      nom: "Carte fidélité",
      mode: "points",
      points_par_euro: 1,
      points_par_visite: 0,
      tampons_carte: 10,
      montant_min_centimes: 0,
      bonus_bienvenue: 0,
      couleur: "#7A2E4D",
      motif: "capsules",
      message: "",
      paliers_actifs: false,
      paliers: [],
    },
    recompenses: [
      { id: "r-100", type: "remise_euros", seuil: 100, valeur: 500, libelle: "", prestation_nom: null, titre: "5 € de réduction" },
      { id: "r-300", type: "prestation_offerte", seuil: 300, valeur: 0, libelle: "", prestation_nom: "Remplissage gel", titre: "Prestation offerte : Remplissage gel" },
    ],
    bons: [] as Array<Record<string, unknown>>,
    mouvements: [{ type: "visite", points: 55, libelle: "Pose complète gel", created_at: ilYA(60 * 24 * 10) }],
    ...modifs,
  };
}
