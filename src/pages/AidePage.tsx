import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { SiteHeader } from "@/components/marketplace/SiteHeader";
import { IconeMail, cx } from "@/components/espace/EspaceUI";
import { FormulaireSupport } from "@/components/support/FormulaireSupport";
import { GlossDit } from "@/components/support/GlossDit";
import { MesDemandes } from "@/components/support/MesDemandes";
import { QuestionsFrequentes, RechercheAide } from "@/components/support/QuestionsFrequentes";
import { useAuth } from "@/hooks/useAuth";
import { useRolePro } from "@/hooks/useRolePro";
import { useTitle } from "@/hooks/useTitle";
import { lienEmail, type Public, type Saisie, type TypeDemande } from "@/lib/support";
import { CLE_COORDONNEES, COORDONNEES_PAR_DEFAUT, coordonneesSupport } from "@/lib/supportService";

/**
 * « Aide et contact », tenu par Gloss.
 * - /espace/aide : dans l'espace pro, avec sa navigation ;
 * - /aide : pour les clients et les visiteurs, avec l'en-tête du site.
 * Paramètres utiles : ?type=probleme&page=/espace/agenda (signalement depuis Gloss), ?sujet=…
 */
export function AidePage() {
  useTitle("Aide et contact");
  const { pathname } = useLocation();
  const dansEspace = pathname.startsWith("/espace");
  const contenu = <CentreAide dansEspace={dansEspace} />;
  if (dansEspace) return contenu;
  return (
    <div className="min-h-dvh bg-surface">
      <SiteHeader />
      {contenu}
    </div>
  );
}

const TYPES_VALIDES: TypeDemande[] = ["question", "probleme", "idee"];

function CentreAide({ dansEspace }: { dansEspace: boolean }) {
  const base = dansEspace ? "/espace/aide" : "/aide";
  const { user } = useAuth();
  const { estPro } = useRolePro();
  const [params] = useSearchParams();
  const [choix, setChoix] = useState<Public>("client");
  const pour: Public = dansEspace || (user && estPro) ? "pro" : user ? "client" : choix;
  const coordonnees = useQuery({ queryKey: CLE_COORDONNEES, queryFn: coordonneesSupport, staleTime: 10 * 60_000 }).data ?? COORDONNEES_PAR_DEFAUT;

  const typeParam = params.get("type");
  const [initial, setInitial] = useState<Partial<Pick<Saisie, "type" | "sujet" | "page">>>(() => ({
    type: TYPES_VALIDES.includes(typeParam as TypeDemande) ? (typeParam as TypeDemande) : undefined,
    page: params.get("page") ?? undefined,
    sujet: params.get("sujet") ?? undefined,
  }));
  const [version, setVersion] = useState(0);
  const [recherche, setRecherche] = useState("");

  const allerAuFormulaire = () => document.getElementById("ecrire")?.scrollIntoView({ behavior: "smooth", block: "start" });

  // Arrivée par « Signaler un problème » (menu de Gloss) : directement au formulaire.
  useEffect(() => {
    if (typeParam) allerAuFormulaire();
  }, [typeParam]);

  const ecrire = (sujet: string) => {
    setInitial({ type: "question", sujet: sujet.slice(0, 120) });
    setVersion((v) => v + 1);
    window.setTimeout(allerAuFormulaire, 0);
  };

  return (
    <main className="mx-auto max-w-[1080px] px-4 py-8 sm:px-6 lg:py-10">
      {/* Accueil de Gloss */}
      <GlossDit humeur="salut" taille={112} className="max-w-[760px]">
        <p className="text-label uppercase tracking-[0.14em] text-prune">Aide et contact</p>
        <h1 className="mt-1 font-display text-title-1 text-ink">Bonjour, je suis Gloss</h1>
        <p className="mt-2 text-ink">
          Je réponds aux questions courantes, et je transmets vos demandes à l'équipe Prestia. Que puis-je pour vous ?
        </p>
      </GlossDit>
      <RechercheAide valeur={recherche} onChange={setRecherche} className="mt-5 max-w-[760px]" />

      {!user && (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <span className="text-small text-ink-muted">Vous êtes</span>
          <div role="radiogroup" aria-label="Vous êtes" className="inline-flex rounded-full bg-nude p-1">
            {(["client", "pro"] as Public[]).map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={choix === p}
                onClick={() => setChoix(p)}
                className={cx(
                  "h-9 rounded-full px-4 text-small font-semibold transition-colors",
                  choix === p ? "bg-raised text-ink shadow-card" : "text-ink-muted hover:text-ink",
                )}
              >
                {p === "client" ? "Client" : "Professionnel"}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <QuestionsFrequentes pour={pour} recherche={recherche} onEcrire={ecrire} />

        <aside aria-label="Contacter l'équipe" className="grid min-w-0 grid-cols-1 gap-4 lg:sticky lg:top-6">
          <div className="rounded-lg border border-line bg-raised p-5">
            <h2 className="font-semibold text-ink">Pas de réponse ici ?</h2>
            <p className="mt-1 text-small text-ink-muted">Écrivez à Gloss : votre demande arrive directement à l'équipe.</p>
            <a
              href="#ecrire"
              onClick={(e) => {
                e.preventDefault();
                allerAuFormulaire();
              }}
              className="mt-3 inline-flex h-11 w-full items-center justify-center rounded-full border border-line font-semibold text-ink no-underline hover:bg-nude"
            >
              Écrire à Gloss
            </a>
          </div>

          <div className="rounded-lg border border-line bg-raised p-5">
            <h2 className="flex items-center gap-2 font-semibold text-ink">
              <span aria-hidden="true" className="text-prune">
                <IconeMail taille={18} />
              </span>
              Par e-mail
            </h2>
            <a href={lienEmail(coordonnees.email)} className="mt-1 block break-all font-semibold text-prune underline-offset-2 hover:underline">
              {coordonnees.email}
            </a>
            <p className="mt-1 text-small text-ink-muted">Réponse {coordonnees.delai}.</p>
          </div>

          {user && <MesDemandes base={base} />}
        </aside>
      </div>

      <section id="ecrire" aria-labelledby="titre-ecrire" className="mt-12 scroll-mt-6 rounded-lg border border-line bg-raised p-5 sm:p-8">
        <h2 id="titre-ecrire" className="font-display text-title-2 text-ink">
          Écrire à Gloss
        </h2>
        <p className="mt-1 text-small text-ink-muted">Une question, un problème, une idée : l'équipe lit tout, et vous répond personnellement.</p>
        <div className="mt-6">
          <FormulaireSupport
            key={version}
            pour={pour}
            emailCompte={user?.email ?? null}
            delai={coordonnees.delai}
            base={base}
            initial={initial}
          />
        </div>
      </section>
    </main>
  );
}
