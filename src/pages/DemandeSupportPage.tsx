import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useParams } from "react-router";
import { Compagnon } from "@/components/decouverte/Compagnon";
import { Badge, EtatCarte, boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { ZoneTexte } from "@/components/espace/Formulaire";
import { SiteHeader } from "@/components/marketplace/SiteHeader";
import { GlossDit } from "@/components/support/GlossDit";
import { Button } from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/PageLoader";
import { useTitle } from "@/hooks/useTitle";
import { formatDate, formatHeure } from "@/lib/affichage";
import { LIMITES, STATUTS, THEMES, TYPES } from "@/lib/support";
import { CLE_MES_DEMANDES, ErreurSupport, cleDemande, lireDemande, relancer, resoudre, type Demande } from "@/lib/supportService";

/** Une demande au support et son fil d'échange (/aide/demandes/:id ou /espace/aide/demandes/:id). */
export function DemandeSupportPage() {
  useTitle("Ma demande");
  const { pathname } = useLocation();
  const dansEspace = pathname.startsWith("/espace");
  const contenu = <Contenu base={dansEspace ? "/espace/aide" : "/aide"} />;
  if (dansEspace) return contenu;
  return (
    <div className="min-h-dvh bg-surface">
      <SiteHeader />
      {contenu}
    </div>
  );
}

function Contenu({ base }: { base: string }) {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const demande = useQuery({ queryKey: cleDemande(id), queryFn: () => lireDemande(id), enabled: !!id });

  // Ouvrir la demande marque les réponses comme lues : la liste sera relue.
  const lue = demande.isSuccess;
  useEffect(() => {
    if (lue) void queryClient.invalidateQueries({ queryKey: CLE_MES_DEMANDES, refetchType: "none" });
  }, [lue, queryClient]);

  if (demande.isPending) return <PageLoader variant="global" pleinEcran={false} />;
  return (
    <main className="mx-auto max-w-[760px] px-4 py-8 sm:px-6 lg:py-10">
      <Link to={base} className="inline-flex items-center gap-1 text-small font-semibold text-ink-muted no-underline hover:text-ink">
        <span aria-hidden="true">‹</span> Aide et contact
      </Link>
      {demande.isError ? (
        <div className="mt-6">
          <EtatCarte ton="alerte" titre="Votre demande n'a pas pu s'ouvrir">
            {demande.error instanceof Error ? demande.error.message : "Réessayez dans un instant."}
          </EtatCarte>
        </div>
      ) : !demande.data ? (
        <div className="mt-6">
          <EtatCarte titre="Demande introuvable">Elle n'existe pas, ou elle a été envoyée depuis un autre compte.</EtatCarte>
        </div>
      ) : (
        <Fil d={demande.data} />
      )}
    </main>
  );
}

function Fil({ d }: { d: Demande }) {
  const queryClient = useQueryClient();
  const [texte, setTexte] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);

  const rafraichir = () =>
    Promise.all([queryClient.invalidateQueries({ queryKey: cleDemande(d.id) }), queryClient.invalidateQueries({ queryKey: CLE_MES_DEMANDES })]);

  const envoi = useMutation({
    mutationFn: () => relancer(d.id, texte),
    onSuccess: async () => {
      setTexte("");
      await rafraichir();
    },
    onError: (e) => setErreur(e instanceof ErreurSupport ? e.message : "Votre message n'a pas pu partir."),
  });
  const cloture = useMutation({
    mutationFn: () => resoudre(d.id),
    onSuccess: rafraichir,
    onError: (e) => setErreur(e instanceof ErreurSupport ? e.message : "La demande n'a pas pu être close."),
  });

  const sansReponse = !d.messages.some((m) => m.auteur === "equipe");
  const statut = STATUTS[d.statut];

  function envoyer(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    if (texte.trim().length < 2) {
      setErreur("Écrivez votre message avant de l'envoyer.");
      return;
    }
    envoi.mutate();
  }

  return (
    <>
      <header className="mt-3">
        <p className="text-label uppercase tracking-[0.14em] text-ink-muted">Demande n° {d.numero}</p>
        <h1 className="mt-1 font-display text-title-1 text-ink">{d.sujet}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-small text-ink-muted">
          <Badge ton={statut.ton}>{statut.libelle}</Badge>
          <span>{TYPES[d.type].titre}</span>
          <span aria-hidden="true">·</span>
          <span>{THEMES[d.theme] ?? THEMES.autre}</span>
          <span aria-hidden="true">·</span>
          <span>le {formatDate(d.creeLe)}</span>
        </div>
      </header>

      <ol aria-label="Échanges" className="mt-6 grid gap-4">
        <Bulle auteur="demandeur" contenu={d.message} le={d.creeLe} note={d.page ? `Page : ${d.page}` : undefined} />
        {d.messages.map((m, i) => (
          <Bulle key={i} auteur={m.auteur} contenu={m.contenu} le={m.le} />
        ))}
      </ol>

      {sansReponse && d.statut !== "resolue" && (
        <GlossDit humeur="explique" taille={56} ton="doux" className="mt-6">
          <p className="text-small text-ink">
            J'ai bien transmis votre demande. L'équipe vous répond {d.delai ?? "dès que possible"}, ici et par e-mail.
          </p>
        </GlossDit>
      )}

      {d.statut === "resolue" && (
        <p role="status" className="mt-6 rounded-lg bg-nude px-4 py-3 text-small text-ink">
          Demande résolue. Un nouveau souci sur le même sujet ? Écrivez ci-dessous : la demande sera rouverte.
        </p>
      )}

      <form onSubmit={envoyer} className="mt-6 rounded-lg border border-line bg-raised p-4 sm:p-5">
        <ZoneTexte
          libelle={sansReponse ? "Ajouter une précision" : "Répondre"}
          value={texte}
          rows={4}
          maxLength={LIMITES.messageMax}
          onChange={(e) => setTexte(e.target.value)}
        />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {d.statut !== "resolue" ? (
            <button type="button" className={cx(boutonSecondaire, "h-11")} disabled={cloture.isPending} onClick={() => cloture.mutate()}>
              {cloture.isPending ? "Un instant…" : "C'est réglé, merci"}
            </button>
          ) : (
            <span />
          )}
          <div className="[&>button]:h-11 [&>button]:px-6">
            <Button type="submit" disabled={envoi.isPending}>
              {envoi.isPending ? "Envoi…" : "Envoyer"}
            </Button>
          </div>
        </div>
        {erreur && (
          <p role="alert" className="mt-2 text-small text-alerte">
            {erreur}
          </p>
        )}
      </form>
    </>
  );
}

function Bulle({ auteur, contenu, le, note }: { auteur: "demandeur" | "equipe"; contenu: string; le: string; note?: string }) {
  const equipe = auteur === "equipe";
  return (
    <li className={cx("flex items-end gap-2", equipe ? "justify-start" : "justify-end")}>
      {equipe && (
        <span aria-hidden="true" className="flex size-10 flex-none items-center justify-center rounded-full border border-line bg-raised">
          <Compagnon humeur="explique" taille={30} decoratif />
        </span>
      )}
      <div
        className={cx(
          "max-w-[85%] rounded-lg px-4 py-3",
          equipe ? "rounded-bl-sm border border-line bg-raised" : "rounded-br-sm bg-prune-soft",
        )}
      >
        <p className="text-label font-semibold text-ink-muted">
          {equipe ? "L'équipe Prestia" : "Vous"} · {formatDate(le)} à {formatHeure(le)}
        </p>
        <p className="mt-1 whitespace-pre-line text-ink">{contenu}</p>
        {note && <p className="mt-2 text-small text-ink-muted">{note}</p>}
      </div>
    </li>
  );
}
