import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { Button } from "@/components/ui/Button";
import { AvatarCliente, BadgesCliente, FicheCliente } from "@/components/espace/FicheCliente";
import { ClientePanneau } from "@/components/espace/ClientePanneau";
import {
  Capsules,
  EtatCarte,
  IconePlus,
  IconeRecherche,
  IconeTelechargement,
  PageHeader,
  boutonSecondaire,
  cx,
} from "@/components/espace/EspaceUI";
import { classeChamp } from "@/components/espace/Formulaire";
import { useMyPro } from "@/hooks/useMyPro";
import { useTitle } from "@/hooks/useTitle";
import { SEUILS, listClientes, nomComplet, segmenter, type Cliente, type Segments } from "@/lib/clientesService";
import { formatDate, formatJour, formatRelatif, normaliser } from "@/lib/affichage";
import { PageLoader } from "@/components/ui/PageLoader";

type Filtre = "toutes" | "fideles" | "a-relancer" | "nouvelles";
type ClienteSegmentee = Cliente & { segments: Segments };

const FILTRES: Array<{ id: Filtre; libelle: string; aide: string; garde: (s: Segments) => boolean }> = [
  { id: "toutes", libelle: "Toutes", aide: "dans votre carnet", garde: () => true },
  { id: "fideles", libelle: "Fidèles", aide: `${SEUILS.visitesFidele} visites et plus`, garde: (s) => s.fidele },
  {
    id: "a-relancer",
    libelle: "À relancer",
    aide: `sans rendez-vous depuis ${SEUILS.semainesAvantRelance} semaines`,
    garde: (s) => s.aRelancer,
  },
  { id: "nouvelles", libelle: "Nouvelles", aide: `depuis ${SEUILS.joursNouvelle} jours`, garde: (s) => s.nouvelle },
];

export function ClientesPage() {
  useTitle("Clients");
  const { data: pro, isLoading: chargementPro, error: erreurPro } = useMyPro();
  const proId = pro?.id;

  const { data: clientes = [], isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["clientes", proId],
    queryFn: () => listClientes(proId as string),
    enabled: !!proId,
  });

  const [params, setParams] = useSearchParams();
  const selectionId = params.get("cliente");
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  const [edition, setEdition] = useState<Cliente | "nouvelle" | null>(null);

  const segmentees = useMemo<ClienteSegmentee[]>(() => {
    const maintenant = Date.now();
    return clientes
      .map((c) => ({ ...c, segments: segmenter(c, maintenant) }))
      .sort((a, b) => nomComplet(a).localeCompare(nomComplet(b), "fr", { sensitivity: "base" }));
  }, [clientes]);

  const comptes = useMemo(
    () => Object.fromEntries(FILTRES.map((f) => [f.id, segmentees.filter((c) => f.garde(c.segments)).length])) as Record<Filtre, number>,
    [segmentees],
  );

  const affichees = useMemo(() => {
    const garde = FILTRES.find((f) => f.id === filtre)!.garde;
    const q = normaliser(recherche);
    const chiffres = recherche.replace(/\D/g, "");
    let liste = segmentees.filter((c) => {
      if (!garde(c.segments)) return false;
      if (!q) return true;
      if (normaliser(`${nomComplet(c)} ${c.email}`).includes(q)) return true;
      return chiffres.length >= 2 && c.telephone.replace(/\D/g, "").includes(chiffres);
    });
    // À relancer : les plus anciennes visites d'abord.
    if (filtre === "a-relancer") {
      liste = [...liste].sort((a, b) => Date.parse(a.derniereVisite ?? "") - Date.parse(b.derniereVisite ?? ""));
    }
    return liste;
  }, [segmentees, filtre, recherche]);

  const selection = segmentees.find((c) => c.id === selectionId) ?? null;

  function choisir(id: string | null) {
    setParams(
      (actuels) => {
        const suivants = new URLSearchParams(actuels);
        if (id) suivants.set("cliente", id);
        else suivants.delete("cliente");
        return suivants;
      },
      { replace: !!selectionId && !!id },
    );
  }

  if (chargementPro || isLoading) return <PageLoader variant="clientes" pleinEcran={false} />;

  if (erreurPro || error || !proId) {
    return (
      <main className="px-4 py-16 sm:px-6">
        <EtatCarte
          ton="alerte"
          titre="Vos clients n'ont pas pu être chargées"
          action={
            <Button type="button" onClick={() => refetch()} disabled={isFetching}>
              {isFetching ? "Nouvelle tentative…" : "Réessayer"}
            </Button>
          }
        >
          Vérifiez votre connexion puis réessayez.
        </EtatCarte>
      </main>
    );
  }

  const vide = clientes.length === 0;
  const boutonAjouter = (
    <Button type="button" onClick={() => setEdition("nouvelle")}>
      <span className="inline-flex items-center gap-2">
        <IconePlus taille={18} />
        Ajouter un client
      </span>
    </Button>
  );

  return (
    <main className="px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-[1180px]">
        <PageHeader
          titre="Clients"
          description="Coordonnées, historique et fiche technique de chacun, au même endroit."
          actions={
            !vide && (
              <>
                <button type="button" className={boutonSecondaire} onClick={() => exporterCsv(clientes)}>
                  <IconeTelechargement taille={18} />
                  Exporter
                </button>
                <div className="hidden sm:block">{boutonAjouter}</div>
              </>
            )
          }
        />

        {vide ? (
          <section className="relative mt-6 max-w-3xl overflow-hidden rounded-lg bg-nude p-6 sm:min-h-[220px] sm:p-8">
            <Capsules className="absolute bottom-0 right-8 hidden sm:flex" />
            <h2 className="font-display text-title-2 text-ink">Aucun client pour le moment</h2>
            <p className="mt-2 text-ink sm:max-w-[60%]">
              Vos clients apparaîtront ici dès leur première réservation en ligne. Vous pouvez aussi ajouter ceux que
              vous connaissez déjà.
            </p>
            <div className="mt-5">{boutonAjouter}</div>
          </section>
        ) : (
          <>
            {/* Indicateurs, qui servent aussi de filtres. */}
            <div
              role="group"
              aria-label="Filtrer les clients"
              className={cx("mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4", selection && "hidden lg:grid")}
            >
              {FILTRES.map((f) => {
                const actif = filtre === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={actif}
                    onClick={() => setFiltre(f.id)}
                    className={cx(
                      "rounded-md border p-4 text-left transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2",
                      actif ? "border-prune bg-prune-soft" : "border-line bg-raised hover:bg-nude",
                    )}
                  >
                    <span className={cx("block text-label", actif ? "text-prune" : "text-ink-muted")}>{f.libelle}</span>
                    <span className="mt-1 block font-display text-title-2 text-ink tabular-nums">{comptes[f.id]}</span>
                    <span className="block text-small text-ink-muted">{f.aide}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
              {/* Liste */}
              <section aria-label="Liste des clients" className={cx(selection && "hidden lg:block")}>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-muted">
                    <IconeRecherche taille={18} />
                  </span>
                  <label htmlFor="recherche-cliente" className="sr-only">
                    Rechercher un client
                  </label>
                  <input
                    id="recherche-cliente"
                    type="search"
                    value={recherche}
                    onChange={(e) => setRecherche(e.target.value)}
                    placeholder="Nom, téléphone ou e-mail"
                    className={cx(classeChamp, "h-12 pl-10")}
                  />
                </div>

                <p className="mt-3 px-1 text-small text-ink-muted" aria-live="polite">
                  {affichees.length} client{affichees.length > 1 ? "s" : ""}
                  {filtre !== "toutes" && <> · {FILTRES.find((f) => f.id === filtre)!.libelle.toLowerCase()}</>}
                </p>

                {affichees.length === 0 ? (
                  <p className="mt-2 rounded-lg border border-line bg-raised px-4 py-8 text-center text-ink-muted">
                    {recherche ? `Aucun client ne correspond à « ${recherche} ».` : "Aucun client dans cette catégorie."}
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1 rounded-lg border border-line bg-raised p-2 lg:max-h-[calc(100dvh-320px)] lg:overflow-y-auto">
                    {affichees.map((cliente) => (
                      <li key={cliente.id}>
                        <LigneCliente
                          cliente={cliente}
                          active={cliente.id === selectionId}
                          onChoisir={() => choisir(cliente.id)}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Fiche */}
              <div className={cx(!selection && "hidden lg:block")}>
                {selection ? (
                  <FicheCliente
                    key={selection.id}
                    proId={proId}
                    cliente={selection}
                    segments={selection.segments}
                    onModifier={() => setEdition(selection)}
                    onRetour={() => choisir(null)}
                  />
                ) : (
                  <div className="flex h-full min-h-[320px] items-center justify-center rounded-lg border border-dashed border-line bg-surface p-8 text-center">
                    <p className="max-w-xs text-ink-muted">
                      Choisissez un client pour ouvrir sa fiche : historique, fiche technique et notes privées.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Action principale fixée en bas d'écran sur mobile (liste uniquement). */}
            {!selection && (
              <div className="sticky bottom-0 z-10 -mx-4 mt-6 border-t border-line bg-raised px-4 py-3 sm:hidden [&_button]:w-full">
                {boutonAjouter}
              </div>
            )}
          </>
        )}
      </div>

      {edition && (
        <ClientePanneau
          key={edition === "nouvelle" ? "nouvelle" : edition.id}
          proId={proId}
          cliente={edition === "nouvelle" ? null : edition}
          onFermer={() => setEdition(null)}
          onEnregistree={(id) => {
            setEdition(null);
            choisir(id);
          }}
          onSupprimee={() => {
            setEdition(null);
            choisir(null);
          }}
        />
      )}
    </main>
  );
}

function LigneCliente({ cliente, active, onChoisir }: { cliente: ClienteSegmentee; active: boolean; onChoisir: () => void }) {
  const detail = cliente.prochainRdv
    ? `Prochain rendez-vous ${formatJour(cliente.prochainRdv)}`
    : cliente.derniereVisite
      ? `Dernière visite ${formatRelatif(cliente.derniereVisite)}`
      : "Aucune visite pour le moment";

  return (
    <button
      type="button"
      onClick={onChoisir}
      aria-current={active ? "true" : undefined}
      className={cx(
        "flex w-full items-center gap-3 rounded-md px-3 py-3 text-left transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
        active ? "bg-prune-soft" : "hover:bg-nude",
      )}
    >
      <AvatarCliente cliente={cliente} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-ink">{nomComplet(cliente)}</span>
        <span className="block truncate text-small text-ink-muted">{detail}</span>
      </span>
      <span className="flex flex-none flex-col items-end gap-1">
        <BadgesCliente segments={cliente.segments} cliente={cliente} />
      </span>
    </button>
  );
}

/** Export CSV (séparateur « ; » et BOM pour Excel en français). Les notes privées ne sont pas exportées. */
function exporterCsv(clientes: Cliente[]) {
  const entetes = ["Prénom", "Nom", "Téléphone", "E-mail", "Visites", "Dernière visite", "Prochain rendez-vous", "Accepte les relances"];
  const lignes = clientes.map((c) => [
    c.prenom,
    c.nom,
    c.telephone,
    c.email,
    String(c.visites),
    c.derniereVisite ? formatDate(c.derniereVisite) : "",
    c.prochainRdv ? formatDate(c.prochainRdv) : "",
    c.accepteRelances ? "Oui" : "Non",
  ]);
  const cellule = (valeur: string) => {
    const sure = /^[=+\-@]/.test(valeur) ? `'${valeur}` : valeur; // évite l'injection de formules
    return /[";\r\n]/.test(sure) ? `"${sure.replace(/"/g, '""')}"` : sure;
  };
  const csv = "﻿" + [entetes, ...lignes].map((ligne) => ligne.map(cellule).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = `clientes-${new Date().toISOString().slice(0, 10)}.csv`;
  lien.click();
  URL.revokeObjectURL(url);
}

