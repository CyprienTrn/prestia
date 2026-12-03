import { useState, type FormEvent } from "react";
import { boutonAlertePlein, boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { Interrupteur, Panneau, ZoneTexte } from "@/components/espace/Formulaire";
import { MOTIFS_SIGNALEMENT, type Message, type MotifSignalement } from "@/lib/messagerieService";
import { IconeBloquer, IconeDrapeau, deNom } from "@/components/messagerie/outils";

/* ================================================================== */
/* Signaler un message                                                 */
/* ================================================================== */

type SignalementProps = {
  message: Message;
  nom: string;
  dejaBloquee: boolean;
  onFermer: () => void;
  onEnvoyer: (motif: MotifSignalement, details: string, bloquer: boolean) => Promise<void>;
};

export function PanneauSignalement({ message, nom, dejaBloquee, onFermer, onEnvoyer }: SignalementProps) {
  const [motif, setMotif] = useState<MotifSignalement | null>(null);
  const [details, setDetails] = useState("");
  const [bloquer, setBloquer] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function envoyer(event: FormEvent) {
    event.preventDefault();
    if (!motif || envoi) return;
    setEnvoi(true);
    setErreur(null);
    try {
      await onEnvoyer(motif, details, bloquer);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Le signalement n'a pas pu être envoyé.");
      setEnvoi(false);
    }
  }

  return (
    <Panneau
      titre="Signaler ce message"
      sousTitre="Votre signalement reste confidentiel."
      onFermer={onFermer}
      onSubmit={envoyer}
      pied={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-h-[18px] text-small text-alerte" role="alert">
            {erreur}
          </p>
          <div className="ml-auto flex gap-2">
            <button type="button" className={boutonSecondaire} onClick={onFermer}>
              Annuler
            </button>
            <button type="submit" className={boutonAlertePlein} disabled={!motif || envoi}>
              {envoi ? "Envoi…" : "Envoyer le signalement"}
            </button>
          </div>
        </div>
      }
    >
      <figure className="rounded-md border-l-4 border-alerte/60 bg-surface px-4 py-3">
        <figcaption className="text-label text-ink-muted">Message {deNom(nom)}</figcaption>
        <blockquote className="mt-1 line-clamp-4 whitespace-pre-wrap break-words text-ink">{message.contenu}</blockquote>
      </figure>

      <fieldset className="mt-6">
        <legend className="font-semibold text-ink">Pour quelle raison ?</legend>
        <div className="mt-3 space-y-2">
          {MOTIFS_SIGNALEMENT.map((m) => {
            const actif = motif === m.valeur;
            return (
              <label
                key={m.valeur}
                className={cx(
                  "flex cursor-pointer items-center gap-3 rounded-md border px-4 py-3 transition-colors",
                  "focus-within:ring-2 focus-within:ring-prune",
                  actif ? "border-alerte/50 bg-alerte/5" : "border-line hover:bg-surface",
                )}
              >
                <input
                  type="radio"
                  name="motif"
                  value={m.valeur}
                  checked={actif}
                  onChange={() => setMotif(m.valeur)}
                  className="size-4 accent-[#B3261E]"
                />
                <span className="text-ink">{m.libelle}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-6">
        <ZoneTexte
          libelle="Précisions"
          facultatif
          rows={3}
          maxLength={1000}
          value={details}
          placeholder="Ce qui s'est passé, si vous souhaitez l'expliquer."
          onChange={(event) => setDetails(event.target.value)}
        />
      </div>

      {!dejaBloquee && (
        <div className="mt-6 rounded-md bg-surface p-4">
          <Interrupteur
            actif={bloquer}
            onChange={setBloquer}
            libelle="Bloquer aussi la conversation"
            description={`Ni vous ni ${nom} ne pourrez plus y écrire.`}
          />
        </div>
      )}

      <p className="mt-6 flex gap-2 text-small text-ink-muted">
        <span className="mt-0.5 flex-none text-alerte">
          <IconeDrapeau />
        </span>
        L'équipe Prestia reçoit une copie de ce message pour l'examiner. {nom} n'est pas prévenue de votre signalement.
      </p>
    </Panneau>
  );
}

/* ================================================================== */
/* Bloquer une conversation                                            */
/* ================================================================== */

type BlocageProps = {
  nom: string;
  onFermer: () => void;
  onConfirmer: () => Promise<void>;
};

export function PanneauBlocage({ nom, onFermer, onConfirmer }: BlocageProps) {
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function confirmer(event: FormEvent) {
    event.preventDefault();
    setEnvoi(true);
    setErreur(null);
    try {
      await onConfirmer();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Le blocage n'a pas abouti.");
      setEnvoi(false);
    }
  }

  return (
    <Panneau
      titre={`Bloquer ${nom} ?`}
      onFermer={onFermer}
      onSubmit={confirmer}
      pied={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-h-[18px] text-small text-alerte" role="alert">
            {erreur}
          </p>
          <div className="ml-auto flex gap-2">
            <button type="button" className={boutonSecondaire} onClick={onFermer}>
              Annuler
            </button>
            <button type="submit" className={boutonAlertePlein} disabled={envoi}>
              {envoi ? "Blocage…" : "Bloquer"}
            </button>
          </div>
        </div>
      }
    >
      <div className="flex items-start gap-4">
        <span className="flex size-12 flex-none items-center justify-center rounded-b-[10px] rounded-t-full bg-alerte/10 text-alerte">
          <IconeBloquer taille={22} />
        </span>
        <ul className="space-y-3 text-ink">
          <li>Ni vous ni {nom} ne pourrez plus envoyer de message dans cette conversation.</li>
          <li>{nom} n'est pas prévenue : la conversation lui apparaît simplement comme fermée.</li>
          <li>L'historique reste visible, et vous pourrez débloquer à tout moment.</li>
        </ul>
      </div>
      <p className="mt-6 rounded-md bg-surface px-4 py-3 text-small text-ink-muted">
        Un message vous a semblé déplacé ? Vous pouvez aussi le signaler : touchez-le, puis choisissez « Signaler ».
      </p>
    </Panneau>
  );
}
