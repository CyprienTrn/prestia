import { useEffect, useMemo, type CSSProperties, type ReactNode } from "react";
import { cx } from "@/components/espace/EspaceUI";
import { TitresSections, type TitrePersonnalise } from "@/components/signature/contexte";
import { IconeEngagementSvg } from "@/components/signature/icones";
import type { PagePublique, RealisationPublique } from "@/lib/pagePubliqueService";
import {
  OPTIONS_ENTETE,
  accentDe,
  arrondisDe,
  fondDe,
  formeBoutonsDe,
  largeurDe,
  policeDe,
  policeTexteDe,
  titreSection,
  urlPolice,
  urlPoliceTexte,
  urlSure,
  type ConfigSignature,
  type DispositionEntete,
  type FormePhoto,
  type Section,
  type SectionDe,
  type StyleSignature,
  type TypeNatif,
} from "@/lib/pageSignature";

/** Sections existantes de la page publique, déjà construites (avec leur état : prestation choisie, créneaux…). */
export type SectionsNatives = Record<TypeNatif, ReactNode | null>;

type Props = {
  page: PagePublique;
  config: ConfigSignature;
  natives: SectionsNatives;
  /** Panneau de réservation (ordinateur), affiché à côté des prestations. */
  reservation: ReactNode;
  /** Barre du haut (ordinateur) : reçoit la liste des sections pour sa navigation. */
  barre: (sections: Array<{ id: string; libelle: string }>, fond: string) => ReactNode;
  /** Éléments posés avant (bandeau du propriétaire) et après (barre mobile, visionneuse). */
  avant?: ReactNode;
  apres?: ReactNode;
  prochaineDispo: string | null;
  onOuvrirPhoto: (index: number) => void;
  pied: ReactNode;
};

/** Ancre d'une section dans la page (les sections existantes gardent leur ancre habituelle). */
export const ancreSection = (section: Section) =>
  section.type === "prestations" || section.type === "disponibilites" || section.type === "realisations" || section.type === "infos" || section.type === "fidelite"
    ? section.type
    : `section-${section.id}`;

/** Charge une police Google une seule fois par page. */
function usePolice(url: string | null) {
  useEffect(() => {
    if (!url || document.querySelector(`link[data-police="${url}"]`)) return;
    const lien = document.createElement("link");
    lien.rel = "stylesheet";
    lien.href = url;
    lien.dataset.police = url;
    document.head.appendChild(lien);
  }, [url]);
}

function photoDe(page: PagePublique, id: string | null): RealisationPublique | null {
  if (id) {
    const choisie = page.realisations.find((r) => r.id === id);
    if (choisie) return choisie;
  }
  return page.realisations.find((r) => r.aLaUne) ?? page.realisations[0] ?? null;
}

/** Réalisations à la une d'abord, puis les autres. */
const photosParOrdre = (page: PagePublique) => page.realisations.filter((r) => r.aLaUne).concat(page.realisations.filter((r) => !r.aLaUne));

/** Feuille de style de l'ambiance : elle s'applique aussi aux sections existantes de la page. */
const FEUILLE = `
  [data-signature] { font-family: var(--sig-police-texte); }
  [data-signature] .font-sans { font-family: var(--sig-police-texte); }
  [data-signature] .font-display { font-family: var(--sig-police); }
  [data-signature] .bg-surface { background-color: var(--sig-fond); }
  [data-signature] .rounded-md { border-radius: var(--sig-rayon); }
  [data-signature] .rounded-lg { border-radius: var(--sig-rayon-grand); }
  @media (min-width: 640px) { [data-signature] .sm\\:rounded-lg { border-radius: var(--sig-rayon-grand); } }
  @media (min-width: 1024px) { [data-signature] .lg\\:rounded-lg { border-radius: var(--sig-rayon-grand); } }
  [data-signature] .sig-bouton { border-radius: var(--sig-rayon-bouton); }
  [data-signature][data-ombres="aucune"] .shadow-card { box-shadow: none; }
  [data-signature][data-ombres="marquees"] .shadow-card { box-shadow: 0 22px 44px -20px rgba(42, 26, 36, 0.38); }
  [data-signature][data-titres-couleur] .sig-titre { color: var(--teinte); }
  [data-signature][data-titres="centre"] .sig-titre-bloc { text-align: center; }
  [data-signature][data-titres="centre"] .sig-titre-bloc > p { margin-left: auto; margin-right: auto; max-width: 42rem; }
  [data-signature][data-titres="souligne"] .sig-titre::after {
    content: ""; display: block; width: 56px; height: 3px; border-radius: 3px; background: var(--accent); margin-top: 0.4em;
  }
  [data-signature][data-titres="souligne"] .sig-centre .sig-titre::after,
  [data-signature][data-titres="centre"] .sig-titre::after { margin-left: auto; margin-right: auto; }
  [data-signature][data-titres="numerote"] { counter-reset: sig-titre; }
  [data-signature][data-titres="numerote"] .sig-titre::before {
    counter-increment: sig-titre; content: counter(sig-titre, decimal-leading-zero); display: block; margin-bottom: 0.55em;
    font-family: var(--sig-police-texte); font-size: 13px; line-height: 1; font-weight: 600; letter-spacing: 0.2em; color: var(--accent);
  }
`;

/**
 * Page publique Signature : mêmes informations et même réservation que la page simple,
 * dans l'ordre, l'ambiance et avec les textes choisis par le pro.
 */
export function PageSignature({ page, config, natives, reservation, barre, avant, apres, prochaineDispo, onOuvrirPhoto, pied }: Props) {
  const { style, annonce } = config;
  const fond = fondDe(style.fond);
  usePolice(urlPolice(style.police));
  usePolice(urlPoliceTexte(style.policeTexte));

  // Les sections existantes (prestations, créneaux…) prennent les titres choisis.
  const titres = useMemo(() => {
    const t: Record<string, TitrePersonnalise> = {};
    for (const s of config.sections) t[s.type] = { titre: s.titre.trim() || undefined, sousTitre: s.sousTitre.trim() || undefined };
    return t;
  }, [config.sections]);

  // Une section sans contenu (pas de réalisations, programme de fidélité inactif…) n'est pas affichée.
  const visibles = config.sections.filter((s) => s.visible && (s.type in natives ? natives[s.type as TypeNatif] !== null : true));
  const navigation = visibles
    .filter((s) => s.type !== "disponibilites" && s.type !== "fidelite" && s.type !== "appel")
    .slice(0, 3)
    .map((s) => ({ id: ancreSection(s), libelle: titreSection(s) || "Section" }));
  const cibleSecondaire = visibles.find((s) => s.id === config.entete.boutonSecondaire.cible);
  // Grille en section pleine largeur : seulement si la section Disponibilités est affichée, sinon panneau.
  const grilleEnSection = config.grille.emplacement === "section" && visibles.some((s) => s.type === "disponibilites");

  const variables = {
    "--teinte": style.teinte,
    "--voile": `${style.teinte}1A`,
    "--accent": accentDe(style),
    "--sig-fond": fond.couleur,
    "--sig-fond-alterne": fond.alterne,
    "--sig-police": policeDe(style.police).famille,
    "--sig-police-texte": policeTexteDe(style.policeTexte).famille,
    "--sig-rayon": arrondisDe(style.arrondis).rayon,
    "--sig-rayon-grand": arrondisDe(style.arrondis).grand,
    "--sig-rayon-bouton": formeBoutonsDe(style.formeBoutons).rayon,
    "--sig-largeur": `${largeurDe(style.largeur).pixels}px`,
  } as CSSProperties;

  const espacement = style.densite === "compacte" ? "py-8 lg:py-12" : "py-12 lg:py-20";

  return (
    <TitresSections.Provider value={titres}>
      <div
        data-signature={style.arrondis}
        data-titres={style.styleTitres}
        data-titres-couleur={style.titresEnCouleur ? "" : undefined}
        data-ombres={style.ombres}
        className="min-h-dvh text-body text-ink"
        style={{ ...variables, backgroundColor: fond.couleur }}
      >
        <style>{FEUILLE}</style>
        {avant}
        {annonce.active && annonce.texte.trim() && <Annonce texte={annonce.texte} ton={annonce.style} />}
        {barre(navigation, `${fond.couleur}EB`)}

        <main className="pb-36 lg:pb-0">
          <Entete
            page={page}
            config={config}
            prochaineDispo={prochaineDispo}
            onOuvrirPhoto={onOuvrirPhoto}
            ancreSecondaire={cibleSecondaire ? ancreSection(cibleSecondaire) : null}
          />

          {visibles.map((section, index) => (
            <div
              key={section.id}
              data-section={section.type}
              // Sur ordinateur, les créneaux s'affichent dans le panneau à côté des prestations.
              className={cx(section.type === "disponibilites" && !grilleEnSection && "lg:hidden")}
              style={fondSection(section, index, style)}
            >
              {index > 0 && <Separateur type={style.separateurs} />}
              <div className={cx("mx-auto max-w-[var(--sig-largeur)] px-4 empty:hidden lg:px-8", espacement)}>
                <ContenuSection
                  section={section}
                  page={page}
                  natives={natives}
                  reservation={reservation}
                  placement={grilleEnSection ? null : { cote: config.grille.cote, fixe: config.grille.fixe }}
                  onOuvrirPhoto={onOuvrirPhoto}
                />
              </div>
            </div>
          ))}

          <div className="mx-auto max-w-[var(--sig-largeur)] px-4 lg:px-8">{pied}</div>
        </main>
        {apres}
      </div>
    </TitresSections.Provider>
  );
}

/** Fond d'une section : son choix, sinon l'alternance de la page. */
function fondSection(section: Section, index: number, style: StyleSignature): CSSProperties | undefined {
  const fond = fondDe(style.fond);
  switch (section.fond) {
    case "page":
      return undefined;
    case "soutenu":
      return { backgroundColor: fond.alterne };
    case "blanc":
      return { backgroundColor: "#FFFFFF" };
    case "teinte":
      return { backgroundColor: fond.couleur, backgroundImage: "linear-gradient(var(--voile), var(--voile))" };
    default:
      return style.fondAlterne && index % 2 === 0 ? { backgroundColor: fond.alterne } : undefined;
  }
}

function Separateur({ type }: { type: StyleSignature["separateurs"] }) {
  if (type === "aucun") return null;
  return (
    <div aria-hidden="true" data-separateur={type} className="mx-auto max-w-[var(--sig-largeur)] px-4 lg:px-8">
      {type === "ligne" ? (
        <div className="h-px bg-line" />
      ) : (
        <div className="flex items-center justify-center gap-3 pt-6 text-[color:var(--accent)]">
          <span className="h-px w-12 bg-current opacity-40" />
          <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
            <path d="M7 0 8.6 5.4 14 7 8.6 8.6 7 14 5.4 8.6 0 7 5.4 5.4Z" />
          </svg>
          <span className="h-px w-12 bg-current opacity-40" />
        </div>
      )}
    </div>
  );
}

/* ================================================================== */
/* Bandeau d'annonce                                                   */
/* ================================================================== */

function Annonce({ texte, ton }: { texte: string; ton: ConfigSignature["annonce"]["style"] }) {
  const classes = {
    teinte: "bg-[color:var(--teinte)] text-white",
    sombre: "bg-ink text-raised",
    doux: "bg-[color:var(--voile)] text-ink",
  }[ton];
  return (
    <div role="note" aria-label="Annonce" className={cx("px-4 py-2.5 text-center text-small font-semibold", classes)}>
      {texte}
    </div>
  );
}

/* ================================================================== */
/* En-têtes                                                            */
/* ================================================================== */

const TAILLES_TITRE = {
  s: "text-[34px] sm:text-[42px] lg:text-[52px]",
  m: "text-[40px] sm:text-[52px] lg:text-[64px]",
  l: "text-[44px] sm:text-[62px] lg:text-[84px]",
  xl: "text-[48px] sm:text-[74px] lg:text-[108px]",
} as const;

/** Hauteur des en-têtes à grande photo : texte sur la photo, ou photo à côté (moitié-moitié, carte). */
const HAUTEURS = {
  surPhoto: { compacte: "min-h-[380px] lg:min-h-[440px]", normale: "min-h-[520px] lg:min-h-[620px]", ecran: "min-h-[85svh]" },
  aCote: { compacte: "lg:min-h-[460px]", normale: "lg:min-h-[640px]", ecran: "lg:min-h-[85svh]" },
} as const;

const VOILES = {
  leger: "from-black/50 via-black/15 to-transparent",
  moyen: "from-black/70 via-black/35 to-black/10",
  fort: "from-black/80 via-black/60 to-black/40",
} as const;

/** Classes d'une photo selon sa forme (rectangle arrondi, arche, cercle). */
function formePhoto(forme: FormePhoto) {
  if (forme === "cercle") return { classe: "aspect-square rounded-full", style: undefined };
  if (forme === "arche") return { classe: "aspect-[4/5]", style: { borderRadius: "999px 999px var(--sig-rayon-grand) var(--sig-rayon-grand)" } };
  return { classe: "aspect-[4/5] rounded-lg", style: undefined };
}

/** Les dispositions qui ont besoin d'une photo passent en épuré quand le portfolio est vide. */
function dispositionAffichee(disposition: DispositionEntete, photo: RealisationPublique | null, nbPhotos: number): DispositionEntete {
  if (!photo && ["couverture", "scindee", "carte", "magazine"].includes(disposition)) return "epuree";
  if (disposition === "mosaique" && nbPhotos < 2) return "vitrine";
  return disposition;
}

function Entete({
  page,
  config,
  prochaineDispo,
  onOuvrirPhoto,
  ancreSecondaire,
}: {
  page: PagePublique;
  config: ConfigSignature;
  prochaineDispo: string | null;
  onOuvrirPhoto: (index: number) => void;
  ancreSecondaire: string | null;
}) {
  const { entete } = config;
  const titre = entete.titre.trim() || page.nomAtelier;
  const accroche = entete.accroche.trim() || page.description;
  const lieu = [page.quartier, page.ville].filter(Boolean).join(", ");
  const surtitre = entete.surtitre.trim() || ["Prothésiste ongulaire", lieu].filter(Boolean).join(" · ");
  const photo = photoDe(page, entete.photoId);
  const photos = photosParOrdre(page);
  const disposition = dispositionAffichee(entete.disposition, photo, photos.length);
  const options = OPTIONS_ENTETE[disposition];
  const centre = disposition === "centree" || disposition === "portrait" || (options.alignement && entete.alignement === "centre");
  // Texte posé directement sur la photo.
  const surPhoto = disposition === "couverture";
  const photoAGauche = options.cote && entete.cotePhoto === "gauche";

  const agrandir = (r: RealisationPublique, className: string, style?: CSSProperties, image = r.url) => (
    <button
      key={r.id}
      type="button"
      onClick={() => onOuvrirPhoto(page.realisations.indexOf(r))}
      aria-label={`Agrandir : ${r.legende || `réalisation de ${page.nomAtelier}`}`}
      className={cx("overflow-hidden", className)}
      style={{ backgroundColor: r.couleur, ...style }}
    >
      <img src={image} alt="" className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]" />
    </button>
  );

  const textes = (
    <>
      <p className={cx("text-label font-semibold uppercase tracking-[0.18em]", surPhoto ? "text-white/85" : "text-[color:var(--accent)]")}>
        {disposition === "magazine" ? (
          <span className="flex items-center gap-3">
            <span aria-hidden="true" className="h-px w-10 bg-current" />
            {surtitre}
          </span>
        ) : (
          surtitre
        )}
      </p>
      <h1 className={cx("mt-3 font-display leading-[1.04] tracking-[-0.01em]", TAILLES_TITRE[entete.tailleTitre])}>{titre}</h1>
      {accroche && (
        <p
          className={cx(
            "mt-4 whitespace-pre-line text-body-lg",
            surPhoto ? "text-white/90" : "text-ink-muted",
            centre ? "mx-auto max-w-2xl" : "max-w-xl",
          )}
        >
          {accroche}
        </p>
      )}
      {entete.afficherSpecialites && page.specialites.length > 0 && (
        <ul className={cx("mt-5 flex flex-wrap gap-2", centre && "justify-center")} aria-label="Spécialités">
          {page.specialites.map((s) => (
            <li
              key={s}
              className={cx("rounded-full px-3 py-1 text-small", surPhoto ? "bg-white/15 text-white backdrop-blur" : "border border-line bg-raised text-ink")}
            >
              {s}
            </li>
          ))}
        </ul>
      )}
      <div className={cx("mt-7 flex flex-wrap items-center gap-x-4 gap-y-3", centre && "justify-center")}>
        <a
          href="#prestations"
          className="sig-bouton inline-flex h-12 items-center rounded-full bg-[color:var(--teinte)] px-7 font-semibold text-white no-underline shadow-card transition-transform hover:-translate-y-0.5"
        >
          {entete.bouton}
        </a>
        {entete.boutonSecondaire.actif && ancreSecondaire && entete.boutonSecondaire.texte.trim() && (
          <a
            href={`#${ancreSecondaire}`}
            className={cx(
              "sig-bouton inline-flex h-12 items-center rounded-full border-2 px-7 font-semibold no-underline transition-colors",
              surPhoto ? "border-white/80 text-white hover:bg-white/10" : "border-[color:var(--teinte)] text-ink hover:bg-[color:var(--voile)]",
            )}
          >
            {entete.boutonSecondaire.texte}
          </a>
        )}
        {entete.afficherProchaineDispo && prochaineDispo && (
          <p className={cx("w-full text-small", centre && "text-center", surPhoto ? "text-white/90" : "text-ink-muted")}>
            Prochaine disponibilité : <span className="font-semibold">{prochaineDispo}</span>
          </p>
        )}
      </div>
    </>
  );

  const conteneur = "mx-auto max-w-[var(--sig-largeur)] px-4 lg:px-8";

  if (disposition === "couverture" && photo) {
    return (
      <header data-entete="couverture" className="relative isolate overflow-hidden">
        <img src={photo.url} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" style={{ backgroundColor: photo.couleur }} />
        <div aria-hidden="true" className={cx("absolute inset-0 -z-10 bg-gradient-to-t", VOILES[entete.voile])} />
        <div
          className={cx(
            conteneur,
            "flex flex-col justify-end pb-12 pt-32 text-white lg:pb-16",
            HAUTEURS.surPhoto[entete.hauteur],
            centre && "items-center text-center",
          )}
        >
          <div className={cx(centre && "max-w-3xl")}>{textes}</div>
        </div>
      </header>
    );
  }

  if (disposition === "scindee" && photo) {
    return (
      <header data-entete="scindee" className={cx("grid lg:grid-cols-2", HAUTEURS.aCote[entete.hauteur])}>
        {agrandir(photo, cx("aspect-[4/3] w-full lg:aspect-auto lg:h-full", photoAGauche ? "lg:order-1" : "lg:order-2"))}
        <div className={cx("flex items-center px-4 py-10 sm:px-8 lg:px-16 lg:py-16", photoAGauche ? "lg:order-2" : "lg:order-1", centre && "justify-center text-center")}>
          <div className="w-full max-w-xl">{textes}</div>
        </div>
      </header>
    );
  }

  if (disposition === "carte" && photo) {
    return (
      <header data-entete="carte" className="relative isolate">
        <div className="relative h-[300px] sm:h-[420px] lg:absolute lg:inset-0 lg:h-auto">
          <img src={photo.url} alt="" className="h-full w-full object-cover" style={{ backgroundColor: photo.couleur }} />
        </div>
        <div className={cx(conteneur, "relative flex pb-10 lg:items-end lg:pb-16 lg:pt-40", HAUTEURS.aCote[entete.hauteur], centre && "justify-center")}>
          <div className={cx("-mt-20 w-full rounded-lg bg-raised p-6 shadow-card sm:p-8 lg:mt-0 lg:max-w-xl lg:p-10", centre && "text-center lg:max-w-2xl")}>{textes}</div>
        </div>
      </header>
    );
  }

  if (disposition === "mosaique") {
    const quatre = photos.slice(0, 4);
    return (
      <header data-entete="mosaique" className={cx(conteneur, "grid items-center gap-10 pb-6 pt-10 lg:grid-cols-2 lg:gap-16 lg:pt-16")}>
        <div className={cx(photoAGauche && "lg:order-2", centre && "text-center")}>{textes}</div>
        <div className={cx("grid grid-cols-2 gap-3 lg:gap-4", photoAGauche && "lg:order-1")}>
          {quatre.map((r, i) => agrandir(r, cx("aspect-[4/5] rounded-lg", i % 2 === 1 && "translate-y-6 lg:translate-y-10"), undefined, r.urlVignette || r.url))}
        </div>
      </header>
    );
  }

  if (disposition === "centree") {
    const trois = photos.slice(0, 3);
    return (
      <header data-entete="centree" className={cx(conteneur, "pb-6 pt-12 text-center lg:pt-20")}>
        {textes}
        {trois.length > 0 && (
          <div className="mt-12 grid grid-cols-3 gap-3 lg:gap-5">
            {trois.map((r, i) => agrandir(r, cx("aspect-[3/4] rounded-lg", i === 1 ? "lg:-mt-6" : "lg:mt-6"), undefined, r.urlVignette || r.url))}
          </div>
        )}
      </header>
    );
  }

  if (disposition === "magazine" && photo) {
    return (
      <header data-entete="magazine" className={cx(conteneur, "pb-6 pt-12 lg:pt-20", centre && "text-center")}>
        {textes}
        {agrandir(photo, "mt-10 aspect-[4/3] w-full rounded-lg sm:aspect-[16/9] lg:mt-14 lg:aspect-[21/9]")}
      </header>
    );
  }

  if (disposition === "portrait") {
    const forme = formePhoto(entete.formePhoto);
    return (
      <header data-entete="portrait" className={cx(conteneur, "pb-6 pt-12 text-center lg:pt-20")}>
        {photo &&
          agrandir(
            photo,
            cx("mx-auto mb-8 block w-40 ring-4 ring-[color:var(--voile)] ring-offset-4 ring-offset-transparent lg:w-48", forme.classe),
            forme.style,
          )}
        <div className="mx-auto max-w-3xl">{textes}</div>
      </header>
    );
  }

  if (disposition === "epuree") {
    return (
      <header data-entete="epuree" className={cx(conteneur, "pb-6 pt-14 lg:pb-10 lg:pt-24", centre && "text-center")}>
        {textes}
        <div aria-hidden="true" className="mt-12 h-px w-full bg-line" />
      </header>
    );
  }

  // Vitrine (et repli de la mosaïque quand le portfolio est trop maigre).
  const forme = formePhoto(entete.formePhoto);
  return (
    <header
      data-entete="vitrine"
      className={cx(
        conteneur,
        "grid items-center gap-10 pb-6 pt-10 lg:gap-16 lg:pt-16",
        photo && (photoAGauche ? "lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)]" : "lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]"),
      )}
    >
      <div className={cx(photoAGauche && "lg:order-2", centre && "text-center")}>{textes}</div>
      {photo && agrandir(photo, cx("w-full shadow-card", forme.classe, photoAGauche && "lg:order-1"), forme.style)}
    </header>
  );
}

/* ================================================================== */
/* Sections                                                            */
/* ================================================================== */

function Titre({ section, centre, clair }: { section: Section; centre?: boolean; clair?: boolean }) {
  const titre = titreSection(section);
  if (!titre && !section.sousTitre) return null;
  return (
    <div className={cx("sig-titre-bloc mb-6 lg:mb-10", centre && "sig-centre text-center")}>
      {titre && <h2 className={cx("sig-titre font-display text-title-1 lg:text-[40px] lg:leading-tight", clair ? "!text-white" : "text-ink")}>{titre}</h2>}
      {section.sousTitre && (
        <p className={cx("mt-2 lg:text-body-lg", clair ? "text-white/85" : "text-ink-muted", centre && "mx-auto max-w-2xl")}>{section.sousTitre}</p>
      )}
    </div>
  );
}

function ContenuSection({
  section,
  page,
  natives,
  reservation,
  placement,
  onOuvrirPhoto,
}: {
  section: Section;
  page: PagePublique;
  natives: SectionsNatives;
  reservation: ReactNode;
  /** Panneau de réservation à côté des prestations (null : la grille est dans sa propre section). */
  placement: { cote: "droite" | "gauche"; fixe: boolean } | null;
  onOuvrirPhoto: (index: number) => void;
}) {
  switch (section.type) {
    case "prestations":
      if (!placement) return <>{natives.prestations}</>;
      return (
        <div
          className={cx(
            "lg:grid lg:items-start lg:gap-14",
            placement.cote === "gauche" ? "lg:grid-cols-[380px_minmax(0,1fr)]" : "lg:grid-cols-[minmax(0,1fr)_380px]",
          )}
        >
          <div className="min-w-0">{natives.prestations}</div>
          <aside className={cx("hidden lg:block", placement.cote === "gauche" && "lg:order-first")} aria-label="Votre réservation">
            <div className={cx(placement.fixe && "sticky top-24")}>{reservation}</div>
          </aside>
        </div>
      );
    case "disponibilites":
    case "realisations":
    case "infos":
    case "fidelite":
      return <>{natives[section.type]}</>;
    case "apropos":
      return <SectionApropos section={section} page={page} onOuvrirPhoto={onOuvrirPhoto} />;
    case "texte":
      return <SectionTexte section={section} />;
    case "faq":
      return <SectionFaq section={section} />;
    case "engagements":
      return <SectionEngagements section={section} />;
    case "liens":
      return <SectionLiens section={section} />;
    case "galerie":
      return <SectionGalerie section={section} page={page} onOuvrirPhoto={onOuvrirPhoto} />;
    case "chiffres":
      return <SectionChiffres section={section} />;
    case "appel":
      return <SectionAppel section={section} />;
  }
}

function SectionApropos({ section, page, onOuvrirPhoto }: { section: SectionDe<"apropos">; page: PagePublique; onOuvrirPhoto: (i: number) => void }) {
  const photo = section.disposition === "sans-photo" ? null : photoDe(page, section.photoId);
  return (
    <section id={ancreSection(section)} className="scroll-mt-24">
      <div className={cx("grid items-center gap-8 lg:gap-16", photo && "lg:grid-cols-2")}>
        {photo && (
          <button
            type="button"
            onClick={() => onOuvrirPhoto(page.realisations.indexOf(photo))}
            aria-label={`Agrandir : ${photo.legende || `réalisation de ${page.nomAtelier}`}`}
            className={cx("aspect-[4/5] w-full overflow-hidden rounded-lg", section.disposition === "photo-droite" && "lg:order-2")}
            style={{ backgroundColor: photo.couleur }}
          >
            <img src={photo.url} alt="" className="h-full w-full object-cover" />
          </button>
        )}
        <div>
          <Titre section={section} />
          {section.texte && <p className="whitespace-pre-line text-body-lg leading-relaxed text-ink">{section.texte}</p>}
        </div>
      </div>
    </section>
  );
}

function SectionTexte({ section }: { section: SectionDe<"texte"> }) {
  if (section.style === "citation") {
    return (
      <section id={ancreSection(section)} className="scroll-mt-24 text-center">
        <figure className="mx-auto max-w-3xl">
          <span aria-hidden="true" className="block font-display text-[72px] leading-none text-[color:var(--accent)]">
            “
          </span>
          <blockquote className="-mt-4 whitespace-pre-line font-display text-title-1 leading-snug text-ink lg:text-[34px]">{section.texte}</blockquote>
          {section.titre.trim() && <figcaption className="mt-5 text-small font-semibold uppercase tracking-[0.16em] text-ink-muted">{section.titre}</figcaption>}
        </figure>
      </section>
    );
  }
  return (
    <section id={ancreSection(section)} className="scroll-mt-24">
      <div className={cx(section.style === "encadre" ? "rounded-lg border border-line bg-raised p-6 shadow-card lg:p-10" : "max-w-3xl")}>
        <Titre section={section} />
        {section.texte && <p className="whitespace-pre-line text-body-lg leading-relaxed text-ink">{section.texte}</p>}
      </div>
    </section>
  );
}

function SectionFaq({ section }: { section: SectionDe<"faq"> }) {
  const questions = section.questions.filter((q) => q.question.trim() && q.reponse.trim());
  if (questions.length === 0) return null;
  return (
    <section id={ancreSection(section)} className="scroll-mt-24">
      <div className="mx-auto max-w-3xl">
        <Titre section={section} centre />
        <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-raised">
          {questions.map((q) => (
            <details key={q.question} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold text-ink marker:hidden">
                {q.question}
                <span aria-hidden="true" className="text-title-2 leading-none text-[color:var(--accent)] transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="whitespace-pre-line px-5 pb-5 text-ink-muted">{q.reponse}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function SectionEngagements({ section }: { section: SectionDe<"engagements"> }) {
  const points = section.points.filter((p) => p.titre.trim());
  if (points.length === 0) return null;
  return (
    <section id={ancreSection(section)} className="scroll-mt-24">
      <Titre section={section} centre />
      <ul className={cx("grid gap-4 sm:grid-cols-2", points.length >= 3 && "lg:grid-cols-3")}>
        {points.map((p, i) => (
          <li key={`${p.titre}-${i}`} className="rounded-lg border border-line bg-raised p-6 text-center">
            <span
              aria-hidden="true"
              className="mx-auto flex size-12 items-center justify-center rounded-full text-[color:var(--accent)]"
              style={{ backgroundColor: "color-mix(in srgb, var(--accent) 12%, transparent)" }}
            >
              <IconeEngagementSvg icone={p.icone} />
            </span>
            <p className="mt-4 font-display text-title-2 text-ink">{p.titre}</p>
            {p.texte && <p className="mt-1.5 text-ink-muted">{p.texte}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function SectionLiens({ section }: { section: SectionDe<"liens"> }) {
  const liens = section.liens.flatMap((l) => {
    const url = urlSure(l.url);
    return url && l.libelle.trim() ? [{ libelle: l.libelle.trim(), url }] : [];
  });
  if (liens.length === 0) return null;
  return (
    <section id={ancreSection(section)} className="scroll-mt-24 text-center">
      <Titre section={section} centre />
      <ul className="mx-auto flex max-w-xl flex-col gap-3">
        {liens.map((l) => (
          <li key={l.url}>
            <a
              href={l.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="sig-bouton flex h-14 items-center justify-center rounded-full border-2 border-[color:var(--teinte)] bg-raised px-6 font-semibold text-ink no-underline transition-colors hover:bg-[color:var(--voile)]"
            >
              {l.libelle}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SectionGalerie({ section, page, onOuvrirPhoto }: { section: SectionDe<"galerie">; page: PagePublique; onOuvrirPhoto: (i: number) => void }) {
  const choisies = section.photos.flatMap((id) => page.realisations.filter((r) => r.id === id));
  const photos = choisies.length > 0 ? choisies : photosParOrdre(page).slice(0, 6);
  if (photos.length === 0) return null;
  const vignette = (r: RealisationPublique, className: string) => (
    <button
      key={r.id}
      type="button"
      onClick={() => onOuvrirPhoto(page.realisations.indexOf(r))}
      aria-label={`Agrandir : ${r.legende || `réalisation de ${page.nomAtelier}`}`}
      className={cx("block w-full overflow-hidden rounded-md", className)}
      style={{ backgroundColor: r.couleur }}
    >
      <img src={r.urlVignette || r.url} alt="" className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.04]" />
    </button>
  );
  return (
    <section id={ancreSection(section)} className="scroll-mt-24">
      <Titre section={section} />
      {section.disposition === "bande" ? (
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 lg:-mx-8 lg:px-8">
          {photos.map((r) => (
            <div key={r.id} className="w-56 flex-none snap-start lg:w-72">
              {vignette(r, "aspect-[3/4]")}
            </div>
          ))}
        </div>
      ) : section.disposition === "grille" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:gap-4">{photos.map((r) => vignette(r, "aspect-square"))}</div>
      ) : (
        <div className="columns-2 gap-3 sm:columns-3 lg:gap-4 [&>*]:mb-3 lg:[&>*]:mb-4">
          {photos.map((r, i) => vignette(r, ["aspect-[3/4]", "aspect-square", "aspect-[4/5]", "aspect-[2/3]"][i % 4]))}
        </div>
      )}
    </section>
  );
}

function SectionChiffres({ section }: { section: SectionDe<"chiffres"> }) {
  const points = section.points.filter((p) => p.valeur.trim());
  if (points.length === 0) return null;
  return (
    <section id={ancreSection(section)} className="scroll-mt-24">
      <Titre section={section} centre />
      <ul className={cx("grid grid-cols-2 gap-4", points.length >= 3 && "lg:grid-cols-3", points.length === 4 && "lg:grid-cols-4")}>
        {points.map((p, i) => (
          <li key={`${p.valeur}-${i}`} className="rounded-lg border border-line bg-raised px-4 py-7 text-center">
            <p className="font-display text-[40px] leading-none text-[color:var(--accent)] lg:text-[52px]">{p.valeur}</p>
            {p.libelle && <p className="mt-3 text-small text-ink-muted lg:text-body">{p.libelle}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function SectionAppel({ section }: { section: SectionDe<"appel"> }) {
  const teinte = section.style === "teinte";
  return (
    <section id={ancreSection(section)} className="scroll-mt-24">
      <div
        className={cx(
          "rounded-lg px-6 py-12 text-center lg:px-16 lg:py-16",
          teinte && "bg-[color:var(--teinte)]",
          section.style === "doux" && "bg-[color:var(--voile)]",
          section.style === "encadre" && "border-2 border-[color:var(--teinte)] bg-raised",
        )}
      >
        <Titre section={section} centre clair={teinte} />
        {section.texte && <p className={cx("mx-auto -mt-2 mb-8 max-w-2xl whitespace-pre-line text-body-lg", teinte ? "text-white/90" : "text-ink-muted")}>{section.texte}</p>}
        <a
          href="#prestations"
          className={cx(
            "sig-bouton inline-flex h-12 items-center rounded-full px-8 font-semibold no-underline shadow-card transition-transform hover:-translate-y-0.5",
            teinte ? "bg-white text-ink" : "bg-[color:var(--teinte)] text-white",
          )}
        >
          {section.bouton}
        </a>
      </div>
    </section>
  );
}
