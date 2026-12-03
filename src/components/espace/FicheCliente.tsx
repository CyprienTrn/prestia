import { useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Badge,
  IconeCadenas,
  IconeChevronGauche,
  IconeCoche,
  IconeCrayon,
  IconeMail,
  IconeTelephone,
  boutonSecondaire,
  cx,
} from "@/components/espace/EspaceUI";
import { Champ, ChoixMultiple, ChoixUnique, ZoneTexte } from "@/components/espace/Formulaire";
import { PhotosCliente } from "@/components/espace/PhotosCliente";
import { useSauvegardeAuto, type StatutSauvegarde } from "@/hooks/useSauvegardeAuto";
import {
  enregistrerSuivi,
  getHistoriqueCliente,
  initiales,
  nomComplet,
  type Cliente,
  type FicheTechnique,
  type RendezVousCliente,
  type Segments,
} from "@/lib/clientesService";
import { formatHeure, formatJour, formatMoisAnnee, formatPrix, formatRelatif } from "@/lib/affichage";

const FORMES = ["Carrée", "Carrée arrondie", "Ovale", "Amande", "Ballerine", "Stiletto"] as const;
const LONGUEURS = ["Courte", "Moyenne", "Longue"] as const;
const TECHNIQUES = ["Gel", "Semi-permanent", "Résine", "Polygel", "Capsules", "Nail art", "Renforcement"] as const;

type Onglet = "historique" | "fiche" | "notes";
const ONGLETS: Array<{ id: Onglet; libelle: string }> = [
  { id: "historique", libelle: "Historique" },
  { id: "fiche", libelle: "Fiche technique" },
  { id: "notes", libelle: "Notes privées" },
];

export function AvatarCliente({ cliente, grand }: { cliente: Pick<Cliente, "prenom" | "nom">; grand?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex flex-none items-center justify-center rounded-full bg-prune-soft font-display font-semibold text-prune",
        grand ? "h-16 w-16 text-title-2" : "h-10 w-10 text-small",
      )}
    >
      {initiales(cliente)}
    </span>
  );
}

export function BadgesCliente({ segments, cliente }: { segments: Segments; cliente: Cliente }) {
  return (
    <>
      {segments.fidele && <Badge ton="corail">Fidèle</Badge>}
      {segments.aRelancer && <Badge>À relancer</Badge>}
      {segments.nouvelle && <Badge ton="prune">Nouvelle</Badge>}
      {!cliente.accepteRelances && <Badge ton="contour">Pas de relance</Badge>}
    </>
  );
}

type Props = {
  proId: string;
  cliente: Cliente;
  segments: Segments;
  onModifier: () => void;
  onRetour: () => void;
};

/** Fiche client. À monter avec key={cliente.id} pour repartir d'un état propre. */
export function FicheCliente({ proId, cliente, segments, onModifier, onRetour }: Props) {
  const queryClient = useQueryClient();
  const [onglet, setOnglet] = useState<Onglet>("historique");

  /* Fiche technique et notes : enregistrement automatique, partagé par les deux onglets. */
  const [fiche, setFiche] = useState<FicheTechnique>(cliente.ficheTechnique);
  const [notes, setNotes] = useState(cliente.notesPrivees);
  const suivi = useMemo(() => ({ ficheTechnique: fiche, notesPrivees: notes }), [fiche, notes]);
  const statut = useSauvegardeAuto(suivi, async (valeur) => {
    await enregistrerSuivi(cliente.id, valeur);
    queryClient.setQueryData<Cliente[]>(["clientes", proId], (liste) =>
      liste?.map((c) => (c.id === cliente.id ? { ...c, ...valeur } : c)),
    );
  });
  const modifierFiche = (changement: Partial<FicheTechnique>) => setFiche((f) => ({ ...f, ...changement }));

  const panierMoyen = cliente.visites > 0 ? formatPrix(Math.round(cliente.totalCentimes / cliente.visites)) : "—";

  return (
    <article className="overflow-hidden rounded-lg border border-line bg-raised" aria-labelledby="nom-cliente">
      {/* En-tête */}
      <header className="border-b border-line p-4 sm:p-6">
        <button
          type="button"
          onClick={onRetour}
          className="-ml-2 mb-3 inline-flex h-9 items-center gap-1 rounded-full px-2 text-small font-semibold text-prune hover:bg-prune-soft lg:hidden"
        >
          <IconeChevronGauche taille={18} />
          Toutes les clients
        </button>
        <div className="flex items-start gap-4">
          <AvatarCliente cliente={cliente} grand />
          <div className="min-w-0 flex-1">
            <h2 id="nom-cliente" className="break-words font-display text-title-1 text-ink">
              {nomComplet(cliente)}
            </h2>
            <p className="mt-1 text-small text-ink-muted">
              Client depuis {formatMoisAnnee(cliente.creeLe)}
              {cliente.prestationHabituelle && <> · le plus souvent : {cliente.prestationHabituelle}</>}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <BadgesCliente segments={segments} cliente={cliente} />
            </div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {cliente.telephone && (
            <a href={`tel:${cliente.telephone.replace(/[^\d+]/g, "")}`} className={cx(boutonSecondaire, "h-10 rounded-full tabular-nums")}>
              <IconeTelephone taille={18} />
              {cliente.telephone}
            </a>
          )}
          {cliente.email && (
            <a href={`mailto:${cliente.email}`} className={cx(boutonSecondaire, "h-10 max-w-full rounded-full")}>
              <IconeMail taille={18} />
              <span className="truncate">{cliente.email}</span>
            </a>
          )}
          <button type="button" onClick={onModifier} className={cx(boutonSecondaire, "h-10 rounded-full")}>
            <IconeCrayon taille={18} />
            Modifier
          </button>
        </div>
      </header>

      {/* Indicateurs */}
      <dl className="grid grid-cols-2 gap-px border-b border-line bg-line sm:grid-cols-4">
        <Indicateur libelle="Visites">{cliente.visites}</Indicateur>
        <Indicateur libelle="Dernière visite">
          {cliente.derniereVisite ? formatRelatif(cliente.derniereVisite) : "—"}
        </Indicateur>
        <Indicateur libelle="Prochain rendez-vous" accent={!!cliente.prochainRdv}>
          {cliente.prochainRdv ? `${formatJour(cliente.prochainRdv)} · ${formatHeure(cliente.prochainRdv)}` : "Aucun"}
        </Indicateur>
        <Indicateur libelle="Panier moyen">{panierMoyen}</Indicateur>
      </dl>

      {/* Onglets */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-6">
        <div role="tablist" aria-label="Sections de la fiche" className="flex flex-wrap gap-2">
          {ONGLETS.map(({ id, libelle }) => {
            const actif = onglet === id;
            return (
              <button
                key={id}
                id={`onglet-${id}`}
                type="button"
                role="tab"
                aria-selected={actif}
                aria-controls={`panneau-${id}`}
                onClick={() => setOnglet(id)}
                className={cx(
                  "h-10 rounded-full px-4 text-small transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2",
                  actif ? "bg-ink font-semibold text-raised" : "border border-line bg-raised text-ink hover:bg-nude",
                )}
              >
                {libelle}
              </button>
            );
          })}
        </div>
        {onglet !== "historique" && <IndicateurSauvegarde statut={statut} />}
      </div>

      <div id={`panneau-${onglet}`} role="tabpanel" aria-labelledby={`onglet-${onglet}`} className="p-4 sm:p-6">
        {onglet === "historique" && <Historique clienteId={cliente.id} />}

        {onglet === "fiche" && (
          <div className="space-y-6">
            <MentionPrivee>Fiche technique visible uniquement par vous.</MentionPrivee>
            <ChoixUnique
              libelle="Forme des ongles"
              options={FORMES}
              valeur={fiche.forme}
              onChange={(forme) => modifierFiche({ forme })}
              visuels="formes-ongles"
            />
            <ChoixUnique libelle="Longueur" options={LONGUEURS} valeur={fiche.longueur} onChange={(longueur) => modifierFiche({ longueur })} />
            <ChoixMultiple
              libelle="Techniques réalisées"
              options={TECHNIQUES}
              valeur={fiche.techniques}
              onChange={(techniques) => modifierFiche({ techniques })}
            />
            <Champ
              libelle="Teintes et références"
              facultatif
              value={fiche.teintes}
              onChange={(e) => modifierFiche({ teintes: e.target.value })}
              placeholder="Nude rosé n° 12, french blanc lait"
            />
            <ZoneTexte
              libelle="Produits utilisés"
              facultatif
              rows={2}
              value={fiche.produits}
              onChange={(e) => modifierFiche({ produits: e.target.value })}
              placeholder="Base, gel de construction, top coat…"
            />
            <ZoneTexte
              libelle="Sensibilités et précautions"
              facultatif
              rows={2}
              value={fiche.sensibilites}
              onChange={(e) => modifierFiche({ sensibilites: e.target.value })}
              placeholder="Allergie, ongles fragiles, cuticules sensibles…"
            />
            <ZoneTexte
              libelle="Habitudes et préférences"
              facultatif
              rows={2}
              value={fiche.preferences}
              onChange={(e) => modifierFiche({ preferences: e.target.value })}
              placeholder="Préfère le samedi matin, aime les teintes discrètes…"
            />
            <div className="border-t border-line pt-6">
              <PhotosCliente proId={proId} clienteId={cliente.id} />
            </div>
          </div>
        )}

        {onglet === "notes" && (
          <div className="space-y-4">
            <MentionPrivee>
              Visibles uniquement par vous : jamais sur votre page publique, ni dans les e-mails envoyés à le client.
            </MentionPrivee>
            <ZoneTexte
              libelle="Notes privées"
              masquerLibelle
              rows={10}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ce qu'il est utile de savoir avant son prochain rendez-vous…"
            />
          </div>
        )}
      </div>
    </article>
  );
}

function Indicateur({ libelle, children, accent }: { libelle: string; children: ReactNode; accent?: boolean }) {
  return (
    <div className="bg-raised px-4 py-3 sm:px-6">
      <dt className="text-label text-ink-muted">{libelle}</dt>
      <dd className={cx("mt-1 font-semibold tabular-nums first-letter:uppercase", accent ? "text-prune" : "text-ink")}>{children}</dd>
    </div>
  );
}

function MentionPrivee({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-md bg-nude px-4 py-3 text-small text-ink">
      <span className="mt-px flex-none text-prune">
        <IconeCadenas taille={16} />
      </span>
      {children}
    </p>
  );
}

function IndicateurSauvegarde({ statut }: { statut: StatutSauvegarde }) {
  if (statut === "repos") return null;
  if (statut === "erreur") {
    return (
      <p role="alert" className="text-small text-alerte">
        Non enregistré. Vérifiez votre connexion.
      </p>
    );
  }
  if (statut === "enregistre") {
    return (
      <p aria-live="polite" className="inline-flex items-center gap-1 text-small text-sauge">
        <IconeCoche taille={16} />
        Enregistré
      </p>
    );
  }
  return (
    <p aria-live="polite" className="text-small text-ink-muted">
      Enregistrement…
    </p>
  );
}

function statutRendezVous(rdv: RendezVousCliente): { libelle: string; ton: "alerte" | "prune" | "sauge" } {
  if (rdv.statut === "annule") return { libelle: "Annulé", ton: "alerte" };
  if (rdv.statut === "absent") return { libelle: "Absente", ton: "alerte" };
  if (Date.parse(rdv.debut) >= Date.now()) return { libelle: "À venir", ton: "prune" };
  return { libelle: "Venue", ton: "sauge" };
}

function Historique({ clienteId }: { clienteId: string }) {
  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ["cliente-historique", clienteId],
    queryFn: () => getHistoriqueCliente(clienteId),
  });

  if (isLoading) {
    return (
      <div aria-busy="true" className="animate-pulse space-y-3">
        <span className="sr-only">Chargement de l'historique…</span>
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-12 rounded-sm bg-nude" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <p className="text-small text-alerte" role="alert">
        L'historique n'a pas pu être chargé.{" "}
        <button type="button" onClick={() => refetch()} className="font-semibold underline">
          Réessayer
        </button>
      </p>
    );
  }

  if (data.length === 0) {
    return <p className="py-6 text-center text-ink-muted">Aucun rendez-vous pour le moment.</p>;
  }

  const maintenant = Date.now();
  const aVenir = data.filter((r) => Date.parse(r.debut) >= maintenant).reverse();
  const passes = data.filter((r) => Date.parse(r.debut) < maintenant);

  return (
    <div className="space-y-6">
      {aVenir.length > 0 && <ListeRendezVous titre="À venir" rendezVous={aVenir} />}
      {passes.length > 0 && <ListeRendezVous titre="Passés" rendezVous={passes} />}
    </div>
  );
}

function ListeRendezVous({ titre, rendezVous }: { titre: string; rendezVous: RendezVousCliente[] }) {
  return (
    <section>
      <h3 className="text-label text-ink-muted">{titre}</h3>
      <ul className="mt-2 divide-y divide-line">
        {rendezVous.map((rdv) => {
          const statut = statutRendezVous(rdv);
          return (
            <li key={rdv.id} className="flex items-center gap-4 py-3">
              <div className="w-28 flex-none">
                <p className="font-semibold text-ink first-letter:uppercase">{formatJour(rdv.debut)}</p>
                <p className="text-small text-ink-muted tabular-nums">
                  {formatHeure(rdv.debut)} – {formatHeure(rdv.fin)}
                </p>
              </div>
              <p className={cx("min-w-0 flex-1 truncate", statut.ton === "alerte" ? "text-ink-muted line-through" : "text-ink")}>
                {rdv.prestationNom ?? "Prestation retirée"}
              </p>
              <div className="flex flex-col items-end gap-1">
                {rdv.prixCentimes !== null && (
                  <span className="font-semibold tabular-nums text-ink">{formatPrix(rdv.prixCentimes)}</span>
                )}
                <Badge ton={statut.ton}>{statut.libelle}</Badge>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
