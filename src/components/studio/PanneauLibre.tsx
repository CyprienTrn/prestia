import { boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { Champ, Interrupteur, ZoneTexte } from "@/components/espace/Formulaire";
import {
  FILTRES_NEUTRES,
  FORMATS,
  POLICES_STUDIO,
  deplacerDansLaPile,
  dupliquerCalque,
  imageVide,
  majCalque,
  nomDuCalque,
  nouveauCalque,
  ajouterCalque,
  supprimerCalque,
  type Calque,
  type CalqueCarte,
  type CalqueForme,
  type CalqueImage,
  type CalquePseudo,
  type DocumentVisuel,
  type DonneesVisuel,
  type FondVisuel,
  type ImageVisuel,
  type StyleTexte,
  type TypeCalque,
} from "@/lib/studio";
import type { DonneesStudio } from "@/lib/studioService";
import { Choix, Couleur, Curseur, Groupe } from "./Controles";
import { BlocComptes, type Comptes } from "./PanneauRapide";

/** Cible d'un choix de photo : le fond, ou un calque photo. */
export type CiblePhoto = { fond: true } | { calque: string };

type Props = {
  doc: DocumentVisuel;
  onChange: (doc: DocumentVisuel, cle?: string) => void;
  selection: string | null;
  onSelection: (id: string | null) => void;
  donnees: DonneesStudio;
  donneesVisuel: DonneesVisuel;
  comptes: Comptes;
  onPhoto: (cible: CiblePhoto) => void;
  nuancier: string[];
};

const AJOUTS: Array<{ type: TypeCalque; libelle: string }> = [
  { type: "texte", libelle: "Texte" },
  { type: "pseudo", libelle: "Compte @" },
  { type: "image", libelle: "Photo" },
  { type: "forme", libelle: "Forme" },
  { type: "carte", libelle: "Liste des prestations" },
];

export function PanneauLibre({ doc, onChange, selection, onSelection, donnees, donneesVisuel, comptes, onPhoto, nuancier }: Props) {
  const choisi = doc.calques.find((c) => c.id === selection) ?? null;
  const maj = (modif: Partial<Calque>, cle?: string) => choisi && onChange(majCalque(doc, choisi.id, modif), cle && `${cle}-${choisi.id}`);

  const ajouter = (type: TypeCalque) => {
    const calque = nouveauCalque(type, doc, nuancier[0]);
    onChange(ajouterCalque(doc, calque));
    onSelection(calque.id);
  };

  return (
    <div className="grid gap-4">
      <div>
        <p className="text-small font-semibold text-ink">Ajouter</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {AJOUTS.filter((a) => a.type !== "carte" || doc.type === "carte").map((a) => (
            <button key={a.type} type="button" className={cx(boutonSecondaire, "h-9 px-3 text-small")} onClick={() => ajouter(a.type)}>
              + {a.libelle}
            </button>
          ))}
        </div>
      </div>

      <section aria-label="Éléments du visuel">
        <p className="text-small font-semibold text-ink">Éléments</p>
        <ul className="mt-2 grid gap-1 rounded-md border border-line p-1.5">
          {[...doc.calques].reverse().map((c) => (
            <li key={c.id} className={cx("flex items-center gap-1 rounded-sm", c.id === selection && "bg-prune-soft")}>
              <button
                type="button"
                aria-pressed={c.id === selection}
                onClick={() => onSelection(c.id === selection ? null : c.id)}
                className={cx("min-w-0 flex-1 truncate px-2 py-2 text-left text-small", c.masque ? "text-ink-muted line-through" : "text-ink", c.id === selection && "font-semibold")}
              >
                {nomDuCalque(c, donneesVisuel)}
              </button>
              <button
                type="button"
                aria-label={`${c.masque ? "Afficher" : "Masquer"} : ${nomDuCalque(c, donneesVisuel)}`}
                onClick={() => onChange(majCalque(doc, c.id, { masque: !c.masque }))}
                className="rounded-sm px-2 py-1 text-small text-ink-muted hover:bg-nude hover:text-ink"
              >
                {c.masque ? "Afficher" : "Masquer"}
              </button>
            </li>
          ))}
        </ul>
        {doc.calques.length === 0 && <p className="mt-2 text-small text-ink-muted">Aucun élément : ajoutez un texte, une photo…</p>}
      </section>

      {choisi ? (
        <div className="grid gap-4 rounded-md border-2 border-prune-soft p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-ink">{nomDuCalque(choisi, donneesVisuel)}</p>
            <button type="button" className="text-small font-semibold text-prune hover:underline" onClick={() => onSelection(null)}>
              Terminé
            </button>
          </div>

          {choisi.type === "texte" && (
            <>
              <ZoneTexte libelle="Texte" rows={3} maxLength={600} value={choisi.texte} onChange={(e) => maj({ texte: e.target.value }, "texte")} />
              <EditeurStyle style={choisi.style} onChange={(style, cle) => maj({ style }, cle)} nuancier={nuancier} />
            </>
          )}
          {choisi.type === "pseudo" && <EditeurPseudo calque={choisi} maj={maj} nuancier={nuancier} />}
          {choisi.type === "carte" && <EditeurCarte calque={choisi} maj={maj} nuancier={nuancier} donnees={donnees} />}
          {choisi.type === "image" && (
            <EditeurImage calque={choisi} maj={maj} nuancier={nuancier} onPhoto={() => onPhoto({ calque: choisi.id })} />
          )}
          {choisi.type === "forme" && <EditeurForme calque={choisi} maj={maj} nuancier={nuancier} />}

          <Groupe titre="Position" ouvert={false}>
            <div className="grid grid-cols-3 gap-2">
              <Champ libelle="X" type="number" value={Math.round(choisi.x)} onChange={(e) => maj({ x: Number(e.target.value) || 0 })} />
              <Champ libelle="Y" type="number" value={Math.round(choisi.y)} onChange={(e) => maj({ y: Number(e.target.value) || 0 })} />
              <Champ libelle="Largeur" type="number" value={Math.round(choisi.largeur)} onChange={(e) => maj({ largeur: Math.max(10, Number(e.target.value) || 10) })} />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={cx(boutonSecondaire, "h-9 px-3 text-small")} onClick={() => maj({ x: Math.round((FORMATS[doc.format].largeur - choisi.largeur) / 2) })}>
                Centrer
              </button>
              <button type="button" className={cx(boutonSecondaire, "h-9 px-3 text-small")} onClick={() => onChange(deplacerDansLaPile(doc, choisi.id, Infinity))}>
                Premier plan
              </button>
              <button type="button" className={cx(boutonSecondaire, "h-9 px-3 text-small")} onClick={() => onChange(deplacerDansLaPile(doc, choisi.id, -Infinity))}>
                Arrière-plan
              </button>
            </div>
            <Curseur libelle="Rotation" valeur={choisi.rotation} min={-180} max={180} unite="°" onChange={(rotation) => maj({ rotation }, "rotation")} />
            <Curseur libelle="Opacité" valeur={Math.round(choisi.opacite * 100)} min={0} max={100} unite=" %" onChange={(v) => maj({ opacite: v / 100 }, "opacite")} />
            <Interrupteur compact actif={choisi.verrouille} onChange={(verrouille) => maj({ verrouille })} libelle="Verrouiller (ne bouge plus à la souris)" />
          </Groupe>

          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            <button
              type="button"
              className={cx(boutonSecondaire, "h-10 text-small")}
              onClick={() => {
                const copie = dupliquerCalque(doc, choisi.id);
                onChange(copie.doc);
                onSelection(copie.id);
              }}
            >
              Dupliquer
            </button>
            <button
              type="button"
              className={cx(boutonSecondaire, "h-10 text-small text-alerte")}
              onClick={() => {
                onChange(supprimerCalque(doc, choisi.id));
                onSelection(null);
              }}
            >
              Supprimer
            </button>
          </div>
        </div>
      ) : (
        <>
          <EditeurFond fond={doc.fond} onChange={(fond, cle) => onChange({ ...doc, fond }, cle)} nuancier={nuancier} onPhoto={() => onPhoto({ fond: true })} />
          <Groupe titre="Comptes Instagram" ouvert={false}>
            <BlocComptes type={doc.type} comptes={comptes} donnees={donnees} />
          </Groupe>
        </>
      )}
    </div>
  );
}

/* ================================================================== */
/* Réglages par type                                                   */
/* ================================================================== */

const POLICES = POLICES_STUDIO.map((p) => ({ valeur: p.valeur, libelle: p.libelle }));

function ChoixPolice({ libelle, valeur, onChange }: { libelle: string; valeur: string; onChange: (v: string) => void }) {
  return (
    <label className="grid gap-1">
      <span className="text-small font-semibold text-ink">{libelle}</span>
      <select
        value={valeur}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 rounded-sm border border-line bg-raised px-3 text-ink focus:border-prune focus:outline-none"
      >
        {POLICES.map((p) => (
          <option key={p.valeur} value={p.valeur}>
            {p.libelle}
          </option>
        ))}
      </select>
    </label>
  );
}

export function EditeurStyle({ style: s, onChange, nuancier }: { style: StyleTexte; onChange: (s: StyleTexte, cle?: string) => void; nuancier: string[] }) {
  const maj = (modif: Partial<StyleTexte>, cle?: string) => onChange({ ...s, ...modif }, cle);
  return (
    <>
      <ChoixPolice libelle="Police" valeur={s.police} onChange={(police) => maj({ police })} />
      <Curseur libelle="Taille" valeur={s.taille} min={14} max={240} unite=" px" onChange={(taille) => maj({ taille }, "taille")} />
      <Choix<StyleTexte["graisse"]>
        libelle="Graisse"
        valeur={s.graisse}
        onChange={(graisse) => maj({ graisse })}
        options={[
          { valeur: 400, libelle: "Normale" },
          { valeur: 500, libelle: "Moyenne" },
          { valeur: 600, libelle: "Demi-grasse" },
          { valeur: 700, libelle: "Grasse" },
        ]}
      />
      <Couleur libelle="Couleur du texte" valeur={s.couleur} onChange={(couleur) => maj({ couleur })} palette={nuancier} />
      <Choix<StyleTexte["align"]>
        libelle="Alignement"
        valeur={s.align}
        onChange={(align) => maj({ align })}
        options={[
          { valeur: "gauche", libelle: "À gauche" },
          { valeur: "centre", libelle: "Centré" },
          { valeur: "droite", libelle: "À droite" },
        ]}
      />
      <Groupe titre="Finitions" ouvert={false}>
        <Curseur libelle="Interligne" valeur={s.interligne} min={0.8} max={2.4} pas={0.05} onChange={(interligne) => maj({ interligne }, "interligne")} />
        <Curseur libelle="Espacement des lettres" valeur={s.espacement} min={-4} max={30} unite=" px" onChange={(espacement) => maj({ espacement }, "espacement")} />
        <Interrupteur compact actif={s.majuscules} onChange={(majuscules) => maj({ majuscules })} libelle="Tout en majuscules" />
        <Interrupteur compact actif={s.italique} onChange={(italique) => maj({ italique })} libelle="Italique" />
        <Interrupteur compact actif={s.ombre} onChange={(ombre) => maj({ ombre })} libelle="Ombre portée (lisible sur une photo)" />
        <Interrupteur
          compact
          actif={!!s.fond}
          onChange={(v) => maj({ fond: v ? { couleur: "#FFFFFF", opacite: 0.92, marge: 20, rayon: 999 } : null })}
          libelle="Pastille derrière le texte"
        />
        {s.fond && (
          <>
            <Couleur libelle="Couleur de la pastille" valeur={s.fond.couleur} onChange={(couleur) => maj({ fond: { ...s.fond!, couleur } })} palette={["#FFFFFF", "#2A1A24", ...nuancier]} />
            <Curseur libelle="Opacité de la pastille" valeur={Math.round(s.fond.opacite * 100)} min={10} max={100} unite=" %" onChange={(v) => maj({ fond: { ...s.fond!, opacite: v / 100 } }, "pastille")} />
            <Curseur libelle="Arrondi" valeur={Math.min(s.fond.rayon, 100)} min={0} max={100} unite=" px" onChange={(rayon) => maj({ fond: { ...s.fond!, rayon: rayon >= 100 ? 999 : rayon } }, "rayon")} />
          </>
        )}
      </Groupe>
    </>
  );
}

type Maj = (modif: Partial<Calque>, cle?: string) => void;

function EditeurPseudo({ calque: c, maj, nuancier }: { calque: CalquePseudo; maj: Maj; nuancier: string[] }) {
  return (
    <>
      <Choix<CalquePseudo["source"]>
        libelle="Compte affiché"
        valeur={c.source}
        onChange={(source) => maj({ source } as Partial<Calque>)}
        options={[
          { valeur: "atelier", libelle: "Le vôtre" },
          { valeur: "cliente", libelle: "Celui de la cliente" },
          { valeur: "manuel", libelle: "Un autre" },
        ]}
      />
      {c.source === "manuel" && <Champ libelle="Compte" placeholder="compte.instagram" value={c.valeur} maxLength={40} onChange={(e) => maj({ valeur: e.target.value } as Partial<Calque>, "valeur")} />}
      {c.source !== "manuel" && <p className="-mt-2 text-small text-ink-muted">Le compte se remplit tout seul (réglable dans « Comptes Instagram »).</p>}
      <Champ libelle="Avant le compte" facultatif placeholder="Exemple : Pose réalisée par " value={c.prefixe} maxLength={40} onChange={(e) => maj({ prefixe: e.target.value } as Partial<Calque>, "prefixe")} />
      <Interrupteur compact actif={c.icone} onChange={(icone) => maj({ icone } as Partial<Calque>)} libelle="Icône Instagram" />
      <EditeurStyle style={c.style} onChange={(style, cle) => maj({ style } as Partial<Calque>, cle)} nuancier={nuancier} />
    </>
  );
}

function EditeurCarte({ calque: c, maj, nuancier, donnees }: { calque: CalqueCarte; maj: Maj; nuancier: string[]; donnees: DonneesStudio }) {
  const s = c.carte;
  const set = (modif: Partial<CalqueCarte["carte"]>, cle?: string) => maj({ carte: { ...s, ...modif } } as Partial<Calque>, cle);
  const toutes = s.prestations.length === 0;
  const basculer = (id: string) => {
    const actuelles = toutes ? donnees.prestations.map((p) => p.id) : s.prestations;
    const suivantes = actuelles.includes(id) ? actuelles.filter((x) => x !== id) : [...actuelles, id];
    if (suivantes.length) set({ prestations: suivantes.length === donnees.prestations.length ? [] : suivantes });
  };
  return (
    <>
      <Interrupteur compact actif={toutes} onChange={(v) => set({ prestations: v ? [] : donnees.prestations.map((p) => p.id) })} libelle="Toutes mes prestations en ligne" />
      {!toutes && (
        <ul aria-label="Prestations de la carte" className="grid max-h-56 gap-1 overflow-y-auto rounded-md border border-line p-2">
          {donnees.prestations.map((p) => (
            <li key={p.id}>
              <label className="flex cursor-pointer items-center gap-3 px-1 py-1 text-small text-ink">
                <input type="checkbox" checked={s.prestations.includes(p.id)} onChange={() => basculer(p.id)} className="size-4 accent-prune" />
                {p.nom}
              </label>
            </li>
          ))}
        </ul>
      )}
      <ChoixPolice libelle="Police des noms" valeur={s.police} onChange={(police) => set({ police })} />
      <ChoixPolice libelle="Police des prix" valeur={s.policePrix} onChange={(policePrix) => set({ policePrix })} />
      <Curseur libelle="Taille" valeur={s.taille} min={18} max={90} unite=" px" onChange={(taille) => set({ taille }, "taille")} />
      <Couleur libelle="Couleur des noms" valeur={s.couleur} onChange={(couleur) => set({ couleur })} palette={nuancier} />
      <Couleur libelle="Couleur des prix" valeur={s.couleurPrix} onChange={(couleurPrix) => set({ couleurPrix })} palette={nuancier} />
      <Couleur libelle="Couleur des détails" valeur={s.couleurDetail} onChange={(couleurDetail) => set({ couleurDetail })} palette={nuancier} />
      <Choix<CalqueCarte["carte"]["align"]>
        libelle="Disposition"
        valeur={s.align}
        onChange={(align) => set({ align })}
        options={[
          { valeur: "gauche", libelle: "Prix à droite" },
          { valeur: "centre", libelle: "Centrée" },
        ]}
      />
      <Choix<CalqueCarte["carte"]["separateur"]>
        libelle="Entre le nom et le prix"
        valeur={s.separateur}
        onChange={(separateur) => set({ separateur })}
        options={[
          { valeur: "points", libelle: "Pointillés" },
          { valeur: "ligne", libelle: "Filet dessous" },
          { valeur: "aucun", libelle: "Rien" },
        ]}
      />
      <Interrupteur compact actif={s.categories} onChange={(categories) => set({ categories })} libelle="Catégories" />
      <Interrupteur compact actif={s.durees} onChange={(durees) => set({ durees })} libelle="Durées" />
      <Interrupteur compact actif={s.descriptions} onChange={(descriptions) => set({ descriptions })} libelle="Descriptions" />
      <Curseur libelle="Espace entre les prestations" valeur={s.espacement} min={0} max={2} pas={0.05} onChange={(espacement) => set({ espacement }, "espacement")} />
      <Curseur libelle="Hauteur maximale" valeur={s.hauteurMax} min={200} max={1800} pas={10} unite=" px" onChange={(hauteurMax) => set({ hauteurMax }, "hauteur")} />
      <p className="-mt-2 text-small text-ink-muted">Au-delà, le texte rétrécit pour que toute la carte tienne.</p>
    </>
  );
}

function EditeurPhoto({ image: i, onChange }: { image: ImageVisuel; onChange: (i: ImageVisuel, cle?: string) => void }) {
  const f = i.filtres;
  const filtre = (modif: Partial<ImageVisuel["filtres"]>, cle: string) => onChange({ ...i, filtres: { ...f, ...modif } }, cle);
  return (
    <>
      <Curseur libelle="Zoom" valeur={i.zoom} min={1} max={4} pas={0.01} format={(v) => `× ${v.toFixed(2)}`} onChange={(zoom) => onChange({ ...i, zoom }, "zoom")} />
      <Curseur libelle="Cadrage horizontal" valeur={Math.round(i.x * 100)} min={-100} max={100} onChange={(v) => onChange({ ...i, x: v / 100 }, "x")} />
      <Curseur libelle="Cadrage vertical" valeur={Math.round(i.y * 100)} min={-100} max={100} onChange={(v) => onChange({ ...i, y: v / 100 }, "y")} />
      <Groupe titre="Retouches" ouvert={false}>
        <Curseur libelle="Luminosité" valeur={f.luminosite} min={-60} max={60} onChange={(luminosite) => filtre({ luminosite }, "luminosite")} />
        <Curseur libelle="Contraste" valeur={f.contraste} min={-60} max={60} onChange={(contraste) => filtre({ contraste }, "contraste")} />
        <Curseur libelle="Saturation" valeur={f.saturation} min={-100} max={80} onChange={(saturation) => filtre({ saturation }, "saturation")} />
        <Curseur libelle="Chaleur" valeur={f.chaleur} min={-100} max={100} onChange={(chaleur) => filtre({ chaleur }, "chaleur")} />
        <Curseur libelle="Flou" valeur={f.flou} min={0} max={20} unite=" px" onChange={(flou) => filtre({ flou }, "flou")} />
        <Interrupteur compact actif={i.miroir} onChange={(miroir) => onChange({ ...i, miroir })} libelle="Retourner (miroir)" />
        <button type="button" className={cx(boutonSecondaire, "h-9 justify-self-start px-3 text-small")} onClick={() => onChange({ ...i, filtres: { ...FILTRES_NEUTRES } })}>
          Annuler les retouches
        </button>
      </Groupe>
    </>
  );
}

function EditeurImage({ calque: c, maj, nuancier, onPhoto }: { calque: CalqueImage; maj: Maj; nuancier: string[]; onPhoto: () => void }) {
  return (
    <>
      <button type="button" className={cx(boutonSecondaire, "h-10 justify-self-start text-small")} onClick={onPhoto}>
        {c.image.source ? "Changer de photo" : "Choisir une photo"}
      </button>
      <EditeurPhoto image={c.image} onChange={(image, cle) => maj({ image } as Partial<Calque>, cle)} />
      <Choix<CalqueImage["forme"]>
        libelle="Forme"
        valeur={c.forme}
        onChange={(forme) => maj({ forme } as Partial<Calque>)}
        options={[
          { valeur: "rectangle", libelle: "Rectangle" },
          { valeur: "arrondi", libelle: "Arrondie" },
          { valeur: "arche", libelle: "Arche" },
          { valeur: "cercle", libelle: "Cercle" },
        ]}
      />
      <Curseur libelle="Hauteur" valeur={c.hauteur} min={40} max={2000} pas={2} unite=" px" onChange={(hauteur) => maj({ hauteur } as Partial<Calque>, "hauteur")} />
      <Interrupteur compact actif={!!c.bordure} onChange={(v) => maj({ bordure: v ? { couleur: "#FFFFFF", epaisseur: 20 } : null } as Partial<Calque>)} libelle="Bordure" />
      {c.bordure && (
        <>
          <Couleur libelle="Couleur de la bordure" valeur={c.bordure.couleur} onChange={(couleur) => maj({ bordure: { ...c.bordure!, couleur } } as Partial<Calque>)} palette={["#FFFFFF", ...nuancier]} />
          <Curseur libelle="Épaisseur" valeur={c.bordure.epaisseur} min={2} max={80} unite=" px" onChange={(epaisseur) => maj({ bordure: { ...c.bordure!, epaisseur } } as Partial<Calque>, "bordure")} />
        </>
      )}
      <Interrupteur compact actif={c.ombre} onChange={(ombre) => maj({ ombre } as Partial<Calque>)} libelle="Ombre portée" />
    </>
  );
}

function EditeurForme({ calque: c, maj, nuancier }: { calque: CalqueForme; maj: Maj; nuancier: string[] }) {
  return (
    <>
      <Choix<CalqueForme["forme"]>
        libelle="Forme"
        valeur={c.forme}
        onChange={(forme) => maj({ forme } as Partial<Calque>)}
        options={[
          { valeur: "rectangle", libelle: "Rectangle" },
          { valeur: "cercle", libelle: "Cercle" },
        ]}
      />
      <Couleur libelle="Couleur" valeur={c.couleur} onChange={(couleur) => maj({ couleur } as Partial<Calque>)} palette={["#FFFFFF", "#2A1A24", ...nuancier]} />
      <Curseur libelle="Hauteur" valeur={c.hauteur} min={1} max={2000} unite=" px" onChange={(hauteur) => maj({ hauteur } as Partial<Calque>, "hauteur")} />
      {c.forme === "rectangle" && <Curseur libelle="Arrondi des coins" valeur={c.rayon} min={0} max={300} unite=" px" onChange={(rayon) => maj({ rayon } as Partial<Calque>, "rayon")} />}
      <Curseur libelle="Contour seul (épaisseur)" valeur={c.contour} min={0} max={40} unite=" px" onChange={(contour) => maj({ contour } as Partial<Calque>, "contour")} />
      <p className="-mt-2 text-small text-ink-muted">À 0, la forme est pleine.</p>
    </>
  );
}

function EditeurFond({ fond: f, onChange, nuancier, onPhoto }: { fond: FondVisuel; onChange: (f: FondVisuel, cle?: string) => void; nuancier: string[]; onPhoto: () => void }) {
  return (
    <Groupe titre="Fond">
      <Couleur libelle="Couleur" valeur={f.couleur} onChange={(couleur) => onChange({ ...f, couleur })} palette={["#FFFFFF", "#FBF7F4", "#2A1A24", ...nuancier]} />
      <Interrupteur compact actif={!!f.degrade} onChange={(v) => onChange({ ...f, degrade: v ? "#F3E0E8" : null })} libelle="Dégradé" />
      {f.degrade && (
        <>
          <Couleur libelle="Seconde couleur" valeur={f.degrade} onChange={(degrade) => onChange({ ...f, degrade })} palette={["#FFFFFF", "#F3E0E8", "#2A1A24", ...nuancier]} />
          <Curseur libelle="Direction" valeur={f.angle} min={0} max={360} unite="°" onChange={(angle) => onChange({ ...f, angle }, "angle")} />
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={cx(boutonSecondaire, "h-10 text-small")} onClick={onPhoto}>
          {f.image ? "Changer la photo de fond" : "Mettre une photo en fond"}
        </button>
        {f.image && (
          <button type="button" className={cx(boutonSecondaire, "h-10 text-small")} onClick={() => onChange({ ...f, image: null })}>
            Retirer la photo
          </button>
        )}
      </div>
      {f.image && (
        <>
          <EditeurPhoto image={f.image ?? imageVide()} onChange={(image, cle) => onChange({ ...f, image }, cle && `fond-${cle}`)} />
          <Couleur libelle="Voile sur la photo" valeur={f.voile.couleur} onChange={(couleur) => onChange({ ...f, voile: { ...f.voile, couleur } })} palette={["#000000", "#FFFFFF", ...nuancier]} />
          <Curseur
            libelle="Intensité du voile"
            valeur={Math.round(f.voile.opacite * 100)}
            min={0}
            max={90}
            unite=" %"
            onChange={(v) => onChange({ ...f, voile: { ...f.voile, opacite: v / 100 } }, "voile")}
          />
        </>
      )}
    </Groupe>
  );
}
