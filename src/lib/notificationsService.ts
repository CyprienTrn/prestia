import { supabase } from "@/lib/supabase";

/* ================================================================== */
/* Types et catalogue                                                  */
/* ================================================================== */

/** important : pastille sur la cloche · discret : dans la liste sans pastille · off : rien n'est créé. */
export type NiveauNotification = "important" | "discret" | "off";

export type CategorieNotification = "agenda" | "changement" | "message" | "fidelite";

export type TypeNotification =
  | "pro_reservation"
  | "pro_annulation"
  | "pro_message"
  | "pro_bon"
  | "pro_resume"
  | "client_confirmation"
  | "client_rappel"
  | "client_changement"
  | "client_message"
  | "client_fidelite_points"
  | "client_fidelite_recompense";

type EntreeCatalogue = {
  type: TypeNotification;
  role: "pro" | "client";
  titre: string;
  description: string;
  defaut: Exclude<NiveauNotification, "off">;
  categorie: CategorieNotification;
};

/** Même niveaux par défaut que la fonction SQL notif_niveau_defaut. */
export const CATALOGUE: EntreeCatalogue[] = [
  { type: "pro_reservation", role: "pro", titre: "Nouvelles réservations", description: "Un client réserve en ligne.", defaut: "important", categorie: "agenda" },
  { type: "pro_annulation", role: "pro", titre: "Annulations et changements", description: "Un client annule ou déplace son rendez-vous.", defaut: "important", categorie: "changement" },
  { type: "pro_bon", role: "pro", titre: "Récompenses activées", description: "Un client active une récompense de fidélité à utiliser chez vous.", defaut: "important", categorie: "fidelite" },
  { type: "pro_message", role: "pro", titre: "Nouveaux messages", description: "Les messages ont déjà leur propre compteur.", defaut: "discret", categorie: "message" },
  { type: "pro_resume", role: "pro", titre: "Résumé de la journée", description: "Le nombre de rendez-vous du jour, à votre première visite.", defaut: "discret", categorie: "agenda" },
  { type: "client_confirmation", role: "client", titre: "Confirmations de rendez-vous", description: "Juste après chaque réservation.", defaut: "important", categorie: "agenda" },
  { type: "client_rappel", role: "client", titre: "Rappels", description: "La veille de chaque rendez-vous.", defaut: "important", categorie: "agenda" },
  { type: "client_changement", role: "client", titre: "Rendez-vous déplacés ou annulés", description: "Quand le professionnel modifie votre rendez-vous.", defaut: "important", categorie: "changement" },
  { type: "client_fidelite_recompense", role: "client", titre: "Récompenses disponibles", description: "Votre carte de fidélité débloque une récompense.", defaut: "important", categorie: "fidelite" },
  { type: "client_fidelite_points", role: "client", titre: "Points gagnés", description: "Après chaque visite créditée sur votre carte.", defaut: "discret", categorie: "fidelite" },
  { type: "client_message", role: "client", titre: "Nouveaux messages", description: "Les messages ont déjà leur propre compteur.", defaut: "discret", categorie: "message" },
];

export const categorieDe = (type: string): CategorieNotification =>
  CATALOGUE.find((c) => c.type === type)?.categorie ?? "agenda";

export type Notification = {
  id: string;
  type: string;
  niveau: "important" | "discret";
  titre: string;
  corps: string;
  lien: string | null;
  nombre: number;
  lu: boolean;
  createdAt: string;
  majAt: string;
};

export type Preferences = Partial<Record<TypeNotification, NiveauNotification>>;

/* ================================================================== */
/* Appels                                                              */
/* ================================================================== */

type Brut = Record<string, unknown>;

function erreur(e: { message: string; code?: string }) {
  if (e.code === "42883" || e.code === "PGRST202" || /mes_notifications|notifications/.test(e.message)) {
    return new Error("La base n'est pas encore prête : exécutez la migration des notifications.");
  }
  return new Error("La connexion a échoué. Vérifiez votre réseau puis réessayez.");
}

const versNotification = (l: Brut): Notification => ({
  id: String(l.id),
  type: String(l.type),
  niveau: l.niveau === "discret" ? "discret" : "important",
  titre: String(l.titre ?? ""),
  corps: String(l.corps ?? ""),
  lien: (l.lien as string | null) ?? null,
  nombre: Number(l.nombre ?? 1),
  lu: !!l.lu_at,
  createdAt: String(l.created_at),
  majAt: String(l.maj_at ?? l.created_at),
});

/** Liste (60 au plus). Crée au passage les rappels et le résumé du jour s'ils sont dus. */
export async function mesNotifications(): Promise<Notification[]> {
  const { data, error } = await supabase.rpc("mes_notifications");
  if (error) throw erreur(error);
  return ((data ?? []) as Brut[]).map(versNotification);
}

/** Sans identifiants : tout est marqué comme lu. */
export async function marquerLues(ids?: string[]) {
  const { error } = await supabase.rpc("notifications_marquer_lues", { p_ids: ids ?? null });
  if (error) throw erreur(error);
}

export async function masquerNotification(id: string) {
  const { error } = await supabase.rpc("notification_masquer", { p_id: id });
  if (error) throw erreur(error);
}

export async function getPreferences(userId: string): Promise<Preferences> {
  const { data, error } = await supabase.from("notification_preferences").select("reglages").eq("user_id", userId).maybeSingle();
  if (error) throw erreur(error);
  return ((data as { reglages?: Preferences } | null)?.reglages ?? {}) as Preferences;
}

export async function enregistrerPreferences(userId: string, reglages: Preferences) {
  const { error } = await supabase
    .from("notification_preferences")
    .upsert({ user_id: userId, reglages, updated_at: new Date().toISOString() });
  if (error) throw erreur(error);
}

/* ================================================================== */
/* Affichage                                                           */
/* ================================================================== */

const heure = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
const jourCourt = new Intl.DateTimeFormat("fr-FR", { weekday: "long" });
const date = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });

/** « À l'instant », « il y a 5 min », « il y a 2 h », « hier à 18:40 », « lundi », « 12 nov. ». */
export function quand(iso: string, maintenant = new Date()) {
  const d = new Date(iso);
  const minutes = Math.round((maintenant.getTime() - d.getTime()) / 60_000);
  if (minutes < 1) return "À l'instant";
  if (minutes < 60) return `Il y a ${minutes} min`;
  if (minutes < 6 * 60) return `Il y a ${Math.round(minutes / 60)} h`;
  const jour = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ecart = Math.round((jour(maintenant) - jour(d)) / 86_400_000);
  if (ecart === 0) return `Aujourd'hui à ${heure.format(d)}`;
  if (ecart === 1) return `Hier à ${heure.format(d)}`;
  if (ecart < 7) return jourCourt.format(d).replace(/^./, (c) => c.toUpperCase());
  return date.format(d);
}
