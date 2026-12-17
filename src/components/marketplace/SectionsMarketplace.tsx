import type { ReactNode } from "react";
import { Link } from "react-router";
import { Icon } from "@/components/ui/Icon";
import { Goutte } from "./HeroMarketplace";

const ETAPES: Array<{ icone: ReactNode; titre: string; texte: string }> = [
  { icone: <Icon name="search" size={20} />, titre: "Trouvez", texte: "Cherchez par ville ou autour de vous, puis comparez les réalisations et les tarifs." },
  { icone: <Icon name="calendar" size={20} />, titre: "Choisissez", texte: "Une prestation, puis un créneau libre dans l'agenda du professionnel, en temps réel." },
  { icone: <Icon name="check" size={20} />, titre: "C'est réservé", texte: "Sans créer de compte : la confirmation arrive par e-mail, avec le rendez-vous pour votre agenda." },
];

/** « Comment ça marche » : trois étapes, sous les résultats. Empilées sur téléphone, en ligne sur ordinateur. */
export function CommentCaMarche() {
  return (
    <section aria-labelledby="titre-etapes" className="mx-auto w-full max-w-[1320px] px-5 sm:px-6">
      <h2 id="titre-etapes" className="font-display text-title-1 text-ink">
        Comment ça marche
      </h2>
      <ol className="mt-4 grid gap-3 md:mt-6 md:grid-cols-3 md:gap-5">
        {ETAPES.map((e, i) => (
          <li key={e.titre} className="flex gap-3.5 rounded-[20px] bg-raised p-4 shadow-card md:flex-col md:p-6">
            <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-full bg-prune-soft text-prune">
              {e.icone}
            </span>
            <div className="min-w-0">
              <p className="font-semibold text-ink md:font-display md:text-title-2">
                {i + 1}. {e.titre}
              </p>
              <p className="mt-0.5 text-small text-ink-muted md:mt-1.5 md:text-body">{e.texte}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Appel aux professionnels : créer sa page (inscription en tant que prothésiste). */
export function AppelPros() {
  return (
    <section className="mx-auto w-full max-w-[1320px] px-5 sm:px-6">
      <div className="relative isolate overflow-hidden rounded-[20px] bg-prune p-5 text-on-prune sm:p-8 md:flex md:items-center md:justify-between md:gap-10 md:p-10">
        <Goutte className="absolute -right-2 -top-3 -z-10 h-28 text-corail opacity-35 md:right-8 md:top-1/2 md:h-48 md:-translate-y-1/2" />
        <div className="max-w-[620px]">
          <p className="text-label font-semibold uppercase tracking-[0.12em] text-on-prune/85">Vous êtes prothésiste ongulaire ?</p>
          <h2 className="mt-2 font-display text-title-1 text-on-prune">Votre page, votre agenda, vos clients</h2>
          <p className="mt-2 text-on-prune/90">
            Apparaissez dans l'annuaire, recevez des réservations en ligne et gérez votre activité depuis votre ordinateur ou votre téléphone.
          </p>
        </div>
        <Link
          to="/register?role=pro"
          className="mt-4 inline-flex h-12 flex-none items-center justify-center rounded-md bg-raised px-6 font-semibold text-ink no-underline transition-colors hover:bg-nude md:mt-0"
        >
          Créer ma page
        </Link>
      </div>
    </section>
  );
}
