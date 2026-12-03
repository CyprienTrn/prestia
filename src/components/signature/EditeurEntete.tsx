import { useId } from "react";
import { cx } from "@/components/espace/EspaceUI";
import { Champ, ChampSelect, Interrupteur, ZoneTexte } from "@/components/espace/Formulaire";
import { ChoixPhoto, Segments } from "@/components/signature/controles";
import type { PagePublique } from "@/lib/pagePubliqueService";
import {
  DISPOSITIONS_ENTETE,
  LIMITES,
  OPTIONS_ENTETE,
  changerDisposition,
  nomSection,
  type ConfigSignature,
  type DispositionEntete,
  type EnteteSignature,
} from "@/lib/pageSignature";

type Props = { config: ConfigSignature; onChange: (config: ConfigSignature) => void; page: PagePublique };

export function EditeurEntete({ config, onChange, page }: Props) {
  const { entete, annonce } = config;
  const maj = (modif: Partial<EnteteSignature>) => onChange({ ...config, entete: { ...entete, ...modif } });
  const lieu = [page.quartier, page.ville].filter(Boolean).join(", ");
  const options = OPTIONS_ENTETE[entete.disposition];
  const description = DISPOSITIONS_ENTETE.find((d) => d.valeur === entete.disposition)?.description;
  const idDescription = useId();
  // Le second bouton peut mener à toute section visible, sauf les prestations (c'est déjà le rôle du premier).
  const cibles = config.sections.filter((s) => s.visible && s.type !== "prestations");

  return (
    <div className="grid gap-6">
      <fieldset>
        <legend className="text-small font-semibold text-ink">Disposition</legend>
        <div role="radiogroup" aria-label="Disposition de l'en-tête" aria-describedby={idDescription} className="mt-2 grid grid-cols-3 gap-2">
          {DISPOSITIONS_ENTETE.map((d) => {
            const actif = entete.disposition === d.valeur;
            return (
              <button
                key={d.valeur}
                type="button"
                role="radio"
                aria-checked={actif}
                onClick={() => onChange(changerDisposition(config, d.valeur))}
                className={cx(
                  "rounded-md border-2 p-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                  actif ? "border-prune bg-prune-soft/50" : "border-line bg-raised hover:border-ink-muted",
                )}
              >
                <Miniature disposition={d.valeur} teinte={config.style.teinte} />
                <span className="mt-1.5 block text-[12px] font-semibold leading-tight text-ink">{d.libelle}</span>
              </button>
            );
          })}
        </div>
        <p id={idDescription} className="mt-2 text-small text-ink-muted">
          {description}
        </p>
        {options.photo === "plusieurs" && page.realisations.length === 0 && (
          <p className="mt-1 text-small text-ink-muted">Sans photo dans votre portfolio, l'en-tête épuré s'affiche à la place.</p>
        )}
      </fieldset>

      {options.photo === "une" && (
        <ChoixPhoto libelle="Photo de l'en-tête" realisations={page.realisations} valeur={entete.photoId} onChange={(photoId) => maj({ photoId })} />
      )}
      {options.photo === "plusieurs" && (
        <p className="rounded-md bg-surface px-4 py-3 text-small text-ink-muted">
          Les photos viennent de votre portfolio, celles à la une en premier.
        </p>
      )}

      <section aria-labelledby="titre-mise-en-forme" className="grid gap-4">
        <h3 id="titre-mise-en-forme" className="text-small font-semibold text-ink">
          Mise en forme
        </h3>
        {options.alignement && (
          <Segments
            libelle="Alignement du texte"
            valeur={entete.alignement}
            onChange={(alignement) => maj({ alignement })}
            options={[
              { valeur: "gauche", libelle: "À gauche" },
              { valeur: "centre", libelle: "Centré" },
            ]}
          />
        )}
        {options.cote && (
          <Segments
            libelle="Côté de la photo"
            valeur={entete.cotePhoto}
            onChange={(cotePhoto) => maj({ cotePhoto })}
            options={[
              { valeur: "gauche", libelle: "À gauche" },
              { valeur: "droite", libelle: "À droite" },
            ]}
          />
        )}
        {options.forme && (
          <Segments
            libelle="Forme de la photo"
            valeur={entete.formePhoto}
            onChange={(formePhoto) => maj({ formePhoto })}
            options={[
              { valeur: "rectangle", libelle: "Rectangle", apercu: <span aria-hidden="true" className="h-4 w-3 rounded-[3px] border-2 border-current" /> },
              { valeur: "arche", libelle: "Arche", apercu: <span aria-hidden="true" className="h-4 w-3 rounded-t-full border-2 border-current" /> },
              { valeur: "cercle", libelle: "Cercle", apercu: <span aria-hidden="true" className="size-4 rounded-full border-2 border-current" /> },
            ]}
          />
        )}
        {options.hauteur && (
          <Segments
            libelle="Hauteur"
            valeur={entete.hauteur}
            onChange={(hauteur) => maj({ hauteur })}
            options={[
              { valeur: "compacte", libelle: "Compacte" },
              { valeur: "normale", libelle: "Normale" },
              { valeur: "ecran", libelle: "Tout l'écran" },
            ]}
          />
        )}
        {options.voile && (
          <Segments
            libelle="Assombrir la photo"
            valeur={entete.voile}
            onChange={(voile) => maj({ voile })}
            options={[
              { valeur: "leger", libelle: "Légèrement" },
              { valeur: "moyen", libelle: "Moyennement" },
              { valeur: "fort", libelle: "Fortement" },
            ]}
          />
        )}
        <Segments
          libelle="Taille du titre"
          valeur={entete.tailleTitre}
          onChange={(tailleTitre) => maj({ tailleTitre })}
          options={[
            { valeur: "s", libelle: "Discret" },
            { valeur: "m", libelle: "Moyen" },
            { valeur: "l", libelle: "Grand" },
            { valeur: "xl", libelle: "Très grand" },
          ]}
        />
      </section>

      <section aria-labelledby="titre-textes" className="grid gap-3">
        <h3 id="titre-textes" className="text-small font-semibold text-ink">
          Textes
        </h3>
        <Champ
          libelle="Petit titre"
          facultatif
          value={entete.surtitre}
          maxLength={LIMITES.surtitre}
          placeholder={["Prothésiste ongulaire", lieu].filter(Boolean).join(" · ")}
          onChange={(e) => maj({ surtitre: e.target.value })}
        />
        <Champ
          libelle="Grand titre"
          value={entete.titre}
          maxLength={LIMITES.titreEntete}
          placeholder={page.nomAtelier}
          onChange={(e) => maj({ titre: e.target.value })}
        />
        <ZoneTexte
          libelle="Accroche"
          facultatif
          value={entete.accroche}
          maxLength={LIMITES.accroche}
          rows={3}
          placeholder={page.description || "Une phrase qui donne envie de réserver."}
          onChange={(e) => maj({ accroche: e.target.value })}
        />
        <Champ
          libelle="Texte du bouton"
          value={entete.bouton}
          maxLength={LIMITES.bouton}
          onChange={(e) => maj({ bouton: e.target.value })}
          onBlur={(e) => !e.target.value.trim() && maj({ bouton: "Réserver" })}
        />
      </section>

      <section aria-labelledby="titre-second-bouton" className="grid gap-3 rounded-md border border-line p-4">
        <h3 id="titre-second-bouton" className="font-semibold text-ink">
          Second bouton
        </h3>
        <Interrupteur
          actif={entete.boutonSecondaire.actif}
          onChange={(actif) => maj({ boutonSecondaire: { ...entete.boutonSecondaire, actif } })}
          libelle="Ajouter un second bouton"
          description="Pour mener directement à vos réalisations, à votre histoire, à vos tarifs…"
        />
        {entete.boutonSecondaire.actif && (
          <>
            <Champ
              libelle="Texte du second bouton"
              value={entete.boutonSecondaire.texte}
              maxLength={LIMITES.bouton}
              onChange={(e) => maj({ boutonSecondaire: { ...entete.boutonSecondaire, texte: e.target.value } })}
            />
            {cibles.length > 0 ? (
              <ChampSelect
                libelle="Le second bouton mène à"
                value={cibles.some((s) => s.id === entete.boutonSecondaire.cible) ? entete.boutonSecondaire.cible : ""}
                onChange={(e) => maj({ boutonSecondaire: { ...entete.boutonSecondaire, cible: e.target.value } })}
                options={[{ valeur: "", libelle: "Choisissez une section" }, ...cibles.map((s) => ({ valeur: s.id, libelle: nomSection(s) }))]}
                erreur={cibles.some((s) => s.id === entete.boutonSecondaire.cible) ? undefined : "Choisissez une section : sans elle, le second bouton n'est pas affiché."}
              />
            ) : (
              <p className="text-small text-ink-muted">Affichez au moins une autre section que les prestations pour y mener.</p>
            )}
          </>
        )}
      </section>

      <div className="grid gap-3 rounded-md bg-surface p-4">
        <Interrupteur compact actif={entete.afficherSpecialites} onChange={(v) => maj({ afficherSpecialites: v })} libelle="Afficher mes spécialités" />
        <Interrupteur
          compact
          actif={entete.afficherProchaineDispo}
          onChange={(v) => maj({ afficherProchaineDispo: v })}
          libelle="Afficher ma prochaine disponibilité"
        />
      </div>

      <section aria-labelledby="titre-annonce" className="grid gap-3 rounded-md border border-line p-4">
        <h3 id="titre-annonce" className="font-semibold text-ink">
          Bandeau d'annonce
        </h3>
        <Interrupteur
          actif={annonce.active}
          onChange={(active) => onChange({ ...config, annonce: { ...annonce, active } })}
          libelle="Afficher un bandeau en haut de la page"
          description="Une offre, des congés, une nouveauté…"
        />
        {annonce.active && (
          <>
            <Champ
              libelle="Texte du bandeau"
              value={annonce.texte}
              maxLength={LIMITES.annonce}
              placeholder="−10 % sur les poses jusqu'au 20 décembre"
              onChange={(e) => onChange({ ...config, annonce: { ...annonce, texte: e.target.value } })}
            />
            <Segments
              libelle="Couleur du bandeau"
              valeur={annonce.style}
              onChange={(style) => onChange({ ...config, annonce: { ...annonce, style } })}
              options={[
                { valeur: "teinte", libelle: "Ma couleur" },
                { valeur: "sombre", libelle: "Sombre" },
                { valeur: "doux", libelle: "Doux" },
              ]}
            />
          </>
        )}
      </section>
    </div>
  );
}

/** Petite maquette de chaque disposition. */
function Miniature({ disposition, teinte }: { disposition: DispositionEntete; teinte: string }) {
  const ligne = (largeur: string, couleur = "bg-ink/70", hauteur = "h-1.5") => <span className={cx("block rounded-full", largeur, couleur, hauteur)} />;
  const degrade = "bg-gradient-to-br from-corail/70 to-prune/70";
  const photo = (classe = "") => <span className={cx("block h-full w-full rounded-[4px]", degrade, classe)} />;
  const bouton = <span className="mt-0.5 block h-1.5 w-5 rounded-full" style={{ backgroundColor: teinte }} />;
  return (
    <span aria-hidden="true" className="relative block aspect-[16/11] overflow-hidden rounded-[5px] bg-surface p-1.5">
      {disposition === "vitrine" && (
        <span className="grid h-full grid-cols-[1fr_0.8fr] items-center gap-1.5">
          <span className="grid gap-1">
            {ligne("w-full", "bg-ink/80", "h-1.5")}
            {ligne("w-3/4", "bg-ink/50", "h-1")}
            {bouton}
          </span>
          {photo()}
        </span>
      )}
      {disposition === "couverture" && (
        <span className={cx("absolute inset-0 flex flex-col justify-end gap-1 p-1.5", "bg-gradient-to-br from-corail/80 to-prune")}>
          {ligne("w-2/3", "bg-white", "h-1.5")}
          {ligne("w-1/2", "bg-white/80", "h-1")}
        </span>
      )}
      {disposition === "scindee" && (
        <span className="absolute inset-0 grid grid-cols-2">
          <span className="flex flex-col justify-center gap-1 p-1.5">
            {ligne("w-full", "bg-ink/80", "h-1.5")}
            {ligne("w-2/3", "bg-ink/50", "h-1")}
            {bouton}
          </span>
          <span className={cx("block h-full", degrade)} />
        </span>
      )}
      {disposition === "carte" && (
        <span className={cx("absolute inset-0 flex items-end p-1.5", "bg-gradient-to-br from-corail/70 to-prune/80")}>
          <span className="grid w-3/5 gap-1 rounded-[3px] bg-raised p-1">
            {ligne("w-full", "bg-ink/80", "h-1.5")}
            {ligne("w-2/3", "bg-ink/50", "h-1")}
          </span>
        </span>
      )}
      {disposition === "mosaique" && (
        <span className="grid h-full grid-cols-2 items-center gap-1.5">
          <span className="grid gap-1">
            {ligne("w-full", "bg-ink/80", "h-1.5")}
            {ligne("w-2/3", "bg-ink/50", "h-1")}
            {bouton}
          </span>
          <span className="grid h-full grid-cols-2 gap-0.5">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={cx("block rounded-[2px]", degrade, i % 2 === 1 && "translate-y-1")} />
            ))}
          </span>
        </span>
      )}
      {disposition === "centree" && (
        <span className="flex h-full flex-col items-center gap-1">
          {ligne("w-2/3", "bg-ink/80", "h-1.5")}
          {ligne("w-1/2", "bg-ink/50", "h-1")}
          <span className="mt-auto grid w-full grid-cols-3 gap-0.5">
            {[0, 1, 2].map((i) => (
              <span key={i} className={cx("block h-5 rounded-[2px]", degrade)} />
            ))}
          </span>
        </span>
      )}
      {disposition === "magazine" && (
        <span className="flex h-full flex-col gap-1">
          {ligne("w-full", "bg-ink/85", "h-2.5")}
          {ligne("w-1/2", "bg-ink/50", "h-1")}
          <span className={cx("mt-auto block h-5 w-full rounded-[2px]", degrade)} />
        </span>
      )}
      {disposition === "portrait" && (
        <span className="flex h-full flex-col items-center justify-center gap-1">
          <span className={cx("block size-5 rounded-full", degrade)} />
          {ligne("w-2/3", "bg-ink/80", "h-1.5")}
          {ligne("w-1/3", "bg-ink/50", "h-1")}
        </span>
      )}
      {disposition === "epuree" && (
        <span className="flex h-full flex-col justify-center gap-1">
          {ligne("w-full", "bg-ink/85", "h-2.5")}
          {ligne("w-2/3", "bg-ink/85", "h-2.5")}
          <span className="mt-1 block h-px w-full bg-ink/20" />
        </span>
      )}
    </span>
  );
}
