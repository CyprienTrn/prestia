import { Interrupteur } from "@/components/espace/Formulaire";
import { CATALOGUE_EMAILS, avecChoix, emailActif, type ChoixEmails } from "@/lib/emailsService";

/** Interrupteurs des e-mails d'un rôle (réglages du compte et page « Gérer mes e-mails »). */
export function ReglagesEmails({
  role,
  choix,
  onChange,
  titre,
}: {
  role: "pro" | "client";
  choix: ChoixEmails;
  onChange: (choix: ChoixEmails) => void;
  titre?: string;
}) {
  const types = CATALOGUE_EMAILS.filter((e) => e.role === role);
  return (
    <fieldset className="rounded-md border border-line">
      {titre && <legend className="sr-only">{titre}</legend>}
      <ul className="divide-y divide-line">
        {types.map((e) => (
          <li key={e.type} className="px-4 py-3.5">
            <Interrupteur
              actif={emailActif(choix, e.type)}
              onChange={(actif) => onChange(avecChoix(choix, e.type, actif))}
              libelle={e.titre}
              description={e.description}
            />
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
