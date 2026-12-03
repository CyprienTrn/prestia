import { Link } from "react-router";
import { IconeCoche, boutonSecondaire } from "@/components/espace/EspaceUI";
import { Panneau } from "@/components/espace/Formulaire";
import { TARIFS, parMois, prix } from "@/lib/abonnement";
import { AVANTAGES_SIGNATURE } from "@/lib/pageSignature";

/**
 * Offre Signature, ouverte quand un pro en Essentiel veut publier sa page personnalisée.
 * Mène à la page de paiement, Signature déjà choisie.
 */
export function PanneauOffre({ onFermer }: { onFermer: () => void }) {
  return (
    <Panneau
      titre="Publiez votre page avec Signature"
      sousTitre="Tout ce que vous venez de régler est enregistré : il ne reste qu'à l'activer."
      onFermer={onFermer}
      pied={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" className={boutonSecondaire} onClick={onFermer}>
            Plus tard
          </button>
          <Link
            to="/espace/abonnement/paiement?formule=signature&periode=mensuel"
            className="inline-flex h-11 items-center justify-center rounded-md bg-prune px-4 font-semibold text-on-prune no-underline hover:bg-prune-hover"
          >
            Choisir Signature
          </Link>
        </div>
      }
    >      <div className="overflow-hidden rounded-lg bg-ink p-5 text-raised">
        <p className="text-label font-semibold uppercase tracking-[0.2em] text-corail">Formule Signature</p>
        <p className="mt-1 font-display text-title-1">Une page qui vous ressemble.</p>
        <p className="mt-1 text-small text-raised/80">Vos clients reconnaissent votre univers dès la première seconde.</p>
        <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
          <span className="font-display text-title-1">{prix(TARIFS.signature.mensuel)}</span>
          <span className="text-small text-raised/80">par mois, ou {prix(parMois("signature"))} par mois à l'année</span>
        </p>
      </div>
      <Link to="/espace/abonnement" className="mt-3 inline-block text-small font-semibold text-prune underline-offset-2 hover:underline">
        Comparer les formules et les prix
      </Link>

      <ul className="mt-5 grid gap-3">
        {AVANTAGES_SIGNATURE.map((a) => (
          <li key={a.titre} className="flex gap-3">
            <span aria-hidden="true" className="mt-0.5 flex size-6 flex-none items-center justify-center rounded-full bg-prune text-on-prune">
              <IconeCoche taille={14} />
            </span>
            <span>
              <span className="block font-semibold text-ink">{a.titre}</span>
              <span className="block text-small text-ink-muted">{a.texte}</span>
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-6 text-small text-ink-muted">Un code promo ? Vous pourrez le saisir à l'étape du paiement.</p>
    </Panneau>
  );
}
