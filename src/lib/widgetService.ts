import { supabase } from "@/lib/supabase";
import {
  erreurReservation,
  parametresReservation,
  rendezVousConfirme,
  type DemandeReservation,
  type RendezVousConfirme,
} from "@/lib/reservationService";
import { lireConfigWidget, type ConfigWidget } from "@/lib/widget";

/** Widget de réservation : lecture publique, réservation, réglages de l'espace pro. */

export class ErreurWidget extends Error {}

const MESSAGES: Record<string, string> = {
  domaine_invalide: "Un des sites n'est pas une adresse valide (exemple : atelier-lea.fr).",
  trop_de_domaines: "20 sites au plus.",
  reglages_invalides: "Ces réglages n'ont pas pu être enregistrés.",
  pro_introuvable: "Votre fiche professionnelle est introuvable.",
  widget_introuvable: "Enregistrez d'abord votre widget.",
};

function erreur(e: { message: string; code?: string; details?: string | null }) {
  const cle = Object.keys(MESSAGES).find((c) => e.message.includes(c));
  if (cle === "domaine_invalide" && e.details) return new ErreurWidget(`« ${e.details.trim()} » n'est pas une adresse de site valide (exemple : atelier-lea.fr).`);
  if (cle) return new ErreurWidget(MESSAGES[cle]);
  if (e.code === "PGRST202" || /could not find the function/i.test(e.message)) {
    return new ErreurWidget("Le widget n'est pas encore installé : exécutez la migration du widget.");
  }
  return new ErreurWidget("La connexion a échoué. Vérifiez votre réseau puis réessayez.");
}

/* ------------------------------------------------------------------ */
/* Côté site d'accueil                                                 */
/* ------------------------------------------------------------------ */

export type WidgetPublic = { slug: string; actif: boolean; reglages: unknown; domaines: string[]; signature: boolean };

export const cleWidgetPublic = (cle: string) => ["widget-public", cle.toLowerCase()] as const;

/** null : clé inconnue (code d'un ancien widget, ou mal recopié). */
export async function widgetPublic(cle: string): Promise<WidgetPublic | null> {
  const { data, error } = await supabase.rpc("widget_public", { p_cle: cle });
  if (error) throw erreur(error);
  if (!data) return null;
  const v = data as Record<string, unknown>;
  return {
    slug: String(v.slug ?? ""),
    actif: v.actif !== false,
    reglages: v.reglages ?? {},
    domaines: Array.isArray(v.domaines) ? v.domaines.filter((d): d is string => typeof d === "string") : [],
    signature: v.signature === true,
  };
}

/** Réservation par le widget : mêmes vérifications que la page publique, rendez-vous marqué « widget ». */
export async function reserverParWidget(cle: string, site: string | null, d: DemandeReservation): Promise<RendezVousConfirme> {
  const { data, error } = await supabase.rpc("widget_reserver", { p_cle: cle, p_site: site, ...parametresReservation(d) });
  if (error) throw erreurReservation(error);
  return rendezVousConfirme(data);
}

/* ------------------------------------------------------------------ */
/* Espace pro                                                          */
/* ------------------------------------------------------------------ */

export type SuiviWidget = {
  jours30: number;
  total: number;
  montant30: number;
  derniere: string | null;
  sites: Array<{ site: string; reservations: number }>;
};

export type MonWidget = {
  cle: string;
  actif: boolean;
  config: ConfigWidget;
  domaines: string[];
  majLe: string | null;
  suivi: SuiviWidget;
};

export const CLE_MON_WIDGET = ["mon-widget"] as const;

export async function monWidget(teinteAtelier?: string | null): Promise<MonWidget> {
  const { data, error } = await supabase.rpc("mon_widget");
  if (error) throw erreur(error);
  const v = (data ?? {}) as Record<string, unknown>;
  const s = (v.suivi ?? {}) as Record<string, unknown>;
  return {
    cle: String(v.cle ?? ""),
    actif: v.actif !== false,
    config: lireConfigWidget(v.reglages, teinteAtelier),
    domaines: Array.isArray(v.domaines) ? v.domaines.filter((d): d is string => typeof d === "string") : [],
    majLe: typeof v.maj_at === "string" ? v.maj_at : null,
    suivi: {
      jours30: Number(s.jours30 ?? 0),
      total: Number(s.total ?? 0),
      montant30: Number(s.montant30 ?? 0),
      derniere: typeof s.derniere === "string" ? s.derniere : null,
      sites: Array.isArray(s.sites)
        ? (s.sites as Array<Record<string, unknown>>).map((x) => ({ site: String(x.site ?? ""), reservations: Number(x.reservations ?? 0) }))
        : [],
    },
  };
}

/** Enregistre ; renvoie les sites tels que la base les a nettoyés. */
export async function enregistrerWidget(config: ConfigWidget, domaines: string[], actif: boolean): Promise<string[]> {
  const { data, error } = await supabase.rpc("widget_enregistrer", { p_reglages: config, p_domaines: domaines, p_actif: actif });
  if (error) throw erreur(error);
  const v = (data ?? {}) as Record<string, unknown>;
  return Array.isArray(v.domaines) ? v.domaines.filter((d): d is string => typeof d === "string") : domaines;
}

export async function nouvelleCleWidget(): Promise<string> {
  const { data, error } = await supabase.rpc("widget_nouvelle_cle");
  if (error) throw erreur(error);
  return String(data);
}

/** Adresse de l'application (celle qui sert widget.js et /widget/…). */
export const origineApplication = () =>
  (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/+$/, "") || (typeof window !== "undefined" ? window.location.origin : "");
