import { useMemo, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Badge,
  IconePlus,
  IconeRecherche,
  boutonSecondaire,
  cx,
} from "@/components/espace/EspaceUI";
import { Champ, Panneau } from "@/components/espace/Formulaire";
import { Button } from "@/components/ui/Button";
import { CarteFidelite } from "@/components/fidelite/CarteFidelite";
import { IconeType } from "@/components/fidelite/RecompensePanneau";
import { clesFidelite, useDetailCarte } from "@/hooks/useFidelite";
import { formatDate, normaliser } from "@/lib/affichage";
import {
  ajusterPoints,
  formatUnites,
  listerClientesPourCarte,
  offrirRecompense,
  ouvrirCarte,
  palierActuel,
  regleCumul,
  titreRecompense,
  traiterBon,
  type CarteCliente,
  type Mouvement,
  type Programme,
  type Recompense,
} from "@/lib/fideliteService";

type Props = {
  proNom: string;
  programme: Programme;
  recompenses: Recompense[];
  cartes: CarteCliente[];
  chargement: boolean;
};

const nomCliente = (c: CarteCliente["cliente"]) => `${c.prenom} ${c.nom}`.trim() || c.email || "Client";

export function CartesClientes({ proNom, programme, recompenses, cartes, chargement }: Props) {
  const [recherche, setRecherche] = useState("");
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [ouvrirCarteVisible, setOuvrirCarteVisible] = useState(false);

  const actives = recompenses.filter((r) => r.actif);
  const seuilMin = actives.length ? Math.min(...actives.map((r) => r.seuil)) : Infinity;

  const visibles = useMemo(() => {
    const terme = normaliser(recherche.trim());
    return cartes.filter((c) => !terme || normaliser(`${nomCliente(c.cliente)} ${c.cliente.email ?? ""} ${c.numero}`).includes(terme));
  }, [cartes, recherche]);

  const stats = [
    { libelle: "Cartes ouvertes", valeur: String(cartes.length) },
    {
      libelle: programme.mode === "tampons" ? "Tampons en cours" : "Points en circulation",
      valeur: new Intl.NumberFormat("fr-FR").format(cartes.reduce((t, c) => t + c.solde, 0)),
    },
    { libelle: "Récompense disponible", valeur: String(cartes.filter((c) => c.solde >= seuilMin).length) },
    { libelle: "Bons à utiliser", valeur: String(cartes.reduce((t, c) => t + c.bonsActifs, 0)) },
  ];

  const carteOuverte = cartes.find((c) => c.id === ouverte) ?? null;

  return (
    <div className="mt-6 space-y-4 sm:space-y-6">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s, i) => (
          <div key={s.libelle} className="relative overflow-hidden rounded-lg border border-line bg-raised p-4">
            <dt className="text-small text-ink-muted">{s.libelle}</dt>
            <dd className="mt-1 font-display text-title-1 text-ink tabular-nums">{s.valeur}</dd>
            <span
              aria-hidden="true"
              className="absolute -bottom-3 right-3 h-10 w-6 rounded-t-full"
              style={{ backgroundColor: ["#F3E0E8", "#F2E6E0", "#E9F0EC", "#FBE3DD"][i] }}
            />
          </div>
        ))}
      </dl>

      <section className="rounded-lg border border-line bg-raised">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <label className="relative min-w-[220px] flex-1">
            <span className="sr-only">Rechercher une carte</span>
            <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-ink-muted">
              <IconeRecherche taille={18} />
            </span>
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Nom, e-mail ou numéro de carte"
              className="h-11 w-full rounded-full border border-line bg-surface pl-10 pr-4 text-ink placeholder:text-ink-muted focus:border-prune focus:outline-none focus:ring-2 focus:ring-prune-soft"
            />
          </label>
          <button type="button" className={boutonSecondaire} onClick={() => setOuvrirCarteVisible(true)}>
            <IconePlus taille={18} /> Ouvrir une carte
          </button>
        </div>

        {chargement ? (
          <p className="p-8 text-center text-small text-ink-muted" role="status">
            Mise à jour des cartes…
          </p>
        ) : cartes.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-display text-title-2 text-ink">Aucune carte pour l'instant</p>
            <p className="mx-auto mt-1 max-w-md text-small text-ink-muted">
              {programme.actif
                ? "Une carte s'ouvre toute seule après le premier rendez-vous terminé d'un client. Vous pouvez aussi en ouvrir une vous-même."
                : "Activez le programme dans l'onglet « Programme » pour que vos clients commencent à cumuler."}
            </p>
          </div>
        ) : visibles.length === 0 ? (
          <p className="p-8 text-center text-small text-ink-muted">Aucune carte ne correspond à « {recherche.trim()} ».</p>
        ) : (
          <ul className="divide-y divide-line">
            {visibles.map((c) => {
              const palier = programme.paliersActifs ? palierActuel(c.totalCumule, programme.paliers) : null;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setOuverte(c.id)}
                    className="flex w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-prune"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-11 w-[70px] flex-none items-end rounded-[6px] p-1.5"
                      style={{ backgroundColor: programme.couleur }}
                    >
                      <span className="h-1 w-full rounded-full bg-white/30">
                        <span
                          className="block h-1 rounded-full bg-white"
                          style={{ width: `${Math.min(100, (c.solde / (isFinite(seuilMin) ? seuilMin : Math.max(c.solde, 1))) * 100)}%` }}
                        />
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate font-semibold text-ink">{nomCliente(c.cliente)}</span>
                        {palier && <Badge ton="contour">{palier.nom}</Badge>}
                      </span>
                      <span className="block truncate text-small text-ink-muted">
                        {c.derniereVisite ? `Dernière visite le ${formatDate(c.derniereVisite)}` : "Pas encore de visite créditée"}
                      </span>
                    </span>
                    <span className="hidden flex-none flex-col items-end gap-1 sm:flex">
                      {c.bonsActifs > 0 && <Badge ton="corail">{c.bonsActifs > 1 ? `${c.bonsActifs} bons` : "Bon à utiliser"}</Badge>}
                      {c.bonsActifs === 0 && c.solde >= seuilMin && <Badge ton="sauge">Récompense disponible</Badge>}
                    </span>
                    <span className="w-24 flex-none text-right font-semibold tabular-nums text-ink">{formatUnites(c.solde, programme.mode)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {carteOuverte && (
        <CarteClientePanneau
          carte={carteOuverte}
          proNom={proNom}
          programme={programme}
          recompenses={actives}
          onFermer={() => setOuverte(null)}
        />
      )}
      {ouvrirCarteVisible && (
        <OuvrirCartePanneau
          dejaOuvertes={new Set(cartes.map((c) => c.cliente.id))}
          onFermer={() => setOuvrirCarteVisible(false)}
          onOuverte={(id) => {
            setOuvrirCarteVisible(false);
            setOuverte(id);
          }}
        />
      )}
    </div>
  );
}

/* ================================================================== */
/* Détail d'une carte                                                  */
/* ================================================================== */

function CarteClientePanneau({
  carte,
  proNom,
  programme,
  recompenses,
  onFermer,
}: {
  carte: CarteCliente;
  proNom: string;
  programme: Programme;
  recompenses: Recompense[];
  onFermer: () => void;
}) {
  const queryClient = useQueryClient();
  const detail = useDetailCarte(carte.id);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ton: "succes" | "erreur"; texte: string } | null>(null);
  const [sens, setSens] = useState<1 | -1>(1);
  const [points, setPoints] = useState("");
  const [motif, setMotif] = useState("");

  const titulaire = nomCliente(carte.cliente);
  const palier = programme.paliersActifs ? palierActuel(carte.totalCumule, programme.paliers) : null;
  const bonsActifs = (detail.data?.bons ?? []).filter((b) => b.statut === "actif");

  async function agir(cle: string, action: () => Promise<void>, succes: string) {
    setEnCours(cle);
    setMessage(null);
    try {
      await action();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: clesFidelite.cartes }),
        queryClient.invalidateQueries({ queryKey: clesFidelite.detail(carte.id) }),
      ]);
      setMessage({ ton: "succes", texte: succes });
    } catch (e) {
      setMessage({ ton: "erreur", texte: e instanceof Error ? e.message : "L'action n'a pas abouti." });
    } finally {
      setEnCours(null);
    }
  }

  function ajuster(event: FormEvent) {
    event.preventDefault();
    const n = Math.round(Number(points));
    if (!n) return;
    void agir("ajuster", () => ajusterPoints(carte.id, sens * n, motif), sens > 0 ? `${formatUnites(n, programme.mode)} ajoutés.` : `${formatUnites(n, programme.mode)} retirés.`).then(() => {
      setPoints("");
      setMotif("");
    });
  }

  return (
    <Panneau titre={titulaire} sousTitre={[carte.cliente.email, carte.cliente.telephone].filter(Boolean).join(" · ") || undefined} onFermer={onFermer}>
      <div className="mx-auto max-w-[380px]">
        <CarteFidelite
          apparence={{
            nom: programme.nom,
            atelier: proNom,
            couleur: programme.couleur,
            motif: programme.motif,
            mode: programme.mode,
            tamponsCarte: programme.tamponsCarte,
            message: programme.message,
          }}
          titulaire={titulaire}
          numero={carte.numero}
          solde={carte.solde}
          palier={palier}
          recompenses={recompenses.map((r) => ({ seuil: r.seuil, titre: titreRecompense(r) }))}
          regle={regleCumul(programme)}
        />
      </div>

      {message && (
        <p role="status" className={cx("mt-4 rounded-md px-4 py-2.5 text-small", message.ton === "succes" ? "bg-nude text-ink" : "bg-raised text-alerte ring-1 ring-alerte/30")}>
          {message.texte}
        </p>
      )}

      {/* Bons à présenter */}
      {bonsActifs.length > 0 && (
        <section className="mt-6">
          <h3 className="font-semibold text-ink">Bons à utiliser</h3>
          <ul className="mt-3 space-y-2">
            {bonsActifs.map((b) => (
              <li key={b.id} className="rounded-md border border-dashed border-corail bg-[#FBE3DD]/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{b.titre}</p>
                    <p className="text-small text-ink-muted">
                      Code <span className="font-mono tracking-[0.18em] text-ink">{b.code}</span> · activé le {formatDate(b.createdAt)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className={cx(boutonSecondaire, "h-10 text-small")}
                      disabled={!!enCours}
                      onClick={() => agir(`annuler-${b.id}`, () => traiterBon(b.id, "annuler"), "Bon annulé, les points sont rendus.")}
                    >
                      Annuler
                    </button>
                    <Button
                      type="button"
                      disabled={!!enCours}
                      onClick={() => agir(`utiliser-${b.id}`, () => traiterBon(b.id, "utiliser"), "Bon marqué comme utilisé.")}
                    >
                      {enCours === `utiliser-${b.id}` ? "…" : "Utilisé"}
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Offrir une récompense maintenant */}
      {recompenses.length > 0 && (
        <section className="mt-6">
          <h3 className="font-semibold text-ink">Offrir une récompense maintenant</h3>
          <p className="text-small text-ink-muted">Pour une remise appliquée en caisse : le bon est créé et aussitôt marqué utilisé.</p>
          <ul className="mt-3 space-y-2">
            {recompenses.map((r) => {
              const possible = carte.solde >= r.seuil;
              return (
                <li key={r.id} className="flex items-center gap-3 rounded-md bg-surface p-2.5">
                  <span className={cx("flex h-10 w-8 flex-none items-center justify-center rounded-b-[8px] rounded-t-full", possible ? "bg-prune text-on-prune" : "bg-nude text-ink-muted")}>
                    <IconeType type={r.type} taille={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-ink">{titreRecompense(r)}</span>
                    <span className="text-small text-ink-muted">
                      {possible ? formatUnites(r.seuil, programme.mode) : `Encore ${formatUnites(r.seuil - carte.solde, programme.mode)}`}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={!possible || !!enCours}
                    className={cx(boutonSecondaire, "h-10 text-small")}
                    onClick={() => agir(`offrir-${r.id}`, () => offrirRecompense(carte.id, r.id), `« ${titreRecompense(r)} » offerte.`)}
                  >
                    Offrir
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Ajustement */}
      <section className="mt-6">
        <h3 className="font-semibold text-ink">Ajuster le solde</h3>
        <p className="text-small text-ink-muted">Un geste commercial, une visite oubliée, une absence à corriger.</p>
        <form onSubmit={ajuster} className="mt-3 grid gap-3 sm:grid-cols-[auto_110px_1fr_auto] sm:items-end">
          <div role="radiogroup" aria-label="Sens de l'ajustement" className="inline-flex h-11 rounded-full bg-nude p-1">
            {([1, -1] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={sens === s}
                onClick={() => setSens(s)}
                className={cx("w-11 rounded-full text-body-lg transition-colors", sens === s ? "bg-raised font-semibold text-ink shadow-card" : "text-ink-muted")}
              >
                {s > 0 ? "+" : "−"}
              </button>
            ))}
          </div>
          <Champ libelle={programme.mode === "tampons" ? "Tampons" : "Points"} masquerLibelle inputMode="numeric" placeholder="0" value={points} onChange={(e) => setPoints(e.target.value.replace(/[^\d]/g, ""))} />
          <Champ libelle="Motif" masquerLibelle placeholder="Motif (facultatif)" maxLength={120} value={motif} onChange={(e) => setMotif(e.target.value)} />
          <button type="submit" className={boutonSecondaire} disabled={!Number(points) || !!enCours}>
            {enCours === "ajuster" ? "…" : "Appliquer"}
          </button>
        </form>
      </section>

      {/* Historique */}
      <section className="mt-6">
        <h3 className="font-semibold text-ink">Historique</h3>
        {detail.isLoading ? (
          <p className="mt-2 text-small text-ink-muted">Chargement…</p>
        ) : (
          <Historique mouvements={detail.data?.mouvements ?? []} mode={programme.mode} />
        )}
      </section>
    </Panneau>
  );
}

/** Registre des mouvements, partagé avec la page du client. */
export function Historique({ mouvements, mode }: { mouvements: Mouvement[]; mode: Programme["mode"] }) {
  if (mouvements.length === 0) return <p className="mt-2 text-small text-ink-muted">Aucun mouvement pour l'instant.</p>;
  const libelles: Record<Mouvement["type"], string> = {
    visite: "Visite",
    bienvenue: "Bienvenue",
    ajustement: "Ajustement",
    recompense: "Récompense",
    annulation: "Bon annulé",
    expiration: "Expiration",
  };
  return (
    <ol className="mt-2 divide-y divide-line">
      {mouvements.map((m, i) => (
        <li key={`${m.createdAt}-${i}`} className="flex items-center justify-between gap-3 py-2.5">
          <span className="min-w-0">
            <span className="block truncate text-ink">{m.libelle || libelles[m.type]}</span>
            <span className="text-small text-ink-muted">
              {libelles[m.type]} · {formatDate(m.createdAt)}
            </span>
          </span>
          <span className={cx("flex-none font-semibold tabular-nums", m.points > 0 ? "text-sauge" : m.points < 0 ? "text-ink-muted" : "text-ink-muted/60")}>
            {m.points > 0 ? "+" : m.points < 0 ? "−" : ""}
            {formatUnites(Math.abs(m.points), mode)}
          </span>
        </li>
      ))}
    </ol>
  );
}

/* ================================================================== */
/* Ouvrir une carte pour un client                                     */
/* ================================================================== */

function OuvrirCartePanneau({
  dejaOuvertes,
  onFermer,
  onOuverte,
}: {
  dejaOuvertes: Set<string>;
  onFermer: () => void;
  onOuverte: (carteId: string) => void;
}) {
  const queryClient = useQueryClient();
  const clientes = useQuery({ queryKey: ["fidelite", "clientes-pour-carte"], queryFn: listerClientesPourCarte });
  const [recherche, setRecherche] = useState("");
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const terme = normaliser(recherche.trim());
  const liste = (clientes.data ?? []).filter(
    (c) => !dejaOuvertes.has(c.id) && (!terme || normaliser(`${c.nom} ${c.email ?? ""}`).includes(terme)),
  );

  async function ouvrir(id: string) {
    setEnCours(id);
    setErreur(null);
    try {
      const carteId = await ouvrirCarte(id);
      await queryClient.invalidateQueries({ queryKey: clesFidelite.cartes });
      onOuverte(carteId);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "La carte n'a pas pu être ouverte.");
      setEnCours(null);
    }
  }

  return (
    <Panneau titre="Ouvrir une carte" sousTitre="Pour un client de votre fichier qui n'en a pas encore." onFermer={onFermer}>
      <Champ libelle="Rechercher" masquerLibelle placeholder="Nom ou e-mail" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
      {erreur && <p className="mt-3 text-small text-alerte">{erreur}</p>}
      {clientes.isLoading ? (
        <p className="mt-4 text-small text-ink-muted">Chargement…</p>
      ) : liste.length === 0 ? (
        <p className="mt-4 text-small text-ink-muted">Tous vos clients ont déjà une carte, ou aucun ne correspond.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {liste.slice(0, 60).map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="min-w-0">
                <span className="block truncate text-ink">{c.nom}</span>
                {c.email && <span className="block truncate text-small text-ink-muted">{c.email}</span>}
              </span>
              <button type="button" className={cx(boutonSecondaire, "h-10 text-small")} disabled={!!enCours} onClick={() => ouvrir(c.id)}>
                {enCours === c.id ? "…" : "Ouvrir"}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-small text-ink-muted">
        Le client retrouvera sa carte dans son compte Prestia si sa fiche porte la même adresse e-mail.
      </p>
    </Panneau>
  );
}
