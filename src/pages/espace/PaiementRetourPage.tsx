import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { Capsules, IconeCoche } from "@/components/espace/EspaceUI";
import { useTitle } from "@/hooks/useTitle";
import { formatDate } from "@/lib/affichage";
import { CLE_ABONNEMENT_STRIPE, etatCommande, type EtatCommande } from "@/lib/paiementService";
import { FORMULES } from "@/lib/pageSignature";
import { CLE_FORMULE } from "@/lib/pageSignatureService";

/** Intervalle entre deux vérifications, et durée après laquelle on rassure plutôt que d'attendre. */
export const ATTENTE = { intervalleMs: 2000, patienceMs: 30_000 };

/**
 * Retour de Stripe après le paiement (/espace/abonnement/paiement/retour?commande=…).
 * Stripe prévient Prestia par le webhook, en général en quelques secondes : la page vérifie
 * l'état de la commande jusqu'à la confirmation.
 */
export function PaiementRetourPage() {
  useTitle("Paiement");
  const [params] = useSearchParams();
  const id = params.get("commande");
  const queryClient = useQueryClient();
  const debut = useRef(Date.now());

  const etat = useQuery({
    queryKey: ["etat-commande", id],
    queryFn: () => etatCommande(id!),
    enabled: !!id,
    refetchInterval: (q) => (q.state.data?.active ? false : ATTENTE.intervalleMs),
  });
  const confirme = !!etat.data?.active;

  useEffect(() => {
    if (!confirme) return;
    void queryClient.invalidateQueries({ queryKey: CLE_FORMULE });
    void queryClient.invalidateQueries({ queryKey: CLE_ABONNEMENT_STRIPE });
  }, [confirme, queryClient]);

  if (!id || (etat.isSuccess && etat.data === null)) {
    return (
      <Cadre>
        <h1 className="font-display text-title-1 text-ink">Paiement introuvable</h1>
        <p className="mt-2 text-ink-muted">Cette commande n'existe pas, ou n'est pas la vôtre.</p>
        <Actions />
      </Cadre>
    );
  }

  if (confirme && etat.data) return <Confirmation etat={etat.data} />;

  const patience = Date.now() - debut.current > ATTENTE.patienceMs;
  return (
    <Cadre>
      <div role="status" className="flex flex-col items-center gap-4">
        <Capsules className="animate-pulse" />
        <h1 className="font-display text-title-1 text-ink">{patience ? "Paiement bien reçu par Stripe" : "Confirmation du paiement…"}</h1>
        <p className="max-w-sm text-ink-muted">
          {patience
            ? "L'activation de votre formule prend un peu plus de temps que prévu. Cette page se met à jour toute seule ; vous pouvez aussi la quitter, rien n'est perdu."
            : "Stripe nous confirme votre paiement. Cela prend en général quelques secondes."}
        </p>
      </div>
      {patience && <Actions />}
    </Cadre>
  );
}

function Confirmation({ etat }: { etat: EtatCommande }) {
  const nom = FORMULES[etat.formule].nom;
  return (
    <Cadre>
      <span aria-hidden="true" className="mx-auto flex size-14 items-center justify-center rounded-full bg-prune text-on-prune">
        <IconeCoche taille={28} />
      </span>
      <h1 className="mt-5 font-display text-title-1 text-ink">
        {etat.debutDiffere ? `Votre abonnement ${nom} est enregistré` : `Votre formule ${nom} est active`}
      </h1>
      <p className="mt-2 text-ink-muted">
        {etat.debutDiffere
          ? `Votre formule actuelle continue jusqu'au ${formatDate(etat.debutDiffere)} : le premier prélèvement aura lieu à cette date.`
          : etat.jusqua
            ? `Prochain prélèvement le ${formatDate(etat.jusqua)}. Votre reçu vous est envoyé par e-mail.`
            : "Votre reçu vous est envoyé par e-mail."}
      </p>
      <div className="mt-8 flex flex-col items-center gap-3">
        <Link
          to={etat.formule === "signature" ? "/espace/personnaliser" : "/espace/agenda"}
          className="inline-flex h-12 items-center justify-center rounded-full bg-prune px-6 font-semibold text-on-prune no-underline"
        >
          {etat.formule === "signature" ? "Personnaliser ma page" : "Retour à mon agenda"}
        </Link>
        <Link to="/espace/abonnement" className="text-small font-semibold text-ink-muted no-underline hover:text-ink hover:underline">
          Voir mon abonnement
        </Link>
      </div>
    </Cadre>
  );
}

function Actions() {
  return (
    <div className="mt-8 flex flex-col items-center gap-3">
      <Link to="/espace/abonnement" className="inline-flex h-12 items-center justify-center rounded-full bg-prune px-6 font-semibold text-on-prune no-underline">
        Voir mon abonnement
      </Link>
      <Link to="/espace/agenda" className="text-small font-semibold text-ink-muted no-underline hover:text-ink hover:underline">
        Retour à mon agenda
      </Link>
    </div>
  );
}

function Cadre({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto max-w-xl px-4 py-12 sm:px-6">
      <div className="rounded-lg border border-line bg-raised p-6 text-center shadow-card sm:p-10">{children}</div>
    </main>
  );
}
