import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { IconeChevronGauche, IconeMail, IconeRecherche, IconeTelephone } from "@/components/espace/EspaceUI";
import { useTitle } from "@/hooks/useTitle";
import { formatDate, formatHeure, formatJour } from "@/lib/affichage";
import { messageEquipe } from "@/lib/equipe";
import { ficheClient, mesClients } from "@/lib/equipeService";

const sansAccents = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Espace collaborateur : les clients qu'il reçoit (route /collaborateur/clients). */
export function ClientsCollaborateurPage() {
  useTitle("Mes clients");
  const clients = useQuery({ queryKey: ["mes-clients-equipe"], queryFn: mesClients });
  const [recherche, setRecherche] = useState("");
  const visibles = useMemo(
    () => (clients.data ?? []).filter((c) => sansAccents(`${c.nom} ${c.telephone}`).includes(sansAccents(recherche.trim()))),
    [clients.data, recherche],
  );

  return (
    <section aria-labelledby="titre-clients">
      <h2 id="titre-clients" className="font-display text-title-2 text-ink">
        Mes clients
      </h2>
      <p className="mt-1 text-small text-ink-muted">Les clients que vous avez reçus ou que vous allez recevoir.</p>

      <label className="relative mt-4 block max-w-md">
        <span className="sr-only">Rechercher un client</span>
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted">
          <IconeRecherche />
        </span>
        <input
          type="search"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder="Nom ou téléphone"
          className="h-11 w-full rounded-md border border-line bg-raised pl-10 pr-3 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
        />
      </label>

      {clients.isError && (
        <p role="alert" className="mt-6 text-alerte">
          {messageEquipe(clients.error, "La liste n'a pas pu se charger.")}
        </p>
      )}
      {clients.isSuccess && clients.data.length === 0 && <p className="mt-6 rounded-lg bg-nude p-5 text-ink">Aucun client pour l'instant.</p>}
      {clients.isSuccess && clients.data.length > 0 && visibles.length === 0 && <p className="mt-6 text-ink-muted">Aucun client ne correspond.</p>}

      <ul className="mt-4 divide-y divide-line overflow-hidden rounded-lg border border-line bg-raised">
        {visibles.map((c) => (
          <li key={c.id}>
            <Link to={`/collaborateur/clients/${c.id}`} className="flex items-center justify-between gap-3 px-4 py-3 no-underline hover:bg-nude">
              <span className="min-w-0">
                <span className="block truncate font-semibold text-ink">{c.nom || "Client"}</span>
                <span className="block text-small text-ink-muted">
                  {c.prochain ? `Prochain rendez-vous : ${formatJour(c.prochain)} à ${formatHeure(c.prochain)}` : c.dernier ? `Dernière visite : ${formatDate(c.dernier)}` : ""}
                </span>
              </span>
              <span className="flex-none text-small text-ink-muted">
                {c.nbRendezVous} rendez-vous
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const LIBELLES_FICHE: Array<[keyof import("@/lib/clientesService").FicheTechnique, string]> = [
  ["forme", "Forme"],
  ["longueur", "Longueur"],
  ["techniques", "Techniques"],
  ["teintes", "Teintes préférées"],
  ["produits", "Produits"],
  ["sensibilites", "Sensibilités"],
  ["preferences", "Préférences"],
];

/** Espace collaborateur : fiche d'un de ses clients (route /collaborateur/clients/:id). */
export function FicheClientCollaborateurPage() {
  const { id = "" } = useParams();
  const fiche = useQuery({ queryKey: ["fiche-client-equipe", id], queryFn: () => ficheClient(id), retry: false });
  const nom = fiche.data ? [fiche.data.prenom, fiche.data.nom].filter(Boolean).join(" ") : "";
  useTitle(nom || "Fiche client");

  const lignes = fiche.data
    ? LIBELLES_FICHE.map(([cle, libelle]) => {
        const v = fiche.data.ficheTechnique[cle];
        const texte = Array.isArray(v) ? v.join(", ") : (v ?? "");
        return [libelle, texte] as const;
      }).filter(([, texte]) => texte.trim())
    : [];

  return (
    <section aria-labelledby="titre-fiche">
      <Link to="/collaborateur/clients" className="inline-flex h-11 items-center gap-1 rounded-full pr-3 text-small font-semibold text-prune no-underline hover:bg-nude">
        <IconeChevronGauche />
        Mes clients
      </Link>

      {fiche.isLoading && (
        <p role="status" className="mt-6 text-ink-muted">
          Chargement de la fiche…
        </p>
      )}
      {fiche.isError && (
        <p role="alert" className="mt-6 text-alerte">
          {messageEquipe(fiche.error, "La fiche n'a pas pu se charger.")}
        </p>
      )}

      {fiche.data && (
        <>
          <h2 id="titre-fiche" className="mt-2 font-display text-title-1 text-ink">
            {nom || "Client"}
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {fiche.data.telephone && (
              <a href={`tel:${fiche.data.telephone.replace(/\s+/g, "")}`} className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-raised px-4 text-ink no-underline hover:bg-nude">
                <IconeTelephone taille={16} />
                {fiche.data.telephone}
              </a>
            )}
            {fiche.data.email && (
              <a href={`mailto:${fiche.data.email}`} className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-raised px-4 text-ink no-underline hover:bg-nude">
                <IconeMail taille={16} />
                {fiche.data.email}
              </a>
            )}
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <section aria-labelledby="titre-fiche-technique" className="rounded-lg border border-line bg-raised p-5">
              <h3 id="titre-fiche-technique" className="font-semibold text-ink">
                Fiche technique
              </h3>
              {lignes.length === 0 ? (
                <p className="mt-2 text-small text-ink-muted">Rien de noté pour l'instant.</p>
              ) : (
                <dl className="mt-3 grid gap-3">
                  {lignes.map(([libelle, texte]) => (
                    <div key={libelle}>
                      <dt className="text-small text-ink-muted">{libelle}</dt>
                      <dd className="whitespace-pre-line text-ink">{texte}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
            <section aria-labelledby="titre-historique" className="rounded-lg border border-line bg-raised p-5">
              <h3 id="titre-historique" className="font-semibold text-ink">
                Vos rendez-vous avec ce client
              </h3>
              <ul className="mt-3 grid gap-3">
                {fiche.data.rendezVous.map((r) => (
                  <li key={r.id} className={r.annule ? "text-ink-muted line-through" : "text-ink"}>
                    <span className="block font-semibold first-letter:uppercase">
                      {formatJour(r.debut)} à {formatHeure(r.debut)}
                    </span>
                    <span className="block text-small">{r.prestation}</span>
                    {r.note && <span className="block text-small text-ink-muted">« {r.note} »</span>}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </section>
  );
}
