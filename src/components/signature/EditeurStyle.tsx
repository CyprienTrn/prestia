import { useEffect, useId, useState, type ReactNode } from "react";
import { IconeAlerte, cx } from "@/components/espace/EspaceUI";
import { Interrupteur } from "@/components/espace/Formulaire";
import { Segments } from "@/components/signature/controles";
import {
  AMBIANCES,
  ARRONDIS,
  FONDS,
  FORMES_BOUTONS,
  LARGEURS,
  PALETTE_TEINTES,
  POLICES,
  POLICES_TEXTE,
  STYLES_TITRES,
  ambianceActive,
  appliquerAmbiance,
  fondDe,
  policeDe,
  teinteLisible,
  urlPolice,
  urlPoliceTexte,
  type ConfigSignature,
  type StyleSignature,
} from "@/lib/pageSignature";

type Props = { config: ConfigSignature; onChange: (config: ConfigSignature) => void };

/** Couleur d'accent proposée quand on l'active : un doré qui va avec la plupart des teintes. */
const ACCENT_PROPOSE = "#B08D57";

/** Charge toutes les polices proposées, pour que chaque choix s'affiche dans sa propre police. */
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

export function EditeurStyle({ config, onChange }: Props) {
  usePolicesDuChoix();
  const { style } = config;
  const maj = (modif: Partial<StyleSignature>) => onChange({ ...config, style: { ...style, ...modif } });
  const active = ambianceActive(config);

  return (
    <div className="grid gap-8">
      <fieldset>
        <legend className="text-small font-semibold text-ink">Ambiances</legend>
        <p className="mt-0.5 text-small text-ink-muted">Un point de départ en un clic : ajustez ensuite chaque détail.</p>
        <div role="radiogroup" aria-label="Ambiances" className="mt-3 grid grid-cols-2 gap-2">
          {AMBIANCES.map((a) => {
            const actif = active === a.id;
            return (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={actif}
                onClick={() => onChange(appliquerAmbiance(config, a))}
                className={cx(
                  "overflow-hidden rounded-md border-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                  actif ? "border-prune" : "border-line hover:border-ink-muted",
                )}
              >
                <span className="flex h-16 items-end justify-between px-3 pb-2" style={{ backgroundColor: fondDe(a.style.fond).couleur }}>
                  <span aria-hidden="true" className="text-[26px] leading-none text-ink" style={{ fontFamily: policeDe(a.style.police).famille }}>
                    Aa
                  </span>
                  <span aria-hidden="true" className="flex items-center gap-1">
                    {a.style.accent && <span className="size-3 rounded-full" style={{ backgroundColor: a.style.accent }} />}
                    <span className="h-5 w-10 rounded-full" style={{ backgroundColor: a.style.teinte }} />
                  </span>
                </span>
                <span className="block bg-raised px-3 py-2">
                  <span className="block text-small font-semibold text-ink">{a.nom}</span>
                  <span className="block text-[12px] text-ink-muted">{a.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <Groupe titre="Couleurs">
        <ChoixCouleur
          libelle="Couleur principale"
          description="Boutons, liens et détails de la page."
          libelleCode="Code couleur"
          libelleSurMesure="Couleur sur mesure"
          valeur={style.teinte}
          onChange={(teinte) => maj({ teinte })}
          verifierLisibilite
        />
        <div className="grid gap-3">
          <Interrupteur
            actif={style.accent !== null}
            onChange={(avecAccent) => maj({ accent: avecAccent ? ACCENT_PROPOSE : null })}
            libelle="Une couleur d'accent différente"
            description="Pour les petits titres, les icônes, les chiffres et les ornements."
          />
          {style.accent !== null && (
            <ChoixCouleur
              libelle="Couleur d'accent"
              libelleCode="Code de la couleur d'accent"
              libelleSurMesure="Accent sur mesure"
              valeur={style.accent}
              onChange={(accent) => maj({ accent })}
            />
          )}
        </div>
        <fieldset>
          <legend className="text-small font-semibold text-ink">Fond de page</legend>
          <div role="radiogroup" aria-label="Fond de page" className="mt-2 flex flex-wrap gap-2">
            {FONDS.map((f) => (
              <button
                key={f.valeur}
                type="button"
                role="radio"
                aria-checked={style.fond === f.valeur}
                onClick={() => maj({ fond: f.valeur })}
                className={cx(
                  "flex h-10 items-center gap-2 rounded-full border pl-1.5 pr-3.5 text-small",
                  style.fond === f.valeur ? "border-prune font-semibold text-prune" : "border-line text-ink hover:border-ink-muted",
                )}
              >
                <span aria-hidden="true" className="size-7 rounded-full border border-line" style={{ backgroundColor: f.couleur }} />
                {f.libelle}
              </button>
            ))}
          </div>
        </fieldset>
      </Groupe>

      <Groupe titre="Typographie">
        <fieldset>
          <legend className="text-small font-semibold text-ink">Police des titres</legend>
          <div role="radiogroup" aria-label="Police des titres" className="mt-2 grid grid-cols-4 gap-2">
            {POLICES.map((p) => (
              <button
                key={p.valeur}
                type="button"
                role="radio"
                aria-checked={style.police === p.valeur}
                onClick={() => maj({ police: p.valeur })}
                className={cx(
                  "flex flex-col items-center gap-1 rounded-md border-2 bg-raised px-1 py-2.5",
                  style.police === p.valeur ? "border-prune" : "border-line hover:border-ink-muted",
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
          valeur={style.policeTexte}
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
        <Segments libelle="Titres de section" valeur={style.styleTitres} onChange={(styleTitres) => maj({ styleTitres })} options={STYLES_TITRES} />
        <Interrupteur
          compact
          actif={style.titresEnCouleur}
          onChange={(titresEnCouleur) => maj({ titresEnCouleur })}
          libelle="Titres de section dans ma couleur principale"
        />
      </Groupe>

      <Groupe titre="Formes">
        <Segments
          libelle="Coins des blocs"
          valeur={style.arrondis}
          onChange={(arrondis) => maj({ arrondis })}
          options={ARRONDIS.map((a) => ({
            valeur: a.valeur,
            libelle: a.libelle,
            apercu: <span aria-hidden="true" className="size-4 border-2 border-current" style={{ borderRadius: a.rayon === "4px" ? "2px" : a.rayon === "20px" ? "8px" : "5px" }} />,
          }))}
        />
        <Segments
          libelle="Boutons"
          valeur={style.formeBoutons}
          onChange={(formeBoutons) => maj({ formeBoutons })}
          options={FORMES_BOUTONS.map((f) => ({
            valeur: f.valeur,
            libelle: f.libelle,
            apercu: <span aria-hidden="true" className="h-3.5 w-6 border-2 border-current" style={{ borderRadius: f.valeur === "pilule" ? "999px" : f.valeur === "arrondi" ? "5px" : "1px" }} />,
          }))}
        />
        <Segments
          libelle="Ombres"
          valeur={style.ombres}
          onChange={(ombres) => maj({ ombres })}
          options={[
            { valeur: "aucune", libelle: "Aucune" },
            { valeur: "douces", libelle: "Douces" },
            { valeur: "marquees", libelle: "Marquées" },
          ]}
        />
      </Groupe>

      <Groupe titre="Mise en page">
        <Segments libelle="Largeur de la page" valeur={style.largeur} onChange={(largeur) => maj({ largeur })} options={LARGEURS} />
        <Segments
          libelle="Espacement"
          valeur={style.densite}
          onChange={(densite) => maj({ densite })}
          options={[
            { valeur: "aeree", libelle: "Aéré" },
            { valeur: "compacte", libelle: "Compact" },
          ]}
        />
        <Segments
          libelle="Entre les sections"
          valeur={style.separateurs}
          onChange={(separateurs) => maj({ separateurs })}
          options={[
            { valeur: "aucun", libelle: "Rien" },
            { valeur: "ligne", libelle: "Une ligne" },
            { valeur: "ornement", libelle: "Un ornement" },
          ]}
        />
        <div className="rounded-md bg-surface p-4">
          <Interrupteur
            actif={style.fondAlterne}
            onChange={(fondAlterne) => maj({ fondAlterne })}
            libelle="Alterner les fonds"
            description="Une section sur deux sur un fond légèrement plus soutenu. Chaque section peut aussi avoir son propre fond."
          />
        </div>
      </Groupe>
    </div>
  );
}

export function Groupe({ titre, children }: { titre: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid gap-5 border-t border-line pt-6">
      <h3 id={id} className="font-display text-title-2 text-ink">
        {titre}
      </h3>
      {children}
    </section>
  );
}

export function ChoixCouleur({
  libelle,
  description,
  libelleCode,
  libelleSurMesure,
  valeur,
  onChange,
  verifierLisibilite,
}: {
  libelle: string;
  description?: string;
  libelleCode: string;
  libelleSurMesure: string;
  valeur: string;
  onChange: (couleur: string) => void;
  verifierLisibilite?: boolean;
}) {
  const id = useId();
  const [saisie, setSaisie] = useState(valeur);
  useEffect(() => setSaisie(valeur), [valeur]);
  const lisible = !verifierLisibilite || teinteLisible(valeur);

  return (
    <fieldset>
      <legend className="text-small font-semibold text-ink">{libelle}</legend>
      {description && <p className="mt-0.5 text-small text-ink-muted">{description}</p>}
      <div role="radiogroup" aria-label={libelle} className="mt-3 flex flex-wrap items-center gap-2">
        {PALETTE_TEINTES.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={valeur.toLowerCase() === c.toLowerCase()}
            aria-label={c}
            onClick={() => onChange(c)}
            className={cx(
              "size-9 rounded-full border-2 border-raised shadow-card transition-transform hover:scale-110",
              valeur.toLowerCase() === c.toLowerCase() && "ring-2 ring-ink ring-offset-2",
            )}
            style={{ backgroundColor: c }}
          />
        ))}
        <label className="relative flex size-9 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-ink-muted" title={libelleSurMesure}>
          <span className="sr-only">{libelleSurMesure}</span>
          <span aria-hidden="true" className="text-title-2 leading-none text-ink-muted">
            +
          </span>
          <input type="color" value={valeur} onChange={(e) => onChange(e.target.value.toUpperCase())} className="absolute inset-0 cursor-pointer opacity-0" />
        </label>
      </div>
      <label htmlFor={id} className="mt-3 flex items-center gap-2 text-small text-ink-muted">
        {libelleCode}
        <input
          id={id}
          value={saisie}
          maxLength={7}
          spellCheck={false}
          onChange={(e) => {
            // Un seul « # » en tête, quoi qu'on tape ou colle.
            const nouvelle = `#${e.target.value.replace(/#/g, "").trim()}`;
            setSaisie(nouvelle);
            if (/^#[0-9A-Fa-f]{6}$/.test(nouvelle)) onChange(nouvelle.toUpperCase());
          }}
          className="h-9 w-28 rounded-sm border border-line bg-raised px-2 font-mono uppercase text-ink focus:border-prune focus:outline-none"
        />
      </label>
      {!lisible && (
        <p role="alert" className="mt-2 flex items-start gap-1.5 text-small text-alerte">
          <IconeAlerte taille={16} /> Cette couleur est trop claire : le texte blanc des boutons sera difficile à lire.
        </p>
      )}
    </fieldset>
  );
}
