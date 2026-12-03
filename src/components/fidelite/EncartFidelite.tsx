import { CarteFidelite } from "@/components/fidelite/CarteFidelite";
import { useProgrammePublic } from "@/hooks/useFidelite";
import { formatUnites, regleCumul } from "@/lib/fideliteService";

/** Page publique : le programme de fidélité de la pro, s'il est actif. Rien ne s'affiche sinon. */
export function EncartFidelite({ proId, atelier }: { proId: string; atelier: string }) {
  const { data: programme } = useProgrammePublic(proId);
  if (!programme) return null;

  // Solde d'exemple : de quoi montrer à quoi ressemble une carte qui se remplit.
  const exemple =
    programme.mode === "tampons"
      ? Math.max(1, Math.round(programme.tamponsCarte / 3))
      : programme.bonusBienvenue || Math.round((programme.recompenses[0]?.seuil ?? 100) * 0.6);

  return (
    <section aria-labelledby="titre-fidelite" className="scroll-mt-24 overflow-hidden rounded-lg border border-line bg-raised" id="fidelite">
      <div className="grid gap-6 p-5 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-center sm:p-6">
        <div className="mx-auto w-[210px] -rotate-6 sm:w-[200px]" aria-hidden="true">
          <CarteFidelite
            apparence={{
              nom: programme.nom,
              atelier,
              couleur: programme.couleur,
              motif: programme.motif,
              mode: programme.mode,
              tamponsCarte: programme.tamponsCarte,
              message: programme.message,
            }}
            titulaire="Votre nom"
            numero="•••• ••••"
            solde={exemple}
            recompenses={programme.recompenses}
            regle={regleCumul(programme)}
            retournable={false}
          />
        </div>
        <div className="min-w-0">
          <p className="text-label uppercase tracking-[0.14em] text-[color:var(--teinte,#7A2E4D)]">Carte de fidélité</p>
          <h2 id="titre-fidelite" className="mt-1 font-display text-title-2 text-ink">
            {programme.nom}
          </h2>
          <p className="mt-1 text-small text-ink-muted">
            {regleCumul(programme)}
            {programme.bonusBienvenue > 0 && ` · ${formatUnites(programme.bonusBienvenue, programme.mode)} offerts à l'ouverture`}
          </p>
          {programme.recompenses.length > 0 && (
            <ul className="mt-4 space-y-2">
              {programme.recompenses.slice(0, 3).map((r) => (
                <li key={`${r.seuil}-${r.titre}`} className="flex items-center gap-3">
                  <span className="w-20 flex-none rounded-full bg-nude px-2.5 py-1 text-center text-[12px] font-semibold tabular-nums text-ink">
                    {formatUnites(r.seuil, programme.mode)}
                  </span>
                  <span className="min-w-0 truncate text-ink">{r.titre}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-small text-ink-muted">
            Gratuite et automatique : votre carte s'ouvre après votre premier rendez-vous, et vous la retrouvez dans votre compte.
          </p>
        </div>
      </div>
    </section>
  );
}
