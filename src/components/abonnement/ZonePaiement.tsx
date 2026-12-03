import { Icone } from "@/components/espace/EspaceUI";
import { MODE_PAIEMENT, type ModePaiement } from "@/lib/paiement";

const IconeCadenas = () => (
  <Icone taille={20}>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </Icone>
);

const ETAPES: Record<ModePaiement, string[]> = {
  stripe: [
    "Vous validez : la page de paiement sécurisée de Stripe s'ouvre.",
    "Vous saisissez votre carte. Prestia ne voit jamais son numéro.",
    "Vous revenez sur Prestia, votre formule est active.",
  ],
  manuel: [
    "Validez votre commande : elle est enregistrée au prix affiché, code promo compris.",
    "Vous recevez par e-mail un lien de paiement sécurisé.",
    "Votre formule est activée dès réception du paiement.",
  ],
};

/**
 * Comment la commande sera réglée.
 * - `gratuit` : rien à payer aujourd'hui (code à 100 % ou premier prélèvement différé) ;
 * - `premierPrelevement` : date du premier prélèvement quand la formule est déjà payée jusque-là.
 */
export function ZonePaiement({
  gratuit,
  premierPrelevement = null,
  mode = MODE_PAIEMENT,
}: {
  gratuit: boolean;
  premierPrelevement?: string | null;
  mode?: ModePaiement;
}) {
  if (gratuit && mode === "manuel") {
    return (
      <div className="rounded-lg border border-line bg-raised p-5">
        <p className="font-semibold text-ink">Rien à régler</p>
        <p className="mt-1 text-small text-ink-muted">Votre code couvre tout le montant : votre formule est activée dès la validation.</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-raised" data-paiement={mode}>
      <div className="flex items-center gap-3 border-b border-line bg-surface px-5 py-3">
        <span className="flex size-9 flex-none items-center justify-center rounded-full bg-prune-soft text-prune">
          <IconeCadenas />
        </span>
        <div>
          <p className="font-semibold text-ink">{gratuit ? "Rien à régler aujourd'hui" : "Paiement sécurisé"}</p>
          <p className="text-small text-ink-muted">
            {gratuit
              ? premierPrelevement
                ? `Votre carte est enregistrée par Stripe. Premier prélèvement le ${premierPrelevement}.`
                : "Votre carte est enregistrée par Stripe pour les prélèvements suivants."
              : "Carte bancaire, sans que Prestia ne voie jamais votre numéro."}
          </p>
        </div>
      </div>
      <div className="p-5">
        <ol className="grid gap-3 text-small text-ink">
          {ETAPES[mode].map((etape, i) => (
            <li key={etape} className="flex gap-3">
              <span aria-hidden="true" className="flex size-6 flex-none items-center justify-center rounded-full bg-nude text-label text-ink">
                {i + 1}
              </span>
              <span className="pt-0.5">{etape}</span>
            </li>
          ))}
        </ol>
        {mode === "stripe" && (
          <p className="mt-4 border-t border-line pt-3 text-small text-ink-muted">
            Prélèvement automatique à chaque échéance. Vous arrêtez quand vous voulez depuis la page Abonnement.
          </p>
        )}
      </div>
    </div>
  );
}
