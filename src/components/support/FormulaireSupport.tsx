import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { IconeCoche, cx } from "@/components/espace/EspaceUI";
import { Champ, ChampSelect, ZoneTexte } from "@/components/espace/Formulaire";
import { Button } from "@/components/ui/Button";
import {
  LIMITES,
  THEMES,
  THEMES_DE,
  TYPES,
  erreursSaisie,
  libelleType,
  type Public,
  type Saisie,
  type Theme,
  type TypeDemande,
} from "@/lib/support";
import { ErreurSupport, envoyerDemande } from "@/lib/supportService";
import { GlossDit } from "./GlossDit";

export type Envoi = { id: string; numero: number; email: string; type: TypeDemande };

/**
 * « Écrire à Gloss » : une question, un problème ou une idée.
 * Connecté : la réponse arrive sur l'adresse du compte et dans « Mes demandes ».
 * Sans compte : l'adresse est demandée.
 */
export function FormulaireSupport({
  pour,
  emailCompte,
  delai,
  base,
  initial,
}: {
  pour: Public;
  /** Adresse du compte ; absente sans connexion. */
  emailCompte: string | null;
  delai: string;
  /** « /aide » ou « /espace/aide » : pour le lien vers la demande. */
  base: string;
  initial?: Partial<Pick<Saisie, "type" | "sujet" | "page" | "theme">>;
}) {
  const connecte = !!emailCompte;
  const [s, setS] = useState<Saisie>({
    type: initial?.type ?? null,
    theme: initial?.theme ?? "",
    sujet: initial?.sujet ?? "",
    message: "",
    email: "",
    nom: "",
    page: initial?.page ?? "",
  });
  const [piege, setPiege] = useState("");
  const [tente, setTente] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState<Envoi | null>(null);

  const erreurs = tente ? erreursSaisie(s, { connecte }) : {};
  const maj = (modif: Partial<Saisie>) => setS((avant) => ({ ...avant, ...modif }));

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setTente(true);
    if (Object.keys(erreursSaisie(s, { connecte })).length > 0) return;
    setEnCours(true);
    setErreur(null);
    try {
      const r = await envoyerDemande({
        type: s.type!,
        theme: s.theme as Theme,
        sujet: s.sujet,
        message: s.message,
        email: connecte ? undefined : s.email,
        nom: connecte ? undefined : s.nom,
        page: s.type === "probleme" ? s.page : undefined,
        piege,
      });
      setEnvoi({ ...r, email: r.email || emailCompte || s.email, type: s.type! });
    } catch (err) {
      setErreur(err instanceof ErreurSupport ? err.message : "Votre demande n'a pas pu partir. Réessayez dans un instant.");
    } finally {
      setEnCours(false);
    }
  }

  if (envoi) {
    return (
      <div role="status">
        <GlossDit humeur="content" taille={96}>
          <p className="text-label uppercase tracking-[0.14em] text-prune">Demande n° {envoi.numero}</p>
          <h3 className="mt-1 font-display text-title-2 text-ink">C'est noté, merci</h3>
          <p className="mt-2 text-ink">
            J'ai transmis {libelleType(envoi.type)} à l'équipe. Une copie vient de partir à <strong className="font-semibold">{envoi.email}</strong>, et
            l'équipe vous répond {delai}.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {connecte && envoi.id && (
              <Link
                to={`${base}/demandes/${envoi.id}`}
                className="inline-flex h-11 items-center rounded-full border border-line bg-raised px-5 font-semibold text-ink no-underline hover:bg-nude"
              >
                Suivre ma demande
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                setEnvoi(null);
                setTente(false);
                setS({ type: null, theme: "", sujet: "", message: "", email: s.email, nom: s.nom, page: "" });
              }}
              className="text-small font-semibold text-prune underline-offset-2 hover:underline"
            >
              Écrire une autre demande
            </button>
          </div>
        </GlossDit>
      </div>
    );
  }

  const themes = THEMES_DE[pour];

  return (
    <form onSubmit={envoyer} noValidate className="grid gap-5">
      <fieldset>
        <legend className="text-small font-semibold text-ink">Vous écrivez pour</legend>
        <div role="radiogroup" aria-label="Type de demande" className="mt-2 grid gap-2 sm:grid-cols-3">
          {(Object.keys(TYPES) as TypeDemande[]).map((t) => {
            const actif = s.type === t;
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={actif}
                onClick={() => maj({ type: t })}
                className={cx(
                  "rounded-md border-2 bg-raised p-3 text-left transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2",
                  actif ? "border-prune" : "border-line hover:border-ink-muted",
                )}
              >
                <span className="flex items-center gap-2 font-semibold text-ink">
                  <span
                    aria-hidden="true"
                    className={cx("flex size-4 flex-none items-center justify-center rounded-full border-2", actif ? "border-prune bg-prune text-on-prune" : "border-line")}
                  >
                    {actif && <IconeCoche taille={10} />}
                  </span>
                  {TYPES[t].titre}
                </span>
                <span className="mt-1 block pl-6 text-small text-ink-muted">{TYPES[t].texte}</span>
              </button>
            );
          })}
        </div>
        {erreurs.type && <p className="mt-1 text-small text-alerte">{erreurs.type}</p>}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <ChampSelect
          libelle="Thème"
          value={s.theme}
          onChange={(e) => maj({ theme: e.target.value as Theme })}
          options={[{ valeur: "", libelle: "Choisir…" }, ...themes.map((t) => ({ valeur: t, libelle: THEMES[t] }))]}
          erreur={erreurs.theme}
        />
        <Champ
          libelle="Sujet"
          value={s.sujet}
          maxLength={LIMITES.sujetMax}
          placeholder={s.type ? TYPES[s.type].sujet : "En une ligne"}
          onChange={(e) => maj({ sujet: e.target.value })}
          erreur={erreurs.sujet}
        />
      </div>

      <ZoneTexte
        libelle="Votre message"
        value={s.message}
        maxLength={LIMITES.messageMax}
        rows={6}
        placeholder={
          s.type === "probleme"
            ? "Ce que vous faisiez, ce qui s'est passé, et ce que vous attendiez."
            : "Tout ce qui peut aider l'équipe à vous répondre."
        }
        onChange={(e) => maj({ message: e.target.value })}
        erreur={erreurs.message}
      />

      {s.type === "probleme" && (
        <Champ
          libelle="Page concernée"
          facultatif
          value={s.page}
          maxLength={200}
          placeholder="Exemple : Agenda, ou l'adresse de la page"
          onChange={(e) => maj({ page: e.target.value })}
        />
      )}

      {!connecte && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Champ libelle="Votre nom" facultatif value={s.nom} autoComplete="name" maxLength={80} onChange={(e) => maj({ nom: e.target.value })} />
          <Champ
            libelle="Votre e-mail"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={s.email}
            onChange={(e) => maj({ email: e.target.value })}
            erreur={erreurs.email}
            aide="La réponse arrive à cette adresse."
          />
        </div>
      )}

      {/* Invisible pour les personnes : seuls les robots le remplissent. */}
      <div aria-hidden="true" className="absolute left-[-10000px] top-auto h-px w-px overflow-hidden">
        <label>
          Site web
          <input tabIndex={-1} autoComplete="off" value={piege} onChange={(e) => setPiege(e.target.value)} name="site_web" />
        </label>
      </div>

      <div className="flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-small text-ink-muted">
          {connecte ? (
            <>
              Réponse à <strong className="font-semibold text-ink">{emailCompte}</strong> et dans « Mes demandes », {delai}.
            </>
          ) : (
            <>Réponse par e-mail, {delai}.</>
          )}
        </p>
        <div className="[&>button]:h-12 [&>button]:w-full sm:[&>button]:w-auto sm:[&>button]:px-8">
          <Button type="submit" disabled={enCours}>
            {enCours ? "Envoi…" : "Envoyer à Gloss"}
          </Button>
        </div>
      </div>
      {erreur && (
        <p role="alert" className="text-small text-alerte">
          {erreur}
        </p>
      )}
    </form>
  );
}
