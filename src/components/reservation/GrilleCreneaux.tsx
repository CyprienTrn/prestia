import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { Link } from "react-router";
import { cx } from "@/components/espace/EspaceUI";
import { useApparenceGrille } from "@/components/reservation/contexteGrille";
import { dateDepuisIso, versHeure } from "@/lib/exceptionsPlanningService";
import { couleurTexte } from "@/lib/fideliteService";
import {
  groupesCreneaux,
  limiteCreneaux,
  niveauJour,
  premierCreneau,
  presentationJours,
  presqueComplet,
  type GrilleSignature,
  type Variante,
} from "@/lib/grilleReservation";
import { libelleJourProche, lienReservation } from "@/lib/reservation";

export type JourCreneaux = { iso: string; creneaux: number[] };

const jourCourt = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
const jourLong = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });

/* ================================================================== */
/* Feuille de style                                                    */
/* ================================================================== */

/**
 * Variantes d'apparence, portées par des attributs data-* : la grille d'origine (réglages par défaut)
 * n'est touchée par aucune de ces règles.
 */
const FEUILLE = `
  /* Fonds du cadre (panneau ou section) */
  [data-grille-fond="teinte"] { background-color: var(--g-fond-teinte); border-color: var(--g-bord-teinte); box-shadow: none; }
  [data-grille-fond="transparent"] { background-color: transparent; border-color: transparent; box-shadow: none; }
  [data-grille-fond="sombre"] { background-color: #2A1A24; border-color: #2A1A24; color: #FBF7F4; }
  [data-grille-fond="sombre"] .text-ink { color: #FBF7F4; }
  [data-grille-fond="sombre"] .text-ink-muted { color: rgba(251, 247, 244, 0.68); }
  [data-grille-fond="sombre"] .border-line { border-color: rgba(251, 247, 244, 0.16); }
  [data-grille-fond="sombre"] .bg-raised { background-color: rgba(251, 247, 244, 0.07); }
  [data-grille-fond="sombre"] .bg-nude { background-color: rgba(251, 247, 244, 0.04); }
  [data-grille-fond="sombre"] .hover\\:bg-nude:hover { background-color: rgba(251, 247, 244, 0.12); }
  [data-grille-cadre] .g-lien { color: var(--g-couleur); }
  [data-grille-cadre] .g-point { background-color: var(--g-couleur); }
  [data-grille-fond="sombre"] .g-lien { color: var(--g-lien-sombre); }
  [data-grille-fond="sombre"] .g-point { background-color: var(--g-lien-sombre); }
  [data-grille-fond="transparent"] .g-tuile { background-color: transparent; }

  /* Formes */
  [data-grille][data-forme="pilule"] .g-tuile, [data-grille][data-forme="pilule"] .g-jour { border-radius: 999px; }
  [data-grille][data-forme="plein"] .g-tuile { background-color: var(--g-voile); border-color: transparent; }
  [data-grille][data-forme="texte"] .g-tuile { background-color: transparent; border-color: transparent; }
  [data-grille][data-forme="texte"] .g-creneau { text-decoration: underline; text-decoration-color: var(--g-souligne); text-underline-offset: 5px; text-decoration-thickness: 2px; }

  /* Survol des créneaux */
  [data-grille] .g-creneau { transition: transform 160ms ease, box-shadow 160ms ease, background-color 160ms ease, color 160ms ease, border-color 160ms ease; }
  [data-grille][data-survol="discret"] .g-creneau:hover { border-color: var(--g-couleur); }
  [data-grille][data-survol="souleve"] .g-creneau:hover { transform: translateY(-2px); border-color: var(--g-couleur); box-shadow: 0 10px 20px -10px rgba(42, 26, 36, 0.45); }
  [data-grille][data-survol="lueur"] .g-creneau:hover { border-color: var(--g-couleur); box-shadow: 0 0 0 4px var(--g-halo), 0 0 18px var(--g-halo); }
  [data-grille][data-survol="remplissage"] .g-creneau:hover { background-color: var(--g-couleur); border-color: var(--g-couleur); color: var(--g-sur-couleur); text-decoration-color: transparent; }

  /* Apparition des créneaux au changement de jour */
  [data-grille][data-apparition="fondu"] .g-creneaux { animation: g-fondu 360ms ease both; }
  [data-grille][data-apparition="cascade"] .g-item { animation: g-monte 380ms cubic-bezier(0.2, 0.7, 0.2, 1) both; animation-delay: calc(var(--g-rang, 0) * 32ms); }
  @keyframes g-fondu { from { opacity: 0; } to { opacity: 1; } }
  @keyframes g-monte { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }

  /* Créneau le plus proche */
  [data-grille] .g-creneau[data-plus-tot] { border-color: var(--g-couleur); animation: g-pouls 2.4s ease-out infinite; }
  @keyframes g-pouls { 0% { box-shadow: 0 0 0 0 var(--g-halo); } 70%, 100% { box-shadow: 0 0 0 8px transparent; } }

  /* Colonnes */
  [data-grille] .g-grille { display: grid; grid-template-columns: repeat(var(--g-col), minmax(0, 1fr)); }
  @media (min-width: 640px) { [data-grille][data-variante="section"] .g-grille { grid-template-columns: repeat(var(--g-col-sm), minmax(0, 1fr)); } }
  @media (min-width: 1024px) { [data-grille][data-variante="section"] .g-grille { grid-template-columns: repeat(var(--g-col-lg), minmax(0, 1fr)); } }

  @media (prefers-reduced-motion: reduce) {
    [data-grille] .g-creneaux, [data-grille] .g-item, [data-grille] .g-creneau { animation: none !important; transition: none !important; }
    [data-grille][data-survol="souleve"] .g-creneau:hover { transform: none; }
  }
`;

/* ================================================================== */
/* Cadre : porte le fond et les couleurs (panneau ou section)          */
/* ================================================================== */

/** Variables de couleur de la grille, calculées une fois. */
function variables(couleur: string): CSSProperties {
  return {
    "--g-couleur": couleur,
    "--g-sur-couleur": couleurTexte(couleur),
    "--g-voile": `${couleur}1F`,
    "--g-halo": `${couleur}40`,
    "--g-souligne": `${couleur}59`,
    "--g-fond-teinte": `${couleur}12`,
    "--g-bord-teinte": `${couleur}2E`,
    // Sur fond sombre, une couleur trop foncée pour les liens laisse place à un blanc cassé.
    "--g-lien-sombre": couleurTexte(couleur) === "#FFFFFF" ? "#F3D9E4" : couleur,
  } as CSSProperties;
}

/**
 * Conteneur de la grille : panneau de réservation (ordinateur) ou bloc de la section Disponibilités.
 * Avec le fond blanc d'origine, il ne change rien à l'affichage.
 */
export function CadreGrille({
  couleurAtelier,
  variante,
  className,
  style,
  children,
  ...reste
}: HTMLAttributes<HTMLDivElement> & { couleurAtelier: string; variante: Variante }) {
  const { grille, couleur } = useApparenceGrille();
  const fond = grille.fond;
  const enBloc = variante === "section" && (fond === "teinte" || fond === "sombre");
  return (
    <div
      {...reste}
      data-grille-cadre={variante}
      data-grille-fond={fond === "blanc" ? undefined : fond}
      className={cx(className, enBloc && "rounded-lg border p-4 sm:p-6 lg:p-8")}
      style={{ ...variables(couleur ?? couleurAtelier), ...style }}
    >
      <style>{FEUILLE}</style>
      {children}
    </div>
  );
}

/* ================================================================== */
/* Grille                                                              */
/* ================================================================== */

type Props = {
  slug: string;
  prestationId: string;
  /** Couleur de l'atelier, utilisée quand la page n'en définit pas d'autre pour la grille. */
  couleurAtelier: string;
  jours: JourCreneaux[];
  iso: string | null;
  onJour: (iso: string) => void;
  variante: Variante;
};

/**
 * Choix du jour et du créneau. « section » : bandeau défilant du téléphone (ou section pleine largeur) ;
 * « panneau » : grille compacte, dans le panneau de réservation sur ordinateur.
 * L'apparence suit les réglages de la page Signature, sinon celle d'origine.
 */
export function GrilleCreneaux({ slug, prestationId, couleurAtelier, jours: tousLesJours, iso: isoChoisi, onJour, variante }: Props) {
  const { grille, couleur: couleurPage } = useApparenceGrille();
  const couleur = couleurPage ?? couleurAtelier;
  const panneau = variante === "panneau";
  const jours = tousLesJours.slice(0, Number(grille.nbJours));
  const iso = isoChoisi && jours.some((j) => j.iso === isoChoisi && j.creneaux.length > 0) ? isoChoisi : (jours.find((j) => j.creneaux.length > 0)?.iso ?? null);
  const presentation = presentationJours(grille, variante);
  const plusTot = grille.plusTot ? premierCreneau(jours) : null;
  const colonnes = Number(grille.colonnes);
  // Dans un bloc coloré (section teintée ou sombre), le bandeau des jours reste dans le bloc.
  const enBloc = variante === "section" && (grille.fond === "teinte" || grille.fond === "sombre");

  const racine = {
    "data-grille": "",
    "data-variante": variante,
    "data-forme": grille.forme,
    "data-survol": grille.survol,
    "data-apparition": grille.apparition,
    style: {
      "--g-col": colonnes,
      "--g-col-sm": colonnes + 1,
      "--g-col-lg": Math.min(8, colonnes * 2),
    } as CSSProperties,
  };

  if (!iso) {
    return (
      <div {...racine}>
        <div className={cx("text-center", panneau ? "rounded-md bg-nude px-4 py-4" : "rounded-md border border-dashed border-line bg-raised px-4 py-6")}>
          <p className={cx("text-ink-muted", panneau && "text-small")}>
            {grille.nbJours === "7" ? "Aucun créneau libre dans les sept prochains jours." : "Aucun créneau libre dans les deux prochaines semaines."}
          </p>
          <Link
            to={lienReservation(slug, prestationId)}
            className="g-lien mt-2 inline-block text-small font-semibold underline-offset-2 hover:underline"
          >
            Voir les dates suivantes
          </Link>
        </div>
        <Message grille={grille} />
      </div>
    );
  }

  const tuileCreneau = (jourIso: string, minutes: number, rang: number, compacte: boolean) => {
    const debut = dateDepuisIso(jourIso, versHeure(minutes));
    const leplusTot = plusTot?.iso === jourIso && plusTot.minutes === minutes;
    return (
      <li key={minutes} className="g-item relative" style={{ "--g-rang": Math.min(rang, 16) } as CSSProperties}>
        {leplusTot && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-2 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full px-1.5 text-[10px] font-semibold leading-4"
            style={{ backgroundColor: couleur, color: couleurTexte(couleur) }}
          >
            Au plus tôt
          </span>
        )}
        <Link
          to={lienReservation(slug, prestationId, debut)}
          aria-label={`Réserver ${jourLong.format(debut)} à ${versHeure(minutes)}${leplusTot ? ", le créneau le plus proche" : ""}`}
          data-plus-tot={leplusTot ? "" : undefined}
          className={cx(
            "g-tuile g-creneau flex items-center justify-center rounded-md border border-line bg-raised font-semibold tabular-nums text-ink",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--g-couleur)]",
            compacte ? "h-10 text-small" : "h-12",
          )}
        >
          {versHeure(minutes)}
        </Link>
      </li>
    );
  };

  const lienTous = (
    <Link
      to={lienReservation(slug, prestationId)}
      className="g-lien inline-block text-small font-semibold underline-offset-2 hover:underline"
    >
      Voir tous les créneaux
    </Link>
  );

  /* ---------- Liste : un jour libre par ligne ---------- */
  if (presentation === "liste") {
    const libres = jours.filter((j) => j.creneaux.length > 0).slice(0, panneau ? 4 : 7);
    const parJour = grille.nombre === "auto" ? colonnes : limiteCreneaux(grille, variante);
    return (
      <div {...racine}>
        <ul aria-label="Jours disponibles" className={cx("g-creneaux", panneau ? "space-y-4" : "space-y-5")}>
          {libres.map((jour) => {
            const montres = jour.creneaux.slice(0, parJour);
            const autres = jour.creneaux.length - montres.length;
            return (
              <li key={jour.iso} className={cx(!panneau && "lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:items-start lg:gap-6")}>
                <div className={cx("flex items-baseline justify-between gap-2", !panneau && "lg:block")}>
                  <p className={cx("font-semibold text-ink", panneau && "text-small")}>{libelleJourProche(jour.iso)}</p>
                  {grille.dernieresPlaces && presqueComplet(jour.creneaux.length) ? (
                    <DernieresPlaces nombre={jour.creneaux.length} />
                  ) : (
                    <p className="text-small text-ink-muted tabular-nums">
                      {jour.creneaux.length} créneau{jour.creneaux.length > 1 ? "x" : ""}
                    </p>
                  )}
                </div>
                <ul className={cx("g-grille mt-2 gap-2", plusTot?.iso === jour.iso && "pt-1", !panneau && "lg:mt-0")}>
                  {montres.map((minutes, i) => tuileCreneau(jour.iso, minutes, i, panneau))}
                </ul>
                {autres > 0 && (
                  <p className="mt-1.5 text-small text-ink-muted">
                    et {autres} autre{autres > 1 ? "s" : ""} ce jour-là
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        <div className={cx(panneau ? "mt-4" : "mt-5")}>{lienTous}</div>
        <Message grille={grille} />
      </div>
    );
  }

  /* ---------- Bandeau ou semaine : choix du jour, puis ses créneaux ---------- */
  const enSemaine = presentation === "semaine";
  const creneaux = jours.find((j) => j.iso === iso)?.creneaux ?? [];
  const limite = limiteCreneaux(grille, variante);
  let rang = 0;

  return (
    <div {...racine}>
      <div
        role="group"
        aria-label="Choisir un jour"
        className={enSemaine ? "grid grid-cols-7 gap-1" : cx("flex snap-x gap-1.5 overflow-x-auto pb-1", !panneau && !enBloc && "-mx-4 scroll-px-4 px-4 lg:mx-0 lg:px-0")}
      >
        {jours.map((jour) => {
          const date = dateDepuisIso(jour.iso);
          const libre = jour.creneaux.length > 0;
          const actif = jour.iso === iso;
          return (
            <button
              key={jour.iso}
              type="button"
              disabled={!libre}
              aria-pressed={actif}
              aria-label={`${jourLong.format(date)}${libre ? `, ${jour.creneaux.length} créneaux` : ", complet ou fermé"}`}
              onClick={() => onJour(jour.iso)}
              className={cx(
                "g-jour flex flex-col items-center justify-center rounded-md transition-colors",
                enSemaine ? (panneau ? (grille.remplissage ? "h-14" : "h-12") : "h-16") : "h-16 w-[52px] flex-none snap-start",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--g-couleur)] focus-visible:ring-offset-1",
                actif ? "" : libre ? "g-tuile border border-line bg-raised text-ink hover:bg-nude" : "bg-nude text-ink-muted",
              )}
              style={actif ? { backgroundColor: couleur, color: couleurTexte(couleur) } : undefined}
            >
              <span className={cx(panneau && enSemaine ? "text-[11px] leading-3" : "text-[12px] leading-4", !actif && libre && "text-ink-muted")}>
                {jourCourt.format(date)}
              </span>
              <span className={cx("font-semibold tabular-nums", panneau && enSemaine && "text-small", !libre && "line-through")}>{date.getDate()}</span>
              {grille.remplissage && libre && <Points niveau={niveauJour(jour.creneaux.length)} actif={actif} />}
            </button>
          );
        })}
      </div>

      <div className={cx(panneau ? "mt-4 space-y-3" : "mt-5 space-y-5")}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className={cx("font-semibold text-ink", panneau && "text-small")}>{libelleJourProche(iso)}</p>
          {grille.dernieresPlaces && presqueComplet(creneaux.length) && <DernieresPlaces nombre={creneaux.length} />}
        </div>
        <div key={`${iso}-${grille.apparition}`} className={cx("g-creneaux", panneau ? "space-y-3" : "space-y-5")}>
          {groupesCreneaux(creneaux, grille.regroupement).map((groupe) => {
            const liste = groupe.liste.slice(0, limite);
            const avecBadge = plusTot?.iso === iso && liste.includes(plusTot.minutes);
            return (
              <div key={groupe.titre ?? "tous"}>
                {groupe.titre && <p className="text-label text-ink-muted">{groupe.titre}</p>}
                <ul className={cx("g-grille gap-2", groupe.titre && "mt-2", avecBadge && "pt-1.5")}>
                  {liste.map((minutes) => tuileCreneau(iso, minutes, rang++, panneau))}
                </ul>
              </div>
            );
          })}
        </div>
        {lienTous}
        <Message grille={grille} />
      </div>
    </div>
  );
}

/** Points sous un jour : un à trois selon le nombre de créneaux restants. */
function Points({ niveau, actif }: { niveau: number; actif: boolean }) {
  return (
    <span aria-hidden="true" data-niveau={niveau} className="mt-1 flex gap-0.5">
      {[1, 2, 3].map((n) => (
        <span
          key={n}
          className={cx("size-1 rounded-full", !actif && "g-point")}
          style={{ backgroundColor: actif ? "currentColor" : undefined, opacity: n <= niveau ? (actif ? 0.9 : 1) : actif ? 0.3 : 0.2 }}
        />
      ))}
    </span>
  );
}

function DernieresPlaces({ nombre }: { nombre: number }) {
  return (
    <p className="g-lien flex items-center gap-1.5 text-small font-semibold">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {nombre === 1 ? "Plus qu'un créneau" : `Plus que ${nombre} créneaux`}
    </p>
  );
}

function Message({ grille }: { grille: GrilleSignature }): ReactNode {
  const texte = grille.message.trim();
  if (!texte) return null;
  return <p className="mt-3 whitespace-pre-line text-small text-ink-muted">{texte}</p>;
}
