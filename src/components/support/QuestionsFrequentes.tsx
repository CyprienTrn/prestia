import { useId, useState } from "react";
import { cx, IconeRecherche } from "@/components/espace/EspaceUI";
import { THEMES, questionsParTheme, rechercher, type Public, type QuestionAide } from "@/lib/support";
import { GlossDit } from "./GlossDit";

/**
 * Questions fréquentes, groupées par thème, avec une recherche qui filtre au fil de la frappe.
 * Rien trouvé : Gloss propose d'écrire la question telle quelle.
 */
export function QuestionsFrequentes({
  pour,
  recherche,
  onEcrire,
}: {
  pour: Public;
  recherche: string;
  onEcrire: (sujet: string) => void;
}) {
  const groupes = questionsParTheme(pour);
  const texte = recherche.trim();
  const resultats = texte ? rechercher(texte, pour) : null;

  if (resultats) {
    return (
      <section aria-labelledby="titre-resultats">
        <h2 id="titre-resultats" className="font-display text-title-2 text-ink">
          {resultats.length === 0 ? "Aucune réponse toute prête" : `${resultats.length} réponse${resultats.length > 1 ? "s" : ""} pour « ${texte} »`}
        </h2>
        {resultats.length === 0 ? (
          <GlossDit humeur="montre" taille={64} ton="doux" className="mt-4">
            <p className="text-ink">
              Je n'ai pas encore la réponse à « {texte} ». Écrivez-moi : l'équipe vous répondra personnellement.
            </p>
            <button
              type="button"
              onClick={() => onEcrire(texte)}
              className="mt-3 inline-flex h-10 items-center rounded-full border border-line bg-raised px-4 text-small font-semibold text-ink hover:bg-nude"
            >
              Poser cette question
            </button>
          </GlossDit>
        ) : (
          <div className="mt-4 divide-y divide-line rounded-lg border border-line bg-raised">
            {resultats.map((q) => (
              <Question key={q.id} q={q} ouverte={resultats.length === 1} />
            ))}
          </div>
        )}
        {resultats.length > 0 && (
          <p className="mt-3 text-small text-ink-muted">
            Pas tout à fait ça ?{" "}
            <button type="button" onClick={() => onEcrire(texte)} className="font-semibold text-prune underline-offset-2 hover:underline">
              Posez votre question à Gloss
            </button>
          </p>
        )}
      </section>
    );
  }

  return (
    <section aria-labelledby="titre-questions-aide">
      <h2 id="titre-questions-aide" className="font-display text-title-2 text-ink">
        Questions fréquentes
      </h2>
      <div className="mt-4 grid gap-6">
        {groupes.map((g) => (
          <div key={g.theme}>
            <h3 className="text-label uppercase tracking-[0.14em] text-ink-muted">{THEMES[g.theme]}</h3>
            <div className="mt-2 divide-y divide-line rounded-lg border border-line bg-raised">
              {g.questions.map((q) => (
                <Question key={q.id} q={q} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Question({ q, ouverte = false }: { q: QuestionAide; ouverte?: boolean }) {
  return (
    <details className="group" open={ouverte || undefined}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3.5 font-semibold text-ink marker:hidden sm:px-5">
        {q.question}
        <span aria-hidden="true" className="flex-none text-title-2 leading-none text-prune transition-transform group-open:rotate-45">
          +
        </span>
      </summary>
      <p className="px-4 pb-4 text-ink-muted sm:px-5">{q.reponse}</p>
    </details>
  );
}

/** Champ de recherche de l'aide (dans la bulle de Gloss). */
export function RechercheAide({ valeur, onChange, className }: { valeur: string; onChange: (v: string) => void; className?: string }) {
  const id = useId();
  const [focus, setFocus] = useState(false);
  return (
    <div className={className}>
      <label htmlFor={id} className="sr-only">
        Rechercher dans l'aide
      </label>
      <div
        className={cx(
          "flex h-12 items-center gap-2 rounded-full border bg-raised px-4 transition-colors",
          focus ? "border-prune ring-2 ring-prune-soft" : "border-line",
        )}
      >
        <span aria-hidden="true" className="text-ink-muted">
          <IconeRecherche taille={18} />
        </span>
        <input
          id={id}
          type="search"
          value={valeur}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          placeholder="Exemple : poser des congés, annuler un rendez-vous"
          className="h-full min-w-0 flex-1 appearance-none bg-transparent text-ink placeholder:text-ink-muted focus:outline-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
        />
        {valeur && (
          <button type="button" onClick={() => onChange("")} className="text-small font-semibold text-ink-muted hover:text-ink">
            Effacer
          </button>
        )}
      </div>
    </div>
  );
}
