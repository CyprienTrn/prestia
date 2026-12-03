import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { EtatCarte } from "@/components/espace/EspaceUI";
import { ReglagesEmails } from "@/components/notifications/ReglagesEmails";
import { Button } from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/PageLoader";
import { useTitle } from "@/hooks/useTitle";
import { preferencesParJeton, reglerParJeton, sansEmail, type ChoixEmails } from "@/lib/emailsService";

/**
 * Page « Gérer mes e-mails » (route /emails?jeton=…), ouverte depuis le bas de chaque e-mail :
 * on règle ses e-mails sans se connecter, clients sans compte compris.
 */
export function PreferencesEmailsPage() {
  useTitle("Gérer mes e-mails");
  const [params] = useSearchParams();
  const jeton = params.get("jeton") ?? "";
  const lecture = useQuery({ queryKey: ["emails-par-jeton", jeton], queryFn: () => preferencesParJeton(jeton), retry: false });
  const [choix, setChoix] = useState<ChoixEmails>({});
  const [etat, setEtat] = useState<"repos" | "envoi" | "enregistre" | "plus-rien">("repos");
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    if (lecture.data) setChoix(lecture.data.choix);
  }, [lecture.data]);

  async function enregistrer(suivant: ChoixEmails, apres: "enregistre" | "plus-rien") {
    setEtat("envoi");
    setErreur(null);
    try {
      await reglerParJeton(jeton, suivant);
      setChoix(suivant);
      setEtat(apres);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "L'enregistrement n'a pas abouti.");
      setEtat("repos");
    }
  }

  return (
    <div className="min-h-dvh bg-nude px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-xl">
        <Link to="/" className="font-display text-title-2 font-semibold text-ink no-underline">
          Prestia<span className="text-prune">.</span>
        </Link>

        {lecture.isLoading ? (
          <PageLoader variant="global" pleinEcran={false} />
        ) : lecture.isError || !lecture.data ? (
          <div className="mt-8">
            <EtatCarte ton="alerte" titre="Ce lien n'est plus valable">
              {lecture.error instanceof Error ? lecture.error.message : "Utilisez le lien du dernier e-mail reçu, ou réglez vos e-mails depuis votre compte."}
            </EtatCarte>
          </div>
        ) : (
          <main className="mt-6 rounded-lg bg-raised p-6 shadow-card sm:p-10">
            <p className="text-label uppercase tracking-[0.14em] text-prune">Vos e-mails</p>
            <h1 className="mt-2 font-display text-title-1 text-ink">Choisissez ce que vous recevez</h1>
            <p className="mt-2 text-ink">
              Pour l'adresse <span className="font-semibold">{lecture.data.email}</span>. Prestia n'envoie que l'essentiel sur vos rendez-vous, jamais de publicité.
            </p>

            {etat === "plus-rien" ? (
              <div role="status" className="mt-6 rounded-md bg-surface p-5">
                <p className="font-semibold text-ink">C'est fait : vous ne recevrez plus d'e-mail de Prestia.</p>
                <p className="mt-1 text-small text-ink-muted">
                  Vos rendez-vous restent valables. Pensez à les noter : aucun rappel ne vous sera envoyé.
                </p>
                <button
                  type="button"
                  className="mt-3 text-small font-semibold text-prune underline-offset-2 hover:underline"
                  onClick={() => enregistrer({ ...choix, tous: true }, "enregistre")}
                >
                  Finalement, recevoir à nouveau les e-mails
                </button>
              </div>
            ) : (
              <>
                {lecture.data.pro && (
                  <section className="mt-6">
                    <h2 className="mb-2 font-semibold text-ink">Votre activité</h2>
                    <ReglagesEmails role="pro" titre="Votre activité" choix={choix} onChange={setChoix} />
                  </section>
                )}
                <section className="mt-6">
                  {lecture.data.pro && <h2 className="mb-2 font-semibold text-ink">Quand vous réservez</h2>}
                  <ReglagesEmails role="client" titre="Vos rendez-vous" choix={choix} onChange={setChoix} />
                </section>

                <p role="status" aria-live="polite" className="mt-4 min-h-[18px] text-small">
                  {erreur ? <span className="text-alerte">{erreur}</span> : etat === "enregistre" ? <span className="font-semibold text-sauge">Vos choix sont enregistrés.</span> : null}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={etat === "envoi"}
                    className="h-11 rounded-full px-1 text-small font-semibold text-ink-muted underline-offset-2 hover:text-ink hover:underline"
                    onClick={() => enregistrer(sansEmail(choix), "plus-rien")}
                  >
                    Ne plus recevoir aucun e-mail
                  </button>
                  <Button type="button" disabled={etat === "envoi"} onClick={() => enregistrer(choix, "enregistre")}>
                    {etat === "envoi" ? "Enregistrement…" : "Enregistrer mes choix"}
                  </Button>
                </div>
              </>
            )}
          </main>
        )}
      </div>
    </div>
  );
}
