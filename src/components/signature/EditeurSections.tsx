import { useState, type DragEvent, type ReactNode } from "react";
import {
  IconeChevronBas,
  IconeChevronHaut,
  IconeCorbeille,
  IconePlus,
  boutonIconeDiscret,
  boutonSecondaire,
  cx,
} from "@/components/espace/EspaceUI";
import { Champ, Panneau, ZoneTexte } from "@/components/espace/Formulaire";
import { ActionsBloc, ChoixPhoto, Segments, boutonTexte } from "@/components/signature/controles";
import { BoutonAjoutPhoto, useAjoutPhoto } from "@/components/signature/ajoutPhoto";
import { IconeEngagementSvg } from "@/components/signature/icones";
import type { PagePublique } from "@/lib/pagePubliqueService";
import {
  CATALOGUE_SECTIONS,
  FONDS_SECTION,
  ICONES_ENGAGEMENT,
  LIBRES,
  LIMITES,
  ajouterSection,
  basculerSection,
  deplacerSection,
  deplacerVers,
  dupliquerSection,
  estNatif,
  majSection,
  nomSection,
  supprimerSection,
  urlSure,
  type ConfigSignature,
  type Section,
  type SectionDe,
  type TypeSection,
} from "@/lib/pageSignature";

type Props = { config: ConfigSignature; onChange: (config: ConfigSignature) => void; page: PagePublique };

export function EditeurSections({ config, onChange, page }: Props) {
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [bibliotheque, setBibliotheque] = useState(false);
  const [glissee, setGlissee] = useState<number | null>(null);
  const [survol, setSurvol] = useState<number | null>(null);
  const plein = config.sections.length >= LIMITES.sections;

  function deposer(event: DragEvent, index: number) {
    event.preventDefault();
    if (glissee !== null) onChange(deplacerVers(config, glissee, index));
    setGlissee(null);
    setSurvol(null);
  }

  return (
    <div>
      <p className="text-small text-ink-muted">
        Glissez les sections pour changer leur ordre. L'œil les masque sans rien effacer.
      </p>

      <ol className="mt-4 space-y-2" aria-label="Sections de la page">
        {config.sections.map((section, index) => {
          const nom = nomSection(section);
          const verrouillee = section.type === "prestations";
          const ouvert = ouverte === section.id;
          return (
            <li
              key={section.id}
              draggable
              onDragStart={(e) => {
                setGlissee(index);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setSurvol(index);
              }}
              onDragLeave={() => setSurvol((s) => (s === index ? null : s))}
              onDrop={(e) => deposer(e, index)}
              onDragEnd={() => {
                setGlissee(null);
                setSurvol(null);
              }}
              data-section={section.type}
              className={cx(
                "rounded-md border bg-raised transition-shadow",
                survol === index && glissee !== null && glissee !== index ? "border-prune shadow-card" : "border-line",
                glissee === index && "opacity-50",
              )}
            >
              <div className="flex items-center gap-1 py-1.5 pl-2 pr-1.5">
                <span aria-hidden="true" className="cursor-grab px-1 text-ink-muted active:cursor-grabbing" title="Glisser pour déplacer">
                  <Poignee />
                </span>
                <button
                  type="button"
                  aria-expanded={ouvert}
                  onClick={() => setOuverte(ouvert ? null : section.id)}
                  className={cx(
                    "flex min-w-0 flex-1 items-center gap-2 rounded-sm py-2 text-left font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                    section.visible ? "text-ink" : "text-ink-muted line-through decoration-ink-muted/40",
                  )}
                >
                  <span className="truncate">{nom}</span>
                </button>
                <button
                  type="button"
                  className={boutonIconeDiscret}
                  aria-label={`Monter ${nom}`}
                  disabled={index === 0}
                  onClick={() => onChange(deplacerSection(config, section.id, -1))}
                >
                  <IconeChevronHaut taille={16} />
                </button>
                <button
                  type="button"
                  className={boutonIconeDiscret}
                  aria-label={`Descendre ${nom}`}
                  disabled={index === config.sections.length - 1}
                  onClick={() => onChange(deplacerSection(config, section.id, 1))}
                >
                  <IconeChevronBas taille={16} />
                </button>
                <button
                  type="button"
                  className={boutonIconeDiscret}
                  aria-label={verrouillee ? `${nom} : toujours affichée` : section.visible ? `Masquer ${nom}` : `Afficher ${nom}`}
                  aria-pressed={verrouillee ? undefined : !section.visible}
                  disabled={verrouillee}
                  title={verrouillee ? "Indispensable pour réserver" : undefined}
                  onClick={() => onChange(basculerSection(config, section.id))}
                >
                  <Oeil ouvert={section.visible} />
                </button>
              </div>

              {ouvert && (
                <div className="border-t border-line px-4 pb-4 pt-4">
                  <EditeurSection section={section} page={page} onChange={(maj) => onChange(majSection(config, section.id, maj))} />
                  {!estNatif(section.type) && (
                    <ActionsBloc>
                      <button
                        type="button"
                        className={boutonTexte}
                        disabled={plein}
                        onClick={() => {
                          const r = dupliquerSection(config, section.id);
                          onChange(r.config);
                          setOuverte(r.id);
                        }}
                      >
                        Dupliquer
                      </button>
                      <button
                        type="button"
                        className={cx(boutonTexte, "text-alerte hover:text-alerte")}
                        onClick={() => {
                          onChange(supprimerSection(config, section.id));
                          setOuverte(null);
                        }}
                      >
                        <IconeCorbeille taille={16} /> Supprimer la section
                      </button>
                    </ActionsBloc>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <button type="button" className={cx(boutonSecondaire, "mt-4 w-full border-dashed")} onClick={() => setBibliotheque(true)} disabled={plein}>
        <IconePlus taille={18} /> Ajouter une section
      </button>
      {plein && <p className="mt-2 text-small text-ink-muted">Vous avez atteint {LIMITES.sections} sections.</p>}

      {bibliotheque && (
        <Bibliotheque
          config={config}
          onFermer={() => setBibliotheque(false)}
          onChoisir={(type) => {
            const r = ajouterSection(config, type);
            onChange(r.config);
            setOuverte(r.id);
            setBibliotheque(false);
          }}
        />
      )}
    </div>
  );
}

/* ================================================================== */
/* Bibliothèque de sections                                            */
/* ================================================================== */

function Bibliotheque({ config, onFermer, onChoisir }: { config: ConfigSignature; onFermer: () => void; onChoisir: (type: TypeSection) => void }) {
  const masquees = config.sections.filter((s) => estNatif(s.type) && !s.visible);
  const libres = LIBRES.map((t) => CATALOGUE_SECTIONS[t]);
  return (
    <Panneau titre="Ajouter une section" sousTitre="Elle s'ajoute en bas de la page : déplacez-la ensuite où vous voulez." onFermer={onFermer}>
      <ul className="grid gap-2">
        {libres.map((c) => (
          <li key={c.type}>
            <button
              type="button"
              onClick={() => onChoisir(c.type)}
              className="flex w-full items-start gap-3 rounded-md border border-line bg-raised p-4 text-left transition-colors hover:border-prune/40 hover:bg-prune-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
            >
              <span aria-hidden="true" className="mt-0.5 flex size-9 flex-none items-center justify-center rounded-full bg-prune-soft text-prune">
                <IconePlus taille={16} />
              </span>
              <span>
                <span className="block font-semibold text-ink">{c.libelle}</span>
                <span className="block text-small text-ink-muted">{c.description}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {masquees.length > 0 && (
        <>
          <p className="mt-6 text-small font-semibold text-ink">Sections masquées</p>
          <ul className="mt-2 grid gap-2">
            {masquees.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => onChoisir(s.type)} className={cx(boutonSecondaire, "w-full justify-between")}>
                  {nomSection(s)}
                  <span className="text-small text-ink-muted">Réafficher</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panneau>
  );
}

/* ================================================================== */
/* Édition d'une section                                               */
/* ================================================================== */

type EditeurProps<S extends Section = Section> = { section: S; page: PagePublique; onChange: (maj: Partial<Section>) => void };

function EditeurSection({ section, page, onChange }: EditeurProps) {
  const catalogue = CATALOGUE_SECTIONS[section.type];
  const champsTitre = (
    <div className="grid gap-3">
      <Champ
        libelle="Titre"
        value={section.titre}
        maxLength={LIMITES.titreSection}
        placeholder={catalogue.titreDefaut || "Sans titre"}
        onChange={(e) => onChange({ titre: e.target.value })}
      />
      {section.type !== "texte" && (
        <Champ
          libelle="Sous-titre"
          facultatif
          value={section.sousTitre}
          maxLength={LIMITES.sousTitre}
          onChange={(e) => onChange({ sousTitre: e.target.value })}
        />
      )}
    </div>
  );

  return (
    <div className="grid gap-5">
      <ContenuEditeur section={section} page={page} onChange={onChange} champsTitre={champsTitre} />
      <Segments
        libelle="Fond de la section"
        valeur={section.fond}
        onChange={(fond) => onChange({ fond })}
        options={FONDS_SECTION}
      />
    </div>
  );
}

function ContenuEditeur({ section, page, onChange, champsTitre }: AvecTitre<Section>) {
  const catalogue = CATALOGUE_SECTIONS[section.type];
  switch (section.type) {
    case "fidelite":
      return <p className="text-small text-ink-muted">Le titre et le contenu suivent votre programme de fidélité, réglé dans l'onglet Fidélité.</p>;
    case "prestations":
    case "disponibilites":
    case "realisations":
    case "infos":
      return (
        <>
          <p className="mb-3 text-small text-ink-muted">{catalogue.description}</p>
          {champsTitre}
          {section.type === "disponibilites" && (
            <p className="mt-3 text-small text-ink-muted">Sur ordinateur, les créneaux s'affichent à côté des prestations.</p>
          )}
        </>
      );
    case "apropos":
      return <EditeurApropos section={section} page={page} onChange={onChange} champsTitre={champsTitre} />;
    case "texte":
      return <EditeurTexte section={section} page={page} onChange={onChange} champsTitre={champsTitre} />;
    case "faq":
      return <EditeurFaq section={section} page={page} onChange={onChange} champsTitre={champsTitre} />;
    case "engagements":
      return <EditeurEngagements section={section} page={page} onChange={onChange} champsTitre={champsTitre} />;
    case "liens":
      return <EditeurLiens section={section} page={page} onChange={onChange} champsTitre={champsTitre} />;
    case "galerie":
      return <EditeurGalerie section={section} page={page} onChange={onChange} champsTitre={champsTitre} />;
    case "chiffres":
      return <EditeurChiffres section={section} page={page} onChange={onChange} champsTitre={champsTitre} />;
    case "appel":
      return <EditeurAppel section={section} page={page} onChange={onChange} champsTitre={champsTitre} />;
  }
}

type AvecTitre<S extends Section> = EditeurProps<S> & { champsTitre: ReactNode };

function EditeurApropos({ section, page, onChange, champsTitre }: AvecTitre<SectionDe<"apropos">>) {
  return (
    <div className="grid gap-4">
      {champsTitre}
      <ZoneTexte
        libelle="Votre texte"
        value={section.texte}
        maxLength={LIMITES.texte}
        rows={6}
        placeholder="Votre parcours, ce qui vous plaît dans ce métier, votre façon de travailler…"
        onChange={(e) => onChange({ texte: e.target.value })}
      />
      <Segments
        libelle="Mise en page"
        valeur={section.disposition}
        onChange={(disposition) => onChange({ disposition } as Partial<Section>)}
        options={[
          { valeur: "photo-gauche", libelle: "Photo à gauche" },
          { valeur: "photo-droite", libelle: "Photo à droite" },
          { valeur: "sans-photo", libelle: "Sans photo" },
        ]}
      />
      {section.disposition !== "sans-photo" && (
        <ChoixPhoto libelle="Photo" realisations={page.realisations} valeur={section.photoId} onChange={(photoId) => onChange({ photoId } as Partial<Section>)} />
      )}
    </div>
  );
}

function EditeurTexte({ section, onChange, champsTitre }: AvecTitre<SectionDe<"texte">>) {
  return (
    <div className="grid gap-4">
      <Segments
        libelle="Style"
        valeur={section.style}
        onChange={(style) => onChange({ style } as Partial<Section>)}
        options={[
          { valeur: "normal", libelle: "Paragraphe" },
          { valeur: "citation", libelle: "Citation" },
          { valeur: "encadre", libelle: "Encadré" },
        ]}
      />
      {champsTitre}
      {section.style === "citation" && <p className="-mt-2 text-small text-ink-muted">Pour une citation, le titre s'affiche comme signature.</p>}
      <ZoneTexte
        libelle="Texte"
        value={section.texte}
        maxLength={LIMITES.texte}
        rows={5}
        onChange={(e) => onChange({ texte: e.target.value })}
      />
    </div>
  );
}

function EditeurFaq({ section, onChange, champsTitre }: AvecTitre<SectionDe<"faq">>) {
  const maj = (index: number, champ: "question" | "reponse", valeur: string) =>
    onChange({ questions: section.questions.map((q, i) => (i === index ? { ...q, [champ]: valeur } : q)) } as Partial<Section>);
  return (
    <div className="grid gap-4">
      {champsTitre}
      <p className="text-small text-ink-muted">Seules les questions qui ont une réponse sont affichées.</p>
      {section.questions.map((q, i) => (
        <fieldset key={i} className="grid gap-2 rounded-md bg-surface p-3">
          <legend className="sr-only">Question {i + 1}</legend>
          <Champ libelle={`Question ${i + 1}`} value={q.question} maxLength={LIMITES.question} onChange={(e) => maj(i, "question", e.target.value)} />
          <ZoneTexte libelle={`Réponse ${i + 1}`} value={q.reponse} maxLength={LIMITES.reponse} rows={3} onChange={(e) => maj(i, "reponse", e.target.value)} />
          <button
            type="button"
            className={cx(boutonTexte, "justify-self-end text-alerte hover:text-alerte")}
            onClick={() => onChange({ questions: section.questions.filter((_, j) => j !== i) } as Partial<Section>)}
          >
            Retirer la question {i + 1}
          </button>
        </fieldset>
      ))}
      {section.questions.length < LIMITES.questions && (
        <button
          type="button"
          className={cx(boutonSecondaire, "border-dashed")}
          onClick={() => onChange({ questions: [...section.questions, { question: "", reponse: "" }] } as Partial<Section>)}
        >
          <IconePlus taille={16} /> Ajouter une question
        </button>
      )}
    </div>
  );
}

function EditeurEngagements({ section, onChange, champsTitre }: AvecTitre<SectionDe<"engagements">>) {
  const maj = (index: number, modif: Partial<SectionDe<"engagements">["points"][number]>) =>
    onChange({ points: section.points.map((p, i) => (i === index ? { ...p, ...modif } : p)) } as Partial<Section>);
  return (
    <div className="grid gap-4">
      {champsTitre}
      {section.points.map((p, i) => (
        <fieldset key={i} className="grid gap-2 rounded-md bg-surface p-3">
          <legend className="sr-only">Engagement {i + 1}</legend>
          <div role="radiogroup" aria-label={`Icône de l'engagement ${i + 1}`} className="flex flex-wrap gap-1.5">
            {ICONES_ENGAGEMENT.map((icone) => (
              <button
                key={icone.valeur}
                type="button"
                role="radio"
                aria-checked={p.icone === icone.valeur}
                aria-label={icone.libelle}
                onClick={() => maj(i, { icone: icone.valeur })}
                className={cx(
                  "flex size-9 items-center justify-center rounded-full border",
                  p.icone === icone.valeur ? "border-prune bg-prune-soft text-prune" : "border-line bg-raised text-ink-muted hover:text-ink",
                )}
              >
                <IconeEngagementSvg icone={icone.valeur} taille={18} />
              </button>
            ))}
          </div>
          <Champ libelle={`Engagement ${i + 1}`} value={p.titre} maxLength={LIMITES.titreEngagement} onChange={(e) => maj(i, { titre: e.target.value })} />
          <Champ libelle="Précision" facultatif value={p.texte} maxLength={LIMITES.texteEngagement} onChange={(e) => maj(i, { texte: e.target.value })} />
          <button
            type="button"
            className={cx(boutonTexte, "justify-self-end text-alerte hover:text-alerte")}
            onClick={() => onChange({ points: section.points.filter((_, j) => j !== i) } as Partial<Section>)}
          >
            Retirer l'engagement {i + 1}
          </button>
        </fieldset>
      ))}
      {section.points.length < LIMITES.engagements && (
        <button
          type="button"
          className={cx(boutonSecondaire, "border-dashed")}
          onClick={() => onChange({ points: [...section.points, { icone: "etoile", titre: "", texte: "" }] } as Partial<Section>)}
        >
          <IconePlus taille={16} /> Ajouter un engagement
        </button>
      )}
    </div>
  );
}

function EditeurLiens({ section, onChange, champsTitre }: AvecTitre<SectionDe<"liens">>) {
  const maj = (index: number, modif: Partial<SectionDe<"liens">["liens"][number]>) =>
    onChange({ liens: section.liens.map((l, i) => (i === index ? { ...l, ...modif } : l)) } as Partial<Section>);
  return (
    <div className="grid gap-4">
      {champsTitre}
      {section.liens.map((l, i) => (
        <fieldset key={i} className="grid gap-2 rounded-md bg-surface p-3">
          <legend className="sr-only">Lien {i + 1}</legend>
          <Champ libelle={`Texte du lien ${i + 1}`} value={l.libelle} maxLength={LIMITES.libelleLien} onChange={(e) => maj(i, { libelle: e.target.value })} />
          <Champ
            libelle={`Adresse du lien ${i + 1}`}
            value={l.url}
            inputMode="url"
            placeholder="instagram.com/votre-atelier"
            erreur={l.url.trim() && !urlSure(l.url) ? "Cette adresse n'est pas valide : elle ne sera pas affichée." : undefined}
            onChange={(e) => maj(i, { url: e.target.value })}
          />
          <button
            type="button"
            className={cx(boutonTexte, "justify-self-end text-alerte hover:text-alerte")}
            onClick={() => onChange({ liens: section.liens.filter((_, j) => j !== i) } as Partial<Section>)}
          >
            Retirer le lien {i + 1}
          </button>
        </fieldset>
      ))}
      {section.liens.length < LIMITES.liens && (
        <button
          type="button"
          className={cx(boutonSecondaire, "border-dashed")}
          onClick={() => onChange({ liens: [...section.liens, { libelle: "", url: "" }] } as Partial<Section>)}
        >
          <IconePlus taille={16} /> Ajouter un lien
        </button>
      )}
    </div>
  );
}

function EditeurGalerie({ section, page, onChange, champsTitre }: AvecTitre<SectionDe<"galerie">>) {
  const choisies = section.photos.filter((id) => page.realisations.some((r) => r.id === id));
  const basculer = (id: string) => {
    const photos = choisies.includes(id) ? choisies.filter((p) => p !== id) : [...choisies, id].slice(0, LIMITES.photosGalerie);
    onChange({ photos } as Partial<Section>);
  };
  const peutAjouter = !!useAjoutPhoto();
  // Une photo ajoutée ici entre dans la sélection (la galerie la montre tout de suite).
  const ajoutee = (id: string) => {
    if (!choisies.includes(id)) onChange({ photos: [...choisies, id].slice(0, LIMITES.photosGalerie) } as Partial<Section>);
  };
  return (
    <div className="grid gap-4">
      {champsTitre}
      <Segments
        libelle="Mise en page"
        valeur={section.disposition}
        onChange={(disposition) => onChange({ disposition } as Partial<Section>)}
        options={[
          { valeur: "mosaique", libelle: "Mosaïque" },
          { valeur: "grille", libelle: "Grille" },
          { valeur: "bande", libelle: "Bande défilante" },
        ]}
      />
      {page.realisations.length === 0 ? (
        <div className="grid gap-2">
          <BoutonAjoutPhoto forme="bandeau" onAjoutee={(r) => ajoutee(r.id)} />
          <p className="text-small text-ink-muted">
            {peutAjouter ? "Les photos ajoutées rejoignent aussi votre portfolio." : "Ajoutez des photos à votre portfolio pour composer votre galerie."}
          </p>
        </div>
      ) : (
        <fieldset>
          <legend className="text-small font-semibold text-ink">Photos</legend>
          <p className="mt-0.5 text-small text-ink-muted">
            {choisies.length === 0
              ? "Sans sélection, vos photos à la une s'affichent (six au plus)."
              : `${choisies.length} photo${choisies.length > 1 ? "s" : ""} choisie${choisies.length > 1 ? "s" : ""}, dans l'ordre de vos clics.`}
          </p>
          <div className="mt-2 grid grid-cols-4 gap-2">
            <BoutonAjoutPhoto onAjoutee={(r) => ajoutee(r.id)} />
            {page.realisations.map((r, i) => {
              const rang = choisies.indexOf(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={rang >= 0}
                  aria-label={`Choisir : ${r.legende || `photo ${i + 1}`}`}
                  onClick={() => basculer(r.id)}
                  className={cx("relative aspect-square overflow-hidden rounded-md border-2", rang >= 0 ? "border-prune" : "border-transparent hover:border-line")}
                  style={{ backgroundColor: r.couleur }}
                >
                  <img src={r.urlVignette || r.url} alt="" className="h-full w-full object-cover" />
                  {rang >= 0 && (
                    <span aria-hidden="true" className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-prune text-[11px] font-semibold text-white">
                      {rang + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {choisies.length > 0 && (
            <button type="button" className={cx(boutonTexte, "mt-2")} onClick={() => onChange({ photos: [] } as Partial<Section>)}>
              Revenir aux photos à la une
            </button>
          )}
        </fieldset>
      )}
    </div>
  );
}

function EditeurChiffres({ section, onChange, champsTitre }: AvecTitre<SectionDe<"chiffres">>) {
  const maj = (index: number, modif: Partial<SectionDe<"chiffres">["points"][number]>) =>
    onChange({ points: section.points.map((p, i) => (i === index ? { ...p, ...modif } : p)) } as Partial<Section>);
  const exemples = [
    ["8 ans", "d'expérience"],
    ["+1 200", "poses réalisées"],
    ["3", "formations certifiantes"],
    ["100 %", "sur rendez-vous"],
  ];
  return (
    <div className="grid gap-4">
      {champsTitre}
      <p className="text-small text-ink-muted">Seuls les chiffres remplis sont affichés.</p>
      {section.points.map((p, i) => (
        <fieldset key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2 rounded-md bg-surface p-3">
          <legend className="sr-only">Chiffre {i + 1}</legend>
          <Champ libelle={`Chiffre ${i + 1}`} value={p.valeur} maxLength={LIMITES.valeurChiffre} placeholder={exemples[i]?.[0]} onChange={(e) => maj(i, { valeur: e.target.value })} />
          <Champ libelle={`Légende ${i + 1}`} value={p.libelle} maxLength={LIMITES.libelleChiffre} placeholder={exemples[i]?.[1]} onChange={(e) => maj(i, { libelle: e.target.value })} />
          <button
            type="button"
            className={cx(boutonTexte, "col-span-2 justify-self-end text-alerte hover:text-alerte")}
            onClick={() => onChange({ points: section.points.filter((_, j) => j !== i) } as Partial<Section>)}
          >
            Retirer le chiffre {i + 1}
          </button>
        </fieldset>
      ))}
      {section.points.length < LIMITES.chiffres && (
        <button
          type="button"
          className={cx(boutonSecondaire, "border-dashed")}
          onClick={() => onChange({ points: [...section.points, { valeur: "", libelle: "" }] } as Partial<Section>)}
        >
          <IconePlus taille={16} /> Ajouter un chiffre
        </button>
      )}
    </div>
  );
}

function EditeurAppel({ section, onChange, champsTitre }: AvecTitre<SectionDe<"appel">>) {
  return (
    <div className="grid gap-4">
      {champsTitre}
      <ZoneTexte
        libelle="Texte de l'encart"
        facultatif
        value={section.texte}
        maxLength={LIMITES.sousTitre}
        rows={3}
        placeholder="Un nouveau set pour les fêtes ? Mes créneaux de décembre sont ouverts."
        onChange={(e) => onChange({ texte: e.target.value } as Partial<Section>)}
      />
      <Champ
        libelle="Texte du bouton de l'encart"
        value={section.bouton}
        maxLength={LIMITES.boutonAppel}
        onChange={(e) => onChange({ bouton: e.target.value } as Partial<Section>)}
        onBlur={(e) => !e.target.value.trim() && onChange({ bouton: "Réserver" } as Partial<Section>)}
      />
      <Segments
        libelle="Style de l'encart"
        valeur={section.style}
        onChange={(style) => onChange({ style } as Partial<Section>)}
        options={[
          { valeur: "teinte", libelle: "Ma couleur" },
          { valeur: "doux", libelle: "Doux" },
          { valeur: "encadre", libelle: "Encadré" },
        ]}
      />
    </div>
  );
}

/* ================================================================== */
/* Icônes                                                              */
/* ================================================================== */

function Poignee() {
  return (
    <svg aria-hidden="true" width="14" height="18" viewBox="0 0 14 18" fill="currentColor">
      {[3, 9, 15].flatMap((y) => [4, 10].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.5" />))}
    </svg>
  );
}

function Oeil({ ouvert }: { ouvert: boolean }) {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {!ouvert && <path d="M3 3l18 18" />}
    </svg>
  );
}
