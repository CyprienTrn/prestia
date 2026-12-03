import { useMemo } from "react";
import { boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { Champ, ChampSelect, Interrupteur } from "@/components/espace/Formulaire";
import { FORMATS, type DocumentVisuel, type DonneesVisuel, type FormatVisuel, type TypeVisuel } from "@/lib/studio";
import { PALETTES, creerDocument, modeleDe, modelesDu, paletteDe, type ReglagesRapides } from "@/lib/studioModeles";
import type { Images } from "@/lib/studioRendu";
import type { DonneesStudio, ModeleEnregistre } from "@/lib/studioService";
import { Choix, Groupe } from "./Controles";
import { Miniature } from "./Miniature";

export type Comptes = {
  atelier: string;
  onAtelier: (v: string) => void;
  /** Le compte vient de Réglages (sinon : saisi ici). */
  atelierDeReglages: boolean;
  cliente: string;
  onCliente: (v: string) => void;
  clienteId: string | null;
  onClienteId: (id: string | null) => void;
  /** Le compte saisi diffère de celui noté sur la fiche. */
  clienteAMemoriser: boolean;
  onMemoriser: () => void;
  memorisation: "repos" | "envoi" | "fait" | "erreur";
};

type Props = {
  type: TypeVisuel;
  reglages: ReglagesRapides;
  onReglages: (modif: Partial<ReglagesRapides>) => void;
  donnees: DonneesStudio;
  donneesVisuel: DonneesVisuel;
  images: Images;
  comptes: Comptes;
  onPhoto: (role: "photo" | "photo2") => void;
  modelesEnregistres: ModeleEnregistre[];
  onModeleEnregistre: (doc: DocumentVisuel) => void;
  onSupprimerModele: (m: ModeleEnregistre) => void;
  version: number;
};

export function PanneauRapide({ type, reglages: r, onReglages, donnees, donneesVisuel, images, comptes, onPhoto, modelesEnregistres, onModeleEnregistre, onSupprimerModele, version }: Props) {
  const modele = modeleDe(type, r.modele);
  const miniatures = useMemo(() => modelesDu(type).map((m) => ({ m, doc: creerDocument(type, { ...r, modele: m.id }, donnees.teinte) })), [type, r, donnees.teinte]);
  const photoDe = (source: string | null) => donnees.photos.find((p) => p.url === source);
  const toutes = r.prestations.length === 0;

  const basculerPrestation = (id: string) => {
    const actuelles = toutes ? donnees.prestations.map((p) => p.id) : r.prestations;
    const suivantes = actuelles.includes(id) ? actuelles.filter((x) => x !== id) : [...actuelles, id];
    if (suivantes.length === 0) return;
    onReglages({ prestations: suivantes.length === donnees.prestations.length ? [] : suivantes });
  };

  return (
    <div className="grid gap-4">
      <Groupe titre="Modèle">
        <div role="radiogroup" aria-label="Modèle" className="grid grid-cols-3 gap-2">
          {miniatures.map(({ m, doc }) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={m.id === modele.id}
              aria-label={`${m.nom} : ${m.description}`}
              onClick={() => onReglages({ modele: m.id })}
              className={cx(
                "overflow-hidden rounded-md border-2 bg-raised text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                m.id === modele.id ? "border-prune" : "border-line hover:border-ink-muted",
              )}
            >
              <Miniature doc={doc} donnees={donneesVisuel} images={images} largeur={120} version={version} />
              <span className="block truncate px-2 py-1.5 text-[12px] font-semibold text-ink">{m.nom}</span>
            </button>
          ))}
        </div>
        {modelesEnregistres.length > 0 && (
          <div className="grid gap-2">
            <p className="text-small font-semibold text-ink">Mes modèles</p>
            <ul className="grid gap-1.5">
              {modelesEnregistres.map((m) => (
                <li key={m.id} className="flex items-center gap-2 rounded-md border border-line px-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-small text-ink">{m.nom}</span>
                  <button type="button" className="text-small font-semibold text-prune underline-offset-2 hover:underline" onClick={() => onModeleEnregistre(m.document)}>
                    Utiliser
                  </button>
                  <button type="button" className="text-small text-ink-muted underline-offset-2 hover:text-alerte hover:underline" onClick={() => onSupprimerModele(m)}>
                    Supprimer<span className="sr-only"> {m.nom}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Groupe>

      <Groupe titre="Format">
        <Choix<FormatVisuel>
          libelle="Où le publier"
          valeur={r.format}
          onChange={(format) => onReglages({ format })}
          options={(Object.keys(FORMATS) as FormatVisuel[]).map((f) => ({ valeur: f, libelle: FORMATS[f].libelle }))}
        />
        <p className="-mt-2 text-small text-ink-muted">{FORMATS[r.format].usage}.</p>
      </Groupe>

      <Groupe titre="Couleurs">
        <div role="radiogroup" aria-label="Couleurs" className="grid grid-cols-4 gap-2">
          {[paletteDe("atelier", donnees.teinte), ...PALETTES].map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={r.palette === p.id}
              onClick={() => onReglages({ palette: p.id })}
              className={cx(
                "flex flex-col items-center gap-1.5 rounded-md border-2 px-1 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                r.palette === p.id ? "border-prune" : "border-line hover:border-ink-muted",
              )}
            >
              <span aria-hidden="true" className="flex size-9 overflow-hidden rounded-full border border-line">
                <span className="h-full w-1/2" style={{ backgroundColor: p.fond }} />
                <span className="h-full w-1/2" style={{ backgroundColor: p.accent }} />
              </span>
              <span className="text-[11px] leading-tight text-ink">{p.nom}</span>
            </button>
          ))}
        </div>
      </Groupe>

      {modele.photo && (
        <Groupe titre={modele.photo2 ? "Photos" : "Photo"}>
          {(modele.photo2 ? (["photo", "photo2"] as const) : (["photo"] as const)).map((role) => {
            const source = role === "photo" ? r.photo : r.photo2;
            const libelle = modele.photo2 ? (role === "photo" ? "Avant" : "Après") : "Photo";
            return (
              <div key={role} className="flex items-center gap-3">
                <span className="block size-16 flex-none overflow-hidden rounded-md bg-nude">
                  {source && <img src={photoDe(source)?.vignette ?? source} alt="" className="h-full w-full object-cover" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-small font-semibold text-ink">{libelle}</p>
                  <p className="truncate text-small text-ink-muted">{source ? (photoDe(source)?.legende || "Photo choisie") : "Aucune photo"}</p>
                </div>
                <button type="button" className={cx(boutonSecondaire, "h-10 text-small")} onClick={() => onPhoto(role)}>
                  {source ? "Changer" : "Choisir"}
                  <span className="sr-only"> : {libelle.toLowerCase()}</span>
                </button>
              </div>
            );
          })}
        </Groupe>
      )}

      <Groupe titre="Textes">
        {type === "carte" ? (
          <>
            <Champ libelle="Titre" value={r.titre} maxLength={60} placeholder={donnees.nomAtelier} onChange={(e) => onReglages({ titre: e.target.value })} />
            <Champ libelle="Sur-titre" facultatif value={r.sousTitre} maxLength={60} placeholder="Carte des prestations" onChange={(e) => onReglages({ sousTitre: e.target.value })} />
          </>
        ) : (
          <Champ
            libelle="Légende"
            facultatif
            value={r.legende}
            maxLength={80}
            placeholder={photoDe(r.photo)?.legende || "Exemple : Pose gel, nude et chrome"}
            onChange={(e) => onReglages({ legende: e.target.value })}
          />
        )}
      </Groupe>

      {type === "carte" && (
        <Groupe titre="Prestations">
          <Interrupteur actif={toutes} onChange={(v) => onReglages({ prestations: v ? [] : donnees.prestations.map((p) => p.id) })} libelle="Toutes mes prestations en ligne" />
          {!toutes && (
            <ul aria-label="Prestations du visuel" className="grid gap-1 rounded-md border border-line p-2">
              {donnees.prestations.map((p) => (
                <li key={p.id}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-sm px-2 py-1.5 hover:bg-surface">
                    <input type="checkbox" checked={r.prestations.includes(p.id)} onChange={() => basculerPrestation(p.id)} className="size-4 accent-prune" />
                    <span className="min-w-0 flex-1 truncate text-small text-ink">{p.nom}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {donnees.prestations.length === 0 && <p className="text-small text-ink-muted">Aucune prestation en ligne : ajoutez-en dans Prestations.</p>}
        </Groupe>
      )}

      <Groupe titre="Comptes Instagram">
        <BlocComptes type={type} reglages={r} onReglages={onReglages} comptes={comptes} donnees={donnees} />
      </Groupe>
    </div>
  );
}

/** @ de l'atelier et @ de la cliente : remplis automatiquement, modifiables. Partagé avec le mode libre. */
export function BlocComptes({
  type,
  reglages,
  onReglages,
  comptes,
  donnees,
}: {
  type: TypeVisuel;
  reglages?: ReglagesRapides;
  onReglages?: (modif: Partial<ReglagesRapides>) => void;
  comptes: Comptes;
  donnees: DonneesStudio;
}) {
  return (
    <div className="grid gap-4">
      {reglages && onReglages && <Interrupteur compact actif={reglages.atelier} onChange={(atelier) => onReglages({ atelier })} libelle="Afficher votre compte" />}
      <Champ
        libelle="Votre compte Instagram"
        value={comptes.atelier}
        maxLength={40}
        placeholder="votre.compte"
        onChange={(e) => comptes.onAtelier(e.target.value)}
        aide={comptes.atelierDeReglages ? "Repris de vos Réglages." : "Notez-le aussi dans Réglages pour le retrouver ici à chaque fois."}
      />

      {type === "photo" && (
        <div className="grid gap-3 rounded-md bg-surface p-3">
          {reglages && onReglages && <Interrupteur compact actif={reglages.cliente} onChange={(cliente) => onReglages({ cliente })} libelle="Afficher le compte de la cliente" />}
          <ChampSelect
            libelle="Cliente"
            facultatif
            value={comptes.clienteId ?? ""}
            onChange={(e) => comptes.onClienteId(e.target.value || null)}
            options={[{ valeur: "", libelle: "Aucune fiche" }, ...donnees.clientes.map((c) => ({ valeur: c.id, libelle: c.nom }))]}
          />
          <Champ
            libelle="Son compte"
            value={comptes.cliente}
            maxLength={40}
            placeholder="son.compte"
                onChange={(e) => comptes.onCliente(e.target.value)}
            aide={comptes.clienteId && !comptes.clienteAMemoriser && comptes.cliente ? "Repris de sa fiche." : undefined}
          />
          {comptes.clienteId && comptes.clienteAMemoriser && (
            <button
              type="button"
              className={cx(boutonSecondaire, "h-10 justify-self-start text-small")}
              onClick={comptes.onMemoriser}
              disabled={comptes.memorisation === "envoi"}
            >
              {comptes.memorisation === "envoi" ? "Enregistrement…" : "Noter ce compte sur sa fiche"}
            </button>
          )}
          <p aria-live="polite" className={cx("text-small", comptes.memorisation === "erreur" ? "text-alerte" : "text-sauge")}>
            {comptes.memorisation === "fait" ? "Noté sur sa fiche : il sera repris automatiquement." : comptes.memorisation === "erreur" ? "Le compte n'a pas pu être noté sur sa fiche." : ""}
          </p>
        </div>
      )}
    </div>
  );
}
