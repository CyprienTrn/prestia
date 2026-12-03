import { useEffect, useId, type ReactNode } from "react";
import { IconeAlerte, cx } from "@/components/espace/EspaceUI";
import { Champ, ChampSelect, Interrupteur, ZoneTexte } from "@/components/espace/Formulaire";
import { ChoixCouleur } from "@/components/signature/EditeurStyle";
import { Segments } from "@/components/signature/controles";
import type { PrestationPublique } from "@/lib/pagePubliqueService";
import { ARRONDIS, FORMES_BOUTONS, POLICES, POLICES_TEXTE, policeDe, urlPolice, urlPoliceTexte, type StyleSignature } from "@/lib/pageSignature";
import {
  CADRES,
  ESPACEMENTS,
  LARGEURS_WIDGET,
  LIMITES_WIDGET,
  MODELES_WIDGET,
  MODES,
  OMBRES_WIDGET,
  POSITIONS,
  TAILLES_BOUTON,
  TEXTE_BOUTON_DEFAUT,
  TITRE_DEFAUT,
  appliquerModele,
  changerTheme,
  fondsDuTheme,
  modeleActif,
  palette,
  styleDepuisPage,
  teinteVisible,
  texteSurTeinte,
  type ConfigWidget,
  type ContenuWidget,
  type IntegrationWidget,
  type ModeWidget,
  type StyleWidget,
} from "@/lib/widget";

/* ================================================================== */
/* Commun                                                              */
/* ================================================================== */

/** Groupe de réglages ; « Signature » : appliqué en ligne avec cette formule (toujours visible en aperçu). */
export function GroupeWidget({ titre, signature, description, children }: { titre: string; signature?: boolean; description?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid gap-5 border-t border-line pt-6 first:border-t-0 first:pt-2">
      <div>
        <h3 id={id} className="flex flex-wrap items-center gap-2 font-display text-title-2 text-ink">
          {titre}
          {signature && <span className="rounded-full bg-prune-soft px-2.5 py-0.5 font-sans text-label text-prune">Signature</span>}
        </h3>
        {description && <p className="mt-1 text-small text-ink-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/** Petits dessins des trois modes : une page avec le widget, un bouton, un bouton flottant. */
function DessinMode({ mode }: { mode: ModeWidget }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 96 64" className="h-16 w-24 flex-none">
      <rect x="1" y="1" width="94" height="62" rx="6" className="fill-raised stroke-line" strokeWidth="2" />
      <rect x="8" y="8" width="30" height="4" rx="2" className="fill-line" />
      <rect x="8" y="16" width="50" height="3" rx="1.5" className="fill-line" />
      {mode === "integre" && (
        <>
          <rect x="8" y="25" width="80" height="32" rx="4" className="fill-prune-soft stroke-prune" strokeWidth="1.5" />
          <rect x="13" y="30" width="22" height="4" rx="2" className="fill-prune" />
          <rect x="13" y="38" width="16" height="6" rx="2" className="fill-raised" />
          <rect x="32" y="38" width="16" height="6" rx="2" className="fill-raised" />
          <rect x="51" y="38" width="16" height="6" rx="2" className="fill-prune" />
        </>
      )}
      {mode === "bouton" && (
        <>
          <rect x="8" y="24" width="60" height="3" rx="1.5" className="fill-line" />
          <rect x="8" y="30" width="44" height="3" rx="1.5" className="fill-line" />
          <rect x="8" y="40" width="34" height="11" rx="5.5" className="fill-prune" />
        </>
      )}
      {mode === "flottant" && (
        <>
          <rect x="8" y="24" width="60" height="3" rx="1.5" className="fill-line" />
          <rect x="8" y="30" width="44" height="3" rx="1.5" className="fill-line" />
          <rect x="8" y="36" width="52" height="3" rx="1.5" className="fill-line" />
          <rect x="58" y="47" width="30" height="10" rx="5" className="fill-prune" />
        </>
      )}
    </svg>
  );
}

/* ================================================================== */
/* Intégration                                                         */
/* ================================================================== */

export function EditeurIntegration({
  config,
  onChange,
  actif,
  onActif,
  domaines,
  onDomaines,
}: {
  config: ConfigWidget;
  onChange: (c: ConfigWidget) => void;
  actif: boolean;
  onActif: (actif: boolean) => void;
  /** Sites autorisés, un par ligne (texte saisi). */
  domaines: string;
  onDomaines: (texte: string) => void;
}) {
  const i = config.integration;
  const maj = (modif: Partial<IntegrationWidget>) => onChange({ ...config, integration: { ...i, ...modif } });

  return (
    <div className="grid gap-8">
      <GroupeWidget titre="Affichage sur votre site">
        <div role="radiogroup" aria-label="Affichage sur votre site" className="grid gap-2">
          {MODES.map((m) => {
            const choisi = i.mode === m.valeur;
            return (
              <button
                key={m.valeur}
                type="button"
                role="radio"
                aria-checked={choisi}
                onClick={() => maj({ mode: m.valeur })}
                className={cx(
                  "flex items-center gap-4 rounded-md border-2 bg-raised p-3 text-left transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                  choisi ? "border-prune" : "border-line hover:border-ink-muted",
                )}
              >
                <DessinMode mode={m.valeur} />
                <span className="min-w-0">
                  <span className="block font-semibold text-ink">{m.libelle}</span>
                  <span className="block text-small text-ink-muted">{m.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </GroupeWidget>

      {i.mode !== "integre" && (
        <GroupeWidget titre="Le bouton" description="Sa couleur et sa forme suivent l'onglet Style.">
          <Champ
            libelle="Texte du bouton"
            value={i.texteBouton}
            maxLength={LIMITES_WIDGET.texteBouton}
            placeholder={TEXTE_BOUTON_DEFAUT}
            onChange={(e) => maj({ texteBouton: e.target.value })}
          />
          <Segments libelle="Taille" valeur={i.tailleBouton} onChange={(tailleBouton) => maj({ tailleBouton })} options={TAILLES_BOUTON} />
          {i.mode === "flottant" && <Segments libelle="Position" valeur={i.position} onChange={(position) => maj({ position })} options={POSITIONS} />}
          <Interrupteur compact actif={i.iconeBouton} onChange={(iconeBouton) => maj({ iconeBouton })} libelle="Icône de calendrier" />
          <p className="rounded-md bg-surface p-3 text-small text-ink-muted">
            Le texte et l'apparence du bouton sont écrits dans le code : après les avoir changés, recopiez-le (onglet Code). Tout le reste se met à jour
            seul.
          </p>
        </GroupeWidget>
      )}

      <GroupeWidget titre="État et sécurité">
        <Interrupteur
          actif={actif}
          onChange={onActif}
          libelle="Réservation par le widget ouverte"
          description="Fermée, le widget affiche un message et un lien vers votre page Prestia, sans rien retirer de votre site."
        />
        <ZoneTexte
          libelle="Sites autorisés"
          facultatif
          rows={3}
          value={domaines}
          onChange={(e) => onDomaines(e.target.value)}
          placeholder={"atelier-lea.fr\nmonsalon.wixsite.com"}
          aide="Un site par ligne, sous-domaines compris. Vide : partout. Ailleurs, le widget renvoie vers votre page Prestia."
        />
      </GroupeWidget>
    </div>
  );
}

/* ================================================================== */
/* Contenu                                                             */
/* ================================================================== */

export function EditeurContenu({
  config,
  onChange,
  prestations,
  nomAtelier,
  signature,
}: {
  config: ConfigWidget;
  onChange: (c: ConfigWidget) => void;
  prestations: PrestationPublique[];
  nomAtelier: string;
  signature: boolean;
}) {
  const c = config.contenu;
  const maj = (modif: Partial<ContenuWidget>) => onChange({ ...config, contenu: { ...c, ...modif } });
  const toutes = c.prestations.length === 0;
  const proposees = toutes ? prestations : prestations.filter((p) => c.prestations.includes(p.id));

  const basculer = (id: string) => {
    const actuelles = toutes ? prestations.map((p) => p.id) : c.prestations;
    const suivantes = actuelles.includes(id) ? actuelles.filter((x) => x !== id) : [...actuelles, id];
    // Au moins une prestation ; toutes cochées revient à « toutes » (les nouvelles seront proposées aussi).
    if (suivantes.length === 0) return;
    const depart = c.prestationDepart && !suivantes.includes(c.prestationDepart) ? null : c.prestationDepart;
    maj({ prestations: suivantes.length === prestations.length ? [] : suivantes, prestationDepart: depart });
  };

  return (
    <div className="grid gap-8">
      <GroupeWidget titre="En-tête">
        <Interrupteur compact actif={c.enTete} onChange={(enTete) => maj({ enTete })} libelle="Afficher le titre" />
        {c.enTete && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Champ libelle="Titre" value={c.titre} maxLength={LIMITES_WIDGET.titre} placeholder={TITRE_DEFAUT} onChange={(e) => maj({ titre: e.target.value })} />
            <Champ
              libelle="Au-dessus du titre"
              facultatif
              value={c.sousTitre}
              maxLength={LIMITES_WIDGET.sousTitre}
              placeholder={nomAtelier}
              onChange={(e) => maj({ sousTitre: e.target.value })}
            />
          </div>
        )}
        <Interrupteur compact actif={c.etapes} onChange={(etapes) => maj({ etapes })} libelle="Afficher les étapes (prestation, date, coordonnées)" />
        <Interrupteur
          compact
          actif={c.recapitulatif}
          onChange={(recapitulatif) => maj({ recapitulatif })}
          libelle="Récapitulatif à côté, sur les écrans larges"
        />
      </GroupeWidget>

      <GroupeWidget titre="Prestations proposées" description="Les prestations masquées de votre page ne sont jamais proposées.">
        <Interrupteur
          actif={toutes}
          onChange={(v) => maj({ prestations: v ? [] : prestations.map((p) => p.id) })}
          libelle="Toutes mes prestations"
          description="Les nouvelles prestations apparaîtront aussi."
        />
        {!toutes && (
          <ul aria-label="Prestations du widget" className="grid gap-1 rounded-md border border-line p-2">
            {prestations.map((p) => {
              const cochee = c.prestations.includes(p.id);
              return (
                <li key={p.id}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-sm px-2 py-2 hover:bg-surface">
                    <input type="checkbox" checked={cochee} onChange={() => basculer(p.id)} className="size-4 accent-prune" />
                    <span className="min-w-0 flex-1 truncate text-ink">{p.nom}</span>
                    {p.categorie && <span className="flex-none text-small text-ink-muted">{p.categorie}</span>}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        <ChampSelect
          libelle="Déjà choisie à l'ouverture"
          facultatif
          value={c.prestationDepart ?? ""}
          onChange={(e) => maj({ prestationDepart: e.target.value || null })}
          options={[{ valeur: "", libelle: "Aucune : le client choisit" }, ...proposees.map((p) => ({ valeur: p.id, libelle: p.nom }))]}
        />
      </GroupeWidget>

      <GroupeWidget titre="Détails affichés">
        <Interrupteur compact actif={c.durees} onChange={(durees) => maj({ durees })} libelle="Durées" />
        <Interrupteur compact actif={c.descriptions} onChange={(descriptions) => maj({ descriptions })} libelle="Descriptions des prestations" />
        <Interrupteur compact actif={c.promos} onChange={(promos) => maj({ promos })} libelle="Badges des promotions (le prix réduit reste toujours affiché)" />
        <Interrupteur compact actif={c.categories} onChange={(categories) => maj({ categories })} libelle="Regrouper par catégorie" />
      </GroupeWidget>

      <GroupeWidget titre="Après la réservation">
        <ZoneTexte
          libelle="Message ajouté à la confirmation"
          facultatif
          rows={3}
          maxLength={LIMITES_WIDGET.messageConfirmation}
          value={c.messageConfirmation}
          onChange={(e) => maj({ messageConfirmation: e.target.value })}
          placeholder="Exemple : pensez à venir les ongles démaquillés. À très vite."
        />
        <Interrupteur compact actif={c.recommencer} onChange={(recommencer) => maj({ recommencer })} libelle="Proposer « Prendre un autre rendez-vous »" />
        <Interrupteur
          compact
          actif={c.marque}
          onChange={(marque) => maj({ marque })}
          libelle={signature ? "Mention « Réservation en ligne par Prestia »" : "Mention « Réservation en ligne par Prestia » (retirable avec Signature)"}
        />
      </GroupeWidget>
    </div>
  );
}

/* ================================================================== */
/* Style                                                               */
/* ================================================================== */

/** Charge les polices proposées, pour que chaque choix s'affiche dans sa police. */
function usePolicesDuChoix() {
  useEffect(() => {
    const urls = [...POLICES.map((p) => urlPolice(p.valeur)), ...POLICES_TEXTE.map((p) => urlPoliceTexte(p.valeur))];
    for (const url of new Set(urls)) {
      if (!url || document.querySelector(`link[data-police="${url}"]`)) continue;
      const lien = document.createElement("link");
      lien.rel = "stylesheet";
      lien.href = url;
      lien.dataset.police = url;
      document.head.appendChild(lien);
    }
  }, []);
}

export function EditeurStyleWidget({
  config,
  onChange,
  stylePage,
}: {
  config: ConfigWidget;
  onChange: (c: ConfigWidget) => void;
  /** Style de la page Signature (brouillon), pour le reprendre en un clic. */
  stylePage: StyleSignature | null;
}) {
  usePolicesDuChoix();
  const s = config.style;
  const maj = (modif: Partial<StyleWidget>) => onChange({ ...config, style: { ...s, ...modif } });
  const actif = modeleActif(s);

  return (
    <div className="grid gap-8">
      <GroupeWidget titre="Modèles" signature description="Un point de départ en un clic, à ajuster ensuite ; la largeur choisie est gardée.">
        <div role="radiogroup" aria-label="Modèles" className="grid grid-cols-2 gap-2">
          {MODELES_WIDGET.map((m) => {
            const choisi = actif?.id === m.id;
            const p = palette({ ...m.style, largeur: s.largeur });
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={choisi}
                onClick={() => onChange(appliquerModele(config, m))}
                className={cx(
                  "overflow-hidden rounded-md border-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                  choisi ? "border-prune" : "border-line hover:border-ink-muted",
                )}
              >
                <span
                  className="flex h-16 items-end justify-between px-3 pb-2"
                  style={
                    p.fond === "transparent"
                      ? { backgroundImage: "repeating-conic-gradient(#F2E6E0 0% 25%, #FFFFFF 0% 50%)", backgroundSize: "14px 14px" }
                      : { backgroundColor: p.fond }
                  }
                >
                  <span aria-hidden="true" className="text-[26px] leading-none" style={{ fontFamily: policeDe(m.style.police).famille, color: p.texte }}>
                    Aa
                  </span>
                  <span aria-hidden="true" className="h-5 w-10" style={{ backgroundColor: m.style.teinte, borderRadius: m.style.formeBoutons === "pilule" ? 999 : m.style.formeBoutons === "arrondi" ? 6 : 1 }} />
                </span>
                <span className="block bg-raised px-3 py-2">
                  <span className="block text-small font-semibold text-ink">{m.nom}</span>
                  <span className="block text-[12px] text-ink-muted">{m.description}</span>
                </span>
              </button>
            );
          })}
        </div>
        {stylePage && (
          <button
            type="button"
            onClick={() => onChange(styleDepuisPage(config, stylePage))}
            className="justify-self-start text-small font-semibold text-prune underline-offset-2 hover:underline"
          >
            Reprendre le style de ma page personnalisée
          </button>
        )}
      </GroupeWidget>

      <GroupeWidget titre="Couleur">
        <ChoixCouleur
          libelle="Couleur principale"
          description="Boutons, créneaux choisis, étapes et liens."
          libelleCode="Code couleur"
          libelleSurMesure="Couleur sur mesure"
          valeur={s.teinte}
          onChange={(teinte) => maj({ teinte })}
        />
        <p className="flex items-center gap-2 text-small text-ink-muted">
          Texte des boutons :
          <span className="inline-flex h-7 items-center rounded-full px-3 text-label" style={{ backgroundColor: s.teinte, color: texteSurTeinte(s.teinte) }}>
            {texteSurTeinte(s.teinte) === "#FFFFFF" ? "blanc" : "foncé"}, choisi pour rester lisible
          </span>
        </p>
        {!teinteVisible(s) && (
          <p role="alert" className="flex items-start gap-1.5 text-small text-alerte">
            <IconeAlerte taille={16} /> Cette couleur se distingue mal du fond : choisissez-en une plus contrastée, ou un autre fond.
          </p>
        )}
      </GroupeWidget>

      <GroupeWidget titre="Fond" signature>
        <Segments
          libelle="Ambiance"
          valeur={s.theme}
          onChange={(theme) => onChange(changerTheme(config, theme))}
          options={[
            { valeur: "clair", libelle: "Claire" },
            { valeur: "sombre", libelle: "Sombre" },
          ]}
        />
        <fieldset>
          <legend className="text-small font-semibold text-ink">Couleur du fond</legend>
          <div role="radiogroup" aria-label="Couleur du fond" className="mt-2 flex flex-wrap gap-2">
            {fondsDuTheme(s.theme).map((f) => (
              <button
                key={f.valeur}
                type="button"
                role="radio"
                aria-checked={s.fond === f.valeur}
                onClick={() => maj({ fond: f.valeur })}
                className={cx(
                  "flex h-10 items-center gap-2 rounded-full border pl-1.5 pr-3.5 text-small",
                  s.fond === f.valeur ? "border-prune font-semibold text-prune" : "border-line text-ink hover:border-ink-muted",
                )}
              >
                <span
                  aria-hidden="true"
                  className="size-7 rounded-full border border-line"
                  style={
                    f.valeur === "transparent"
                      ? { backgroundImage: "repeating-conic-gradient(#E5D7D0 0% 25%, #FFFFFF 0% 50%)", backgroundSize: "10px 10px" }
                      : { backgroundColor: f.couleur }
                  }
                />
                {f.libelle}
              </button>
            ))}
          </div>
          {s.fond === "transparent" && (
            <p className="mt-2 text-small text-ink-muted">
              Le widget prend le fond de votre site. Choisissez l'ambiance qui correspond : claire sur un site clair, sombre sur un site sombre.
            </p>
          )}
        </fieldset>
      </GroupeWidget>

      <GroupeWidget titre="Typographie" signature>
        <fieldset>
          <legend className="text-small font-semibold text-ink">Police des titres</legend>
          <div role="radiogroup" aria-label="Police des titres" className="mt-2 grid grid-cols-4 gap-2">
            {POLICES.map((p) => (
              <button
                key={p.valeur}
                type="button"
                role="radio"
                aria-checked={s.police === p.valeur}
                onClick={() => maj({ police: p.valeur })}
                className={cx(
                  "flex flex-col items-center gap-1 rounded-md border-2 bg-raised px-1 py-2.5",
                  s.police === p.valeur ? "border-prune" : "border-line hover:border-ink-muted",
                )}
              >
                <span aria-hidden="true" className="text-[26px] leading-none text-ink" style={{ fontFamily: p.famille }}>
                  Aa
                </span>
                <span className="text-[11px] text-ink-muted">{p.libelle}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <Segments
          libelle="Police du texte"
          valeur={s.policeTexte}
          onChange={(policeTexte) => maj({ policeTexte })}
          options={POLICES_TEXTE.map((p) => ({
            valeur: p.valeur,
            libelle: p.libelle,
            apercu: (
              <span aria-hidden="true" className="font-semibold" style={{ fontFamily: p.famille }}>
                Ag
              </span>
            ),
          }))}
        />
      </GroupeWidget>

      <GroupeWidget titre="Formes" signature>
        <Segments
          libelle="Coins des blocs et des créneaux"
          valeur={s.arrondis}
          onChange={(arrondis) => maj({ arrondis })}
          options={ARRONDIS.map((a) => ({
            valeur: a.valeur,
            libelle: a.libelle,
            apercu: <span aria-hidden="true" className="size-4 border-2 border-current" style={{ borderRadius: a.rayon === "4px" ? "2px" : a.rayon === "20px" ? "8px" : "5px" }} />,
          }))}
        />
        <Segments
          libelle="Boutons"
          valeur={s.formeBoutons}
          onChange={(formeBoutons) => maj({ formeBoutons })}
          options={FORMES_BOUTONS.map((f) => ({
            valeur: f.valeur,
            libelle: f.libelle,
            apercu: <span aria-hidden="true" className="h-3.5 w-6 border-2 border-current" style={{ borderRadius: f.valeur === "pilule" ? "999px" : f.valeur === "arrondi" ? "5px" : "1px" }} />,
          }))}
        />
        <Segments libelle="Ombres" valeur={s.ombres} onChange={(ombres) => maj({ ombres })} options={OMBRES_WIDGET} />
        <Segments libelle="Marges intérieures" valeur={s.espacement} onChange={(espacement) => maj({ espacement })} options={ESPACEMENTS} />
      </GroupeWidget>

      <GroupeWidget titre="Mise en page">
        <Segments libelle="Largeur maximale" valeur={s.largeur} onChange={(largeur) => maj({ largeur })} options={LARGEURS_WIDGET} />
        <Segments libelle="Cadre autour du widget" valeur={s.cadre} onChange={(cadre) => maj({ cadre })} options={CADRES} />
      </GroupeWidget>
    </div>
  );
}
