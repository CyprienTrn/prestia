import { useMemo, useState, type CSSProperties, type MouseEvent } from "react";
import { cx } from "@/components/espace/EspaceUI";
import { Champ, Interrupteur, ZoneTexte } from "@/components/espace/Formulaire";
import { CadreGrille, GrilleCreneaux } from "@/components/reservation/GrilleCreneaux";
import { ApparenceGrilleContexte } from "@/components/reservation/contexteGrille";
import { Segments } from "@/components/signature/controles";
import { ChoixCouleur, Groupe } from "@/components/signature/EditeurStyle";
import { aujourdhuiIso } from "@/lib/exceptionsPlanningService";
import {
  APPARITIONS,
  BOUTON_GRILLE_DEFAUT,
  COLONNES,
  COTES,
  COULEURS_GRILLE,
  EMPLACEMENTS,
  FONDS_GRILLE,
  FORMES_CRENEAUX,
  LIMITES_GRILLE,
  MODELES_GRILLE,
  NOMBRES_CRENEAUX,
  NOMBRES_JOURS,
  PRESENTATIONS_JOURS,
  REGROUPEMENTS,
  SURVOLS,
  TITRE_GRILLE_DEFAUT,
  appliquerModele,
  boutonGrille,
  couleurGrille,
  joursExemple,
  modeleActif,
  titreGrille,
  type FondGrille,
  type FormeCreneaux,
  type GrilleSignature,
  type ModeleGrille,
} from "@/lib/grilleReservation";
import { accentDe, majSection, type ConfigSignature } from "@/lib/pageSignature";

type Props = { config: ConfigSignature; onChange: (config: ConfigSignature) => void };

/** Onglet « Réservation » : emplacement, jours, créneaux, couleurs, effets et textes de la grille. */
export function EditeurGrille({ config, onChange }: Props) {
  const { grille, style } = config;
  const maj = (modif: Partial<GrilleSignature>) => onChange({ ...config, grille: { ...grille, ...modif } });
  const couleurs = { principale: style.teinte, accent: accentDe(style) };
  const couleur = couleurGrille(grille, couleurs);
  const actif = modeleActif(grille);
  const dispo = config.sections.find((s) => s.type === "disponibilites");
  const liste = grille.jours === "liste";

  return (
    <div className="grid gap-8">
      <ApercuGrille grille={grille} couleur={couleur} />

      <fieldset>
        <legend className="text-small font-semibold text-ink">Modèles</legend>
        <p className="mt-0.5 text-small text-ink-muted">Un point de départ : l'emplacement et les textes sont gardés.</p>
        <div role="radiogroup" aria-label="Modèles de grille" className="mt-3 grid grid-cols-2 gap-2">
          {MODELES_GRILLE.map((m) => (
            <CarteModele key={m.id} modele={m} couleur={couleur} actif={actif === m.id} onChoisir={() => maj(appliquerModele(grille, m))} />
          ))}
        </div>
      </fieldset>

      <Groupe titre="Sur la page">
        <Segments libelle="Sur ordinateur" valeur={grille.emplacement} onChange={(emplacement) => maj({ emplacement })} options={EMPLACEMENTS} />
        <p className="-mt-3 text-small text-ink-muted">
          {EMPLACEMENTS.find((e) => e.valeur === grille.emplacement)?.description} Sur téléphone, la grille reste dans la section Disponibilités.
        </p>
        {grille.emplacement === "section" && dispo && !dispo.visible && (
          <div className="rounded-md bg-nude p-3 text-small text-ink">
            La section Disponibilités est masquée : la grille reste en panneau tant qu'elle n'est pas affichée.
            <button
              type="button"
              className="ml-1 font-semibold text-prune underline-offset-2 hover:underline"
              onClick={() => onChange(majSection(config, dispo.id, { visible: true }))}
            >
              Afficher la section
            </button>
          </div>
        )}
        {grille.emplacement === "panneau" && (
          <>
            <Segments libelle="Côté du panneau" valeur={grille.cote} onChange={(cote) => maj({ cote })} options={COTES} />
            <div className="grid gap-3 rounded-md bg-surface p-4">
              <Interrupteur compact actif={grille.fixe} onChange={(fixe) => maj({ fixe })} libelle="Le panneau suit le défilement" />
              <Interrupteur compact actif={grille.recap} onChange={(recap) => maj({ recap })} libelle="Récapitulatif de la prestation" />
              <Interrupteur compact actif={grille.ecrire} onChange={(ecrire) => maj({ ecrire })} libelle="Lien pour vous écrire" />
              <Interrupteur compact actif={grille.annulation} onChange={(annulation) => maj({ annulation })} libelle="Conditions d'annulation" />
            </div>
          </>
        )}
      </Groupe>

      <Groupe titre="Jours">
        <Segments libelle="Présentation" valeur={grille.jours} onChange={(jours) => maj({ jours })} options={PRESENTATIONS_JOURS} />
        <p className="-mt-3 text-small text-ink-muted">{PRESENTATIONS_JOURS.find((p) => p.valeur === grille.jours)?.description}</p>
        <Segments libelle="Période affichée" valeur={grille.nbJours} onChange={(nbJours) => maj({ nbJours })} options={NOMBRES_JOURS} />
        {!liste && (
          <Interrupteur
            actif={grille.remplissage}
            onChange={(remplissage) => maj({ remplissage })}
            libelle="Montrer le remplissage de chaque jour"
            description="De un à trois points sous chaque date, selon le nombre de créneaux restants."
          />
        )}
      </Groupe>

      <Groupe titre="Créneaux">
        <Segments
          libelle="Forme"
          valeur={grille.forme}
          onChange={(forme) => maj({ forme })}
          options={FORMES_CRENEAUX.map((f) => ({ ...f, apercu: <ApercuForme forme={f.valeur} couleur={couleur} /> }))}
        />
        <Segments libelle="Par ligne" valeur={grille.colonnes} onChange={(colonnes) => maj({ colonnes })} options={COLONNES} />
        {!liste && <Segments libelle="Regroupement" valeur={grille.regroupement} onChange={(regroupement) => maj({ regroupement })} options={REGROUPEMENTS} />}
        <Segments
          libelle={liste ? "Créneaux montrés par jour" : "Créneaux montrés par moment de la journée"}
          valeur={grille.nombre}
          onChange={(nombre) => maj({ nombre })}
          options={NOMBRES_CRENEAUX}
        />
      </Groupe>

      <Groupe titre="Couleurs">
        <Segments
          libelle="Couleur de la grille"
          valeur={grille.couleur}
          onChange={(c) => maj({ couleur: c })}
          options={COULEURS_GRILLE.map((c) => ({
            ...c,
            apercu: <span aria-hidden="true" className="size-4 rounded-full border border-line" style={{ backgroundColor: couleurGrille({ ...grille, couleur: c.valeur }, couleurs) }} />,
          }))}
        />
        {grille.couleur === "accent" && style.accent === null && (
          <p className="-mt-3 text-small text-ink-muted">Sans couleur d'accent choisie dans l'onglet Style, la grille garde la couleur principale.</p>
        )}
        {grille.couleur === "perso" && (
          <ChoixCouleur
            libelle="Couleur sur mesure"
            libelleCode="Code de la couleur de la grille"
            libelleSurMesure="Autre couleur pour la grille"
            valeur={grille.couleurPerso}
            onChange={(couleurPerso) => maj({ couleurPerso })}
          />
        )}
        <Segments
          libelle="Fond"
          valeur={grille.fond}
          onChange={(fond) => maj({ fond })}
          options={FONDS_GRILLE.map((f) => ({ ...f, apercu: <PastilleFond fond={f.valeur} couleur={couleur} /> }))}
        />
      </Groupe>

      <Groupe titre="Effets">
        <Segments libelle="Au survol d'un créneau" valeur={grille.survol} onChange={(survol) => maj({ survol })} options={SURVOLS} />
        <p className="-mt-3 text-small text-ink-muted">
          {SURVOLS.find((s) => s.valeur === grille.survol)?.description} Passez la souris sur l'aperçu pour l'essayer.
        </p>
        <Segments libelle="Apparition des créneaux" valeur={grille.apparition} onChange={(apparition) => maj({ apparition })} options={APPARITIONS} />
        <div className="grid gap-4 rounded-md bg-surface p-4">
          <Interrupteur
            actif={grille.plusTot}
            onChange={(plusTot) => maj({ plusTot })}
            libelle="Mettre en avant le créneau le plus proche"
            description="Une étiquette « Au plus tôt » et un léger battement lumineux."
          />
          <Interrupteur
            actif={grille.dernieresPlaces}
            onChange={(dernieresPlaces) => maj({ dernieresPlaces })}
            libelle="Signaler les journées presque complètes"
            description="« Plus que 2 créneaux » quand il en reste trois ou moins."
          />
        </div>
      </Groupe>

      <Groupe titre="Textes">
        {grille.emplacement === "panneau" && (
          <Champ
            libelle="Titre du panneau"
            facultatif
            value={grille.titre}
            maxLength={LIMITES_GRILLE.titre}
            placeholder={TITRE_GRILLE_DEFAUT}
            onChange={(e) => maj({ titre: e.target.value })}
          />
        )}
        <Champ
          libelle="Texte du bouton de réservation"
          facultatif
          value={grille.bouton}
          maxLength={LIMITES_GRILLE.bouton}
          placeholder={BOUTON_GRILLE_DEFAUT}
          onChange={(e) => maj({ bouton: e.target.value })}
        />
        <ZoneTexte
          libelle="Petit mot sous la grille"
          facultatif
          value={grille.message}
          maxLength={LIMITES_GRILLE.message}
          rows={2}
          placeholder="Un empêchement ? Prévenez-moi au moins 48 h avant."
          onChange={(e) => maj({ message: e.target.value })}
        />
      </Groupe>
    </div>
  );
}

/* ================================================================== */
/* Aperçu vivant                                                       */
/* ================================================================== */

/** La grille réglée, sur des créneaux d'exemple : on peut changer de jour et survoler les créneaux. */
function ApercuGrille({ grille, couleur }: { grille: GrilleSignature; couleur: string }) {
  const jours = useMemo(() => joursExemple(aujourdhuiIso()), []);
  const [iso, setIso] = useState<string | null>(null);
  const apparence = useMemo(() => ({ grille, couleur }), [grille, couleur]);

  // Les créneaux de l'exemple ne mènent nulle part.
  const bloquerLiens = (e: MouseEvent) => {
    if ((e.target as Element).closest("a[href]")) e.preventDefault();
  };

  return (
    <>
    {/* Sur ordinateur, le grand aperçu descend jusqu'à la grille : ce petit aperçu sert surtout sur téléphone. */}
    <p className="hidden rounded-md bg-surface p-3 text-small text-ink-muted lg:block">
      L'aperçu à droite descend jusqu'à votre grille. Passez la souris sur un créneau pour voir l'effet choisi.
    </p>
    <section aria-label="Aperçu de la grille" className="rounded-lg bg-nude p-3 lg:hidden">
      <p className="px-1 pb-2 text-label uppercase tracking-[0.12em] text-ink-muted">Aperçu de la grille</p>
      <ApparenceGrilleContexte.Provider value={apparence}>
        <div onClickCapture={bloquerLiens}>
          <CadreGrille couleurAtelier={couleur} variante="panneau" className="overflow-hidden rounded-lg border border-line bg-raised shadow-card">
            <div className="p-4">
              <p className="text-label text-ink-muted">{titreGrille(grille)}</p>
              <div className="mt-3">
                <GrilleCreneaux slug="exemple" prestationId="exemple" couleurAtelier={couleur} jours={jours} iso={iso} onJour={setIso} variante="panneau" />
              </div>
              <span
                aria-hidden="true"
                className="mt-4 flex h-11 items-center justify-center rounded-md text-small font-semibold"
                style={{ backgroundColor: couleur, color: "var(--g-sur-couleur)" }}
              >
                {boutonGrille(grille)}
              </span>
            </div>
          </CadreGrille>
        </div>
      </ApparenceGrilleContexte.Provider>
      <p className="px-1 pt-2 text-[12px] text-ink-muted">Créneaux d'exemple. Votre page affiche vos vraies disponibilités.</p>
    </section>
    </>
  );
}

/* ================================================================== */
/* Petites illustrations des choix                                     */
/* ================================================================== */

function ApercuForme({ forme, couleur }: { forme: FormeCreneaux; couleur: string }) {
  const style: CSSProperties =
    forme === "plein"
      ? { backgroundColor: `${couleur}33`, borderColor: "transparent" }
      : forme === "texte"
        ? { borderColor: "transparent", borderBottomColor: couleur, borderRadius: 0 }
        : { borderColor: "currentColor" };
  return <span aria-hidden="true" className={cx("h-3.5 w-6 border-2", forme === "pilule" ? "rounded-full" : "rounded-[4px]")} style={style} />;
}

function PastilleFond({ fond, couleur }: { fond: FondGrille; couleur: string }) {
  const style: CSSProperties =
    fond === "blanc"
      ? { backgroundColor: "#FFFFFF" }
      : fond === "teinte"
        ? { backgroundColor: `${couleur}24` }
        : fond === "sombre"
          ? { backgroundColor: "#2A1A24" }
          : { backgroundImage: "repeating-linear-gradient(45deg, #E5D7D0 0 2px, transparent 2px 5px)" };
  return <span aria-hidden="true" className="size-4 rounded-full border border-line" style={style} />;
}

/** Vignette d'un modèle : quelques créneaux dessinés avec ses réglages. */
function CarteModele({ modele, couleur, actif, onChoisir }: { modele: ModeleGrille; couleur: string; actif: boolean; onChoisir: () => void }) {
  const r = modele.reglages;
  const sombre = r.fond === "sombre";
  const fond = sombre ? "#2A1A24" : r.fond === "teinte" ? `${couleur}14` : r.fond === "transparent" ? "#FBF7F4" : "#FFFFFF";
  const tuile = (i: number): CSSProperties => {
    const choisi = i === 1;
    if (choisi) return { backgroundColor: couleur, borderColor: couleur };
    if (r.forme === "plein") return { backgroundColor: sombre ? `${couleur}55` : `${couleur}26`, borderColor: "transparent" };
    if (r.forme === "texte") return { borderColor: "transparent", borderBottomColor: `${couleur}66` };
    return { borderColor: sombre ? "rgba(251,247,244,0.25)" : "#E5D7D0", backgroundColor: sombre ? "rgba(251,247,244,0.07)" : "#FFFFFF" };
  };
  const rayon = r.forme === "pilule" ? "999px" : r.forme === "texte" ? "0" : "4px";
  const parLigne = r.jours === "liste" ? 3 : Number(r.colonnes);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={actif}
      onClick={onChoisir}
      className={cx(
        "overflow-hidden rounded-md border-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
        actif ? "border-prune" : "border-line hover:border-ink-muted",
      )}
    >
      <span aria-hidden="true" className="block h-[74px] px-3 py-2.5" style={{ backgroundColor: fond }}>
        {r.jours === "liste" ? (
          <span className="grid gap-1.5">
            {[0, 1].map((ligne) => (
              <span key={ligne} className="flex items-center gap-1.5">
                <span className="h-1.5 w-6 rounded-full" style={{ backgroundColor: sombre ? "rgba(251,247,244,0.5)" : "#6B5761", opacity: 0.6 }} />
                {[0, 1, 2].map((i) => (
                  <span key={i} className="h-4 flex-1 border" style={{ ...tuile(ligne * 3 + i), borderRadius: rayon }} />
                ))}
              </span>
            ))}
          </span>
        ) : (
          <>
            <span className="flex gap-1">
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className="h-3.5 flex-1 border"
                  style={i === 1 ? { backgroundColor: couleur, borderColor: couleur, borderRadius: rayon } : { ...tuile(i + 10), borderRadius: rayon }}
                />
              ))}
            </span>
            <span className="mt-2 grid gap-1" style={{ gridTemplateColumns: `repeat(${parLigne}, minmax(0, 1fr))` }}>
              {Array.from({ length: parLigne * 2 }, (_, i) => (
                <span key={i} className="h-3.5 border" style={{ ...tuile(i + 20), borderRadius: rayon }} />
              ))}
            </span>
          </>
        )}
      </span>
      <span className="block bg-raised px-3 py-2">
        <span className="block text-small font-semibold text-ink">{modele.nom}</span>
        <span className="block text-[12px] text-ink-muted">{modele.description}</span>
      </span>
    </button>
  );
}
