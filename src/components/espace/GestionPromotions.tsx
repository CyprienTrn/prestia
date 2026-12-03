import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Badge, IconeCorbeille, IconeCrayon, IconePlus, boutonAlertePlein, boutonIconeDiscret, boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { Champ, Interrupteur, Intertitre, Panneau } from "@/components/espace/Formulaire";
import { BadgePromo, PrixPromo } from "@/components/promotions/PrixPromo";
import { formatPrix } from "@/lib/affichage";
import type { Prestation } from "@/lib/prestationsService";
import {
  LIBELLES_STATUT,
  LIMITES_PROMO,
  MOTIFS_SUGGERES,
  brouillonDepuis,
  brouillonVide,
  estModifiable,
  finDepuisSaisie,
  libellePeriode,
  libelleRemise,
  lireValeur,
  remise,
  statutPromotion,
  validerPromotion,
  versPromotion,
  type BrouillonPromotion,
  type Promotion,
  type StatutPromotion,
} from "@/lib/promotions";
import { arreterPromotion, enregistrerPromotion, supprimerPromotion } from "@/lib/promotionsService";

/** Clé du cache des promotions du pro. */
export const clePromotions = (proId: string) => ["promotions", proId] as const;

type Edition = { promotion: Promotion | null; brouillon: BrouillonPromotion };

const ORDRE_GROUPES: Array<{ titre: string; statuts: StatutPromotion[] }> = [
  { titre: "En cours", statuts: ["en-cours"] },
  { titre: "Programmées", statuts: ["programmee"] },
  { titre: "Terminées", statuts: ["terminee", "arretee"] },
];

const TON_STATUT: Record<StatutPromotion, "sauge" | "prune" | "contour"> = {
  "en-cours": "sauge",
  programmee: "prune",
  terminee: "contour",
  arretee: "contour",
};

/** Onglet « Promotions » de la page Prestations. */
export function GestionPromotions({ proId, prestations, promotions }: { proId: string; prestations: Prestation[]; promotions: Promotion[] }) {
  const [edition, setEdition] = useState<Edition | null>(null);
  const maintenant = new Date();
  const nouvelle = () => setEdition({ promotion: null, brouillon: brouillonVide() });

  const groupes = ORDRE_GROUPES.map((g) => ({
    ...g,
    promotions: promotions.filter((p) => g.statuts.includes(statutPromotion(p, maintenant))),
  })).filter((g) => g.promotions.length > 0);

  return (
    <div className="mt-6">
      {promotions.length === 0 ? (
        <section className="max-w-3xl rounded-lg bg-nude p-6 sm:p-8">
          <h2 className="font-display text-title-2 text-ink">Aucune promotion pour le moment</h2>
          <p className="mt-2 text-ink">
            Une réduction pour Noël, une offre de lancement, un creux à remplir… Choisissez la remise, les prestations concernées
            et la période : la promotion démarre et s'arrête toute seule, et vous pouvez l'arrêter à tout moment.
          </p>
          <div className="mt-5">
            <BoutonCreer onClick={nouvelle} />
          </div>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xl text-small text-ink-muted">
              Le prix réduit s'applique aux réservations faites pendant la promotion. Si plusieurs promotions touchent une prestation,
              la plus avantageuse pour le client s'applique.
            </p>
            <BoutonCreer onClick={nouvelle} />
          </div>
          <div className="mt-6 space-y-8">
            {groupes.map((g) => (
              <section key={g.titre} aria-labelledby={`promos-${g.statuts[0]}`}>
                <h2 id={`promos-${g.statuts[0]}`} className="mb-3 font-display text-title-2 text-ink">
                  {g.titre}
                </h2>
                <ul className="grid gap-3 xl:grid-cols-2">
                  {g.promotions.map((p) => (
                    <CartePromotion
                      key={p.id}
                      proId={proId}
                      promotion={p}
                      prestations={prestations}
                      maintenant={maintenant}
                      onModifier={() => setEdition({ promotion: p, brouillon: brouillonDepuis(p) })}
                      onReutiliser={() => {
                        const vide = brouillonVide();
                        setEdition({ promotion: null, brouillon: { ...brouillonDepuis(p), debut: vide.debut, fin: vide.fin } });
                      }}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}

      {edition && (
        <PromotionPanneau
          key={edition.promotion?.id ?? "nouvelle"}
          proId={proId}
          prestations={prestations}
          promotion={edition.promotion}
          depart={edition.brouillon}
          onFermer={() => setEdition(null)}
        />
      )}
    </div>
  );
}

function BoutonCreer({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" onClick={onClick}>
      <span className="inline-flex items-center gap-2">
        <IconePlus taille={18} />
        Créer une promotion
      </span>
    </Button>
  );
}

/* ================================================================== */
/* Carte d'une promotion                                               */
/* ================================================================== */

function CartePromotion({
  proId,
  promotion,
  prestations,
  maintenant,
  onModifier,
  onReutiliser,
}: {
  proId: string;
  promotion: Promotion;
  prestations: Prestation[];
  maintenant: Date;
  onModifier: () => void;
  onReutiliser: () => void;
}) {
  const queryClient = useQueryClient();
  const [confirmation, setConfirmation] = useState<"arret" | "suppression" | null>(null);
  const statut = statutPromotion(promotion, maintenant);
  const modifiable = estModifiable(promotion, maintenant);
  const invalider = () => {
    void queryClient.invalidateQueries({ queryKey: clePromotions(proId) });
    setConfirmation(null);
  };
  const arreter = useMutation({ mutationFn: () => arreterPromotion(promotion.id), onSuccess: invalider });
  const supprimer = useMutation({ mutationFn: () => supprimerPromotion(promotion.id), onSuccess: invalider });

  const concernees = promotion.toutesPrestations ? prestations : prestations.filter((p) => promotion.prestations.includes(p.id));
  const exemple = concernees.find((p) => remise(p.prixCentimes, promotion.type, promotion.valeur) > 0);
  const cible = promotion.toutesPrestations
    ? "Toute la carte"
    : concernees.length === 0
      ? "Prestations retirées de la carte"
      : concernees.map((p) => p.nom).join(", ");

  return (
    <li aria-label={`Promotion ${promotion.motif}`} className={cx("rounded-md border bg-raised p-4", modifiable ? "border-line" : "border-dashed border-line bg-surface")}>
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={cx(
            "flex h-14 min-w-14 flex-none items-center justify-center rounded-b-[12px] rounded-t-[22px] px-2 font-display text-title-2 tabular-nums",
            modifiable ? "bg-corail text-ink" : "bg-nude text-ink-muted",
          )}
        >
          {libelleRemise(promotion.type, promotion.valeur)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold text-ink">{promotion.motif}</p>
            <Badge ton={TON_STATUT[statut]}>{LIBELLES_STATUT[statut]}</Badge>
          </div>
          <p className="text-small text-ink-muted">{libellePeriode(promotion, maintenant)}</p>
          <p className="mt-1 line-clamp-2 text-small text-ink">{cible}</p>
          {exemple && modifiable && (
            <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-small text-ink-muted">
              <span>{exemple.nom} :</span>
              <PrixPromo
                prixCentimes={exemple.prixCentimes - remise(exemple.prixCentimes, promotion.type, promotion.valeur)}
                promo={{ prixInitialCentimes: exemple.prixCentimes, motif: promotion.motif, type: promotion.type, valeur: promotion.valeur, fin: promotion.fin }}
              />
            </p>
          )}
        </div>
      </div>

      {confirmation ? (
        <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md bg-nude px-3 py-3">
          <div className="min-w-0 flex-1 text-small text-ink">
            {confirmation === "arret"
              ? statut === "programmee"
                ? "Annuler cette promotion ? Elle ne démarrera pas."
                : "Arrêter cette promotion maintenant ? Les prochaines réservations seront au prix habituel."
              : "Supprimer cette promotion ? Les rendez-vous déjà pris gardent leur prix."}
            {(arreter.isError || supprimer.isError) && (
              <p className="mt-1 text-alerte">{(arreter.error ?? supprimer.error)?.message}</p>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" className={boutonSecondaire} onClick={() => setConfirmation(null)}>
              Garder
            </button>
            <button
              type="button"
              className={boutonAlertePlein}
              disabled={arreter.isPending || supprimer.isPending}
              onClick={() => (confirmation === "arret" ? arreter.mutate() : supprimer.mutate())}
            >
              {confirmation === "arret" ? (statut === "programmee" ? "Annuler la promotion" : "Arrêter") : "Supprimer"}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-1 border-t border-line pt-3">
          {modifiable ? (
            <>
              <button type="button" className={lienAction} onClick={() => setConfirmation("arret")}>
                {statut === "programmee" ? "Annuler" : "Arrêter maintenant"}
              </button>
              <button type="button" className={lienAction} onClick={onModifier}>
                <IconeCrayon taille={16} /> Modifier
              </button>
            </>
          ) : (
            <button type="button" className={lienAction} onClick={onReutiliser}>
              <IconePlus taille={16} /> Réutiliser
            </button>
          )}
          <button type="button" aria-label={`Supprimer ${promotion.motif}`} className={cx(boutonIconeDiscret, "hover:text-alerte")} onClick={() => setConfirmation("suppression")}>
            <IconeCorbeille taille={18} />
          </button>
        </div>
      )}
    </li>
  );
}

const lienAction =
  "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-small font-semibold text-prune transition-colors hover:bg-prune-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune";

/* ================================================================== */
/* Création et modification                                            */
/* ================================================================== */

function PromotionPanneau({
  proId,
  prestations,
  promotion,
  depart,
  onFermer,
}: {
  proId: string;
  prestations: Prestation[];
  promotion: Promotion | null;
  depart: BrouillonPromotion;
  onFermer: () => void;
}) {
  const queryClient = useQueryClient();
  const [b, setB] = useState(depart);
  const [tentee, setTentee] = useState(false);
  const maj = (modif: Partial<BrouillonPromotion>) => setB((actuel) => ({ ...actuel, ...modif }));
  const enCours = promotion !== null && statutPromotion(promotion) === "en-cours";
  const erreurs = validerPromotion(b, prestations, { debutDejaPasse: enCours });
  const valide = Object.keys(erreurs).length === 0;

  const enregistrer = useMutation({
    mutationFn: () => enregistrerPromotion(proId, versPromotion(b, new Date(), enCours ? promotion.debut : undefined), promotion?.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: clePromotions(proId) });
      onFermer();
    },
  });

  function soumettre(event: FormEvent) {
    event.preventDefault();
    setTentee(true);
    if (valide) enregistrer.mutate();
  }

  const montrer = (cle: keyof typeof erreurs) => (tentee ? erreurs[cle] : undefined);
  const valeur = lireValeur(b.type, b.valeur);
  const cibles = b.toutesPrestations ? prestations : prestations.filter((p) => b.prestations.includes(p.id));
  const apercu = cibles.find((p) => p.visible) ?? cibles[0];

  return (
    <Panneau
      titre={promotion ? "Modifier la promotion" : "Nouvelle promotion"}
      sousTitre="Elle démarre et s'arrête toute seule aux dates choisies."
      onFermer={onFermer}
      onSubmit={soumettre}
      pied={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="alert" className="min-h-[18px] text-small text-alerte">
            {enregistrer.isError ? enregistrer.error.message : tentee && !valide ? "Vérifiez les champs signalés." : null}
          </p>
          <div className="ml-auto flex gap-2">
            <button type="button" className={boutonSecondaire} onClick={onFermer}>
              Annuler
            </button>
            <Button type="submit" disabled={enregistrer.isPending}>
              {enregistrer.isPending ? "Enregistrement…" : promotion ? "Enregistrer" : "Créer la promotion"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        <section className="space-y-3">
          <Champ
            libelle="Motif"
            aide="Il s'affiche à côté du prix, sur votre page."
            value={b.motif}
            maxLength={LIMITES_PROMO.motif}
            placeholder="Noël, offre de lancement…"
            onChange={(e) => maj({ motif: e.target.value })}
            erreur={montrer("motif")}
          />
          <div className="flex flex-wrap gap-2" role="group" aria-label="Motifs suggérés">
            {MOTIFS_SUGGERES.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={b.motif === m}
                onClick={() => maj({ motif: m })}
                className={cx(
                  "h-9 rounded-full border px-3 text-small transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                  b.motif === m ? "border-prune bg-prune-soft font-semibold text-prune" : "border-line bg-surface text-ink hover:bg-nude",
                )}
              >
                {m}
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <Intertitre>Remise</Intertitre>
          <div role="radiogroup" aria-label="Type de remise" className="inline-flex rounded-full bg-nude p-1">
            {(
              [
                ["pourcentage", "En pourcentage"],
                ["montant", "Montant en euros"],
              ] as const
            ).map(([type, libelle]) => (
              <button
                key={type}
                type="button"
                role="radio"
                aria-checked={b.type === type}
                onClick={() => maj({ type, valeur: "" })}
                className={cx(
                  "h-9 rounded-full px-4 text-small transition-colors",
                  b.type === type ? "bg-raised font-semibold text-ink shadow-card" : "text-ink-muted hover:text-ink",
                )}
              >
                {libelle}
              </button>
            ))}
          </div>
          <Champ
            libelle={b.type === "pourcentage" ? "Pourcentage de réduction" : "Montant retiré"}
            inputMode={b.type === "pourcentage" ? "numeric" : "decimal"}
            value={b.valeur}
            placeholder={b.type === "pourcentage" ? "20" : "5"}
            suffixe={b.type === "pourcentage" ? "%" : "€"}
            onChange={(e) => maj({ valeur: e.target.value })}
            erreur={montrer("valeur")}
            className="max-w-[200px] tabular-nums"
          />
        </section>

        <section className="space-y-3">
          <Intertitre>Prestations concernées</Intertitre>
          <Interrupteur actif={b.toutesPrestations} onChange={(toutesPrestations) => maj({ toutesPrestations })} libelle="Toute la carte" description="Y compris les prestations ajoutées pendant la promotion." />
          {!b.toutesPrestations && (
            <fieldset>
              <legend className="sr-only">Choisir les prestations</legend>
              {prestations.length === 0 ? (
                <p className="text-small text-ink-muted">Votre carte est vide.</p>
              ) : (
                <ul className="divide-y divide-line overflow-hidden rounded-md border border-line bg-raised">
                  {prestations.map((p) => {
                    const choisie = b.prestations.includes(p.id);
                    const r = valeur ? remise(p.prixCentimes, b.type, valeur) : 0;
                    return (
                      <li key={p.id}>
                        <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={choisie}
                            onChange={() => maj({ prestations: choisie ? b.prestations.filter((id) => id !== p.id) : [...b.prestations, p.id] })}
                            className="size-4 accent-[#7A2E4D]"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-ink">{p.nom}</span>
                            {!p.visible && <span className="text-label text-ink-muted">Masquée sur votre page</span>}
                          </span>
                          {choisie && r > 0 ? (
                            <PrixPromo prixCentimes={p.prixCentimes - r} promo={{ prixInitialCentimes: p.prixCentimes, motif: b.motif, type: b.type, valeur: valeur!, fin: null }} />
                          ) : (
                            <span className="tabular-nums text-ink-muted">{formatPrix(p.prixCentimes)}</span>
                          )}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
              {montrer("prestations") && <p className="mt-2 text-small text-alerte">{montrer("prestations")}</p>}
            </fieldset>
          )}
        </section>

        <section className="space-y-3">
          <Intertitre description="Elle démarre à minuit le premier jour (tout de suite si c'est aujourd'hui) et s'arrête à minuit après le dernier jour.">
            Période
          </Intertitre>
          <div className="grid gap-3 sm:grid-cols-2">
            <Champ
              libelle="Premier jour"
              type="date"
              value={b.debut}
              disabled={enCours}
              aide={enCours ? "La promotion a déjà commencé." : undefined}
              onChange={(e) => maj({ debut: e.target.value })}
              erreur={montrer("debut")}
            />
            {!b.sansFin && (
              <Champ libelle="Dernier jour" type="date" value={b.fin} min={b.debut} onChange={(e) => maj({ fin: e.target.value })} erreur={montrer("fin")} />
            )}
          </div>
          <Interrupteur
            compact
            actif={b.sansFin}
            onChange={(sansFin) => maj({ sansFin })}
            libelle="Sans date de fin"
            description={b.sansFin ? "Elle dure jusqu'à ce que vous l'arrêtiez." : undefined}
          />
        </section>

        {apercu && valeur && !erreurs.valeur && b.motif.trim() && (
          <Apercu>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-ink">{apercu.nom}</p>
                <BadgePromo
                  className="mt-1"
                  promo={{ motif: b.motif.trim(), type: b.type, valeur, fin: b.sansFin ? null : finDepuisSaisie(b.fin) }}
                />
              </div>
              <PrixPromo
                prixCentimes={apercu.prixCentimes - remise(apercu.prixCentimes, b.type, valeur)}
                promo={{ prixInitialCentimes: apercu.prixCentimes, motif: b.motif, type: b.type, valeur, fin: null }}
              />
            </div>
          </Apercu>
        )}
      </div>
    </Panneau>
  );
}

function Apercu({ children }: { children: ReactNode }) {
  return (
    <section aria-label="Aperçu sur votre page" className="rounded-lg border border-line bg-surface p-4">
      <p className="mb-3 text-label uppercase tracking-[0.14em] text-ink-muted">Aperçu sur votre page</p>
      {children}
    </section>
  );
}
