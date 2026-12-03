import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { Panneau } from "@/components/espace/Formulaire";
import { Button } from "@/components/ui/Button";
import { IconeCategorie } from "@/components/notifications/icones";
import { ReglagesEmails } from "@/components/notifications/ReglagesEmails";
import { useAuth } from "@/hooks/useAuth";
import {
  CATALOGUE,
  enregistrerPreferences,
  getPreferences,
  type NiveauNotification,
  type Preferences,
} from "@/lib/notificationsService";
import { enregistrerMesPreferencesEmails, mesPreferencesEmails, type ChoixEmails } from "@/lib/emailsService";

const NIVEAUX: Array<{ valeur: NiveauNotification; libelle: string }> = [
  { valeur: "important", libelle: "Important" },
  { valeur: "discret", libelle: "Discret" },
  { valeur: "off", libelle: "Jamais" },
];

/** Réglage, type par type, de ce qui allume la pastille, de ce qui reste discret et de ce qui est ignoré. */
export function ReglagesNotifications({ estPro, onFermer }: { estPro: boolean; onFermer: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const cle = ["notification-preferences", user?.id];
  const preferences = useQuery({ queryKey: cle, queryFn: () => getPreferences(user!.id), enabled: !!user });
  const [brouillon, setBrouillon] = useState<Preferences>({});
  const cleEmails = ["emails-preferences", user?.id];
  // Base sans la migration des e-mails : la partie e-mails ne s'affiche simplement pas.
  const emails = useQuery({ queryKey: cleEmails, queryFn: mesPreferencesEmails, enabled: !!user, retry: false });
  const [choixEmails, setChoixEmails] = useState<ChoixEmails>({});
  const [emailsModifies, setEmailsModifies] = useState(false);
  const [voirClient, setVoirClient] = useState(!estPro);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    if (preferences.data) setBrouillon(preferences.data);
  }, [preferences.data]);

  useEffect(() => {
    if (emails.data) setChoixEmails(emails.data.choix);
  }, [emails.data]);

  const changerEmails = (choix: ChoixEmails) => {
    setChoixEmails(choix);
    setEmailsModifies(true);
  };

  const niveau = (type: (typeof CATALOGUE)[number]) => brouillon[type.type] ?? type.defaut;

  async function enregistrer(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    setEnvoi(true);
    setErreur(null);
    try {
      await enregistrerPreferences(user.id, brouillon);
      queryClient.setQueryData(cle, brouillon);
      if (emailsModifies) {
        await enregistrerMesPreferencesEmails(choixEmails);
        queryClient.setQueryData(cleEmails, { email: emails.data?.email ?? "", choix: choixEmails });
      }
      onFermer();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "L'enregistrement n'a pas abouti.");
      setEnvoi(false);
    }
  }

  const sections = estPro
    ? [
        { cle: "pro", titre: "Votre activité", role: "pro" as const },
        { cle: "client", titre: "Quand vous réservez chez un autre professionnel", role: "client" as const },
      ]
    : [{ cle: "client", titre: null, role: "client" as const }];

  return (
    <Panneau
      titre="Mes notifications"
      sousTitre="Vous choisissez ce qui mérite votre attention."
      onFermer={onFermer}
      onSubmit={enregistrer}
      pied={
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="text-small font-semibold text-ink-muted hover:text-ink hover:underline" onClick={() => {
              setBrouillon({});
              if (emails.data) changerEmails({});
            }}>
            Valeurs par défaut
          </button>
          <p className="min-h-[18px] flex-1 text-small text-alerte" role="alert">
            {erreur}
          </p>
          <button type="button" className={boutonSecondaire} onClick={onFermer}>
            Annuler
          </button>
          <Button type="submit" disabled={envoi || preferences.isLoading}>
            {envoi ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </div>
      }
    >
      {/* Légende des trois niveaux */}
      <ul className="grid gap-2 rounded-md bg-nude p-4 text-small text-ink sm:grid-cols-3">
        <li>
          <span className="font-semibold">Important</span>
          <span className="block text-ink-muted">Allume la pastille de la cloche.</span>
        </li>
        <li>
          <span className="font-semibold">Discret</span>
          <span className="block text-ink-muted">Dans la liste, sans pastille.</span>
        </li>
        <li>
          <span className="font-semibold">Jamais</span>
          <span className="block text-ink-muted">Rien n'est enregistré.</span>
        </li>
      </ul>

      {preferences.isLoading ? (
        <p className="mt-6 text-small text-ink-muted">Chargement…</p>
      ) : (
        sections.map((section) => {
          const types = CATALOGUE.filter((c) => c.role === section.role);
          const repliee = section.role === "client" && estPro && !voirClient;
          return (
            <section key={section.cle} className="mt-6">
              {section.titre &&
                (repliee ? (
                  <button
                    type="button"
                    onClick={() => setVoirClient(true)}
                    className="flex w-full items-center justify-between rounded-md border border-line px-4 py-3 text-left font-semibold text-ink hover:bg-surface"
                  >
                    {section.titre}
                    <span className="text-small font-normal text-ink-muted">Afficher</span>
                  </button>
                ) : (
                  <h3 className="font-semibold text-ink">{section.titre}</h3>
                ))}
              {!repliee && (
                <ul className="mt-2 divide-y divide-line">
                  {types.map((t) => (
                    <li key={t.type} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                      <div className="flex min-w-0 gap-3">
                        <IconeCategorie categorie={t.categorie} petite />
                        <div className="min-w-0">
                          <p className="font-semibold text-ink">{t.titre}</p>
                          <p className="text-small text-ink-muted">{t.description}</p>
                        </div>
                      </div>
                      <SelecteurNiveau
                        nom={t.titre}
                        valeur={niveau(t)}
                        defaut={t.defaut}
                        onChange={(v) => setBrouillon((b) => ({ ...b, [t.type]: v }))}
                      />
                    </li>
                  ))}
                </ul>
              )}
              {!repliee && emails.data && (
                <div className="mt-4">
                  <h4 className="text-small font-semibold text-ink">Par e-mail</h4>
                  <p className="mb-2 text-small text-ink-muted">
                    Seulement l'essentiel, jamais de publicité.{emails.data.email && ` Envoyés à ${emails.data.email}.`}
                  </p>
                  <ReglagesEmails
                    role={section.role}
                    titre={`E-mails : ${section.titre ?? "vos rendez-vous"}`}
                    choix={choixEmails}
                    onChange={changerEmails}
                  />
                </div>
              )}
            </section>
          );
        })
      )}

      <p className="mt-6 text-small text-ink-muted">
        Les réglages s'appliquent aux prochaines notifications. Plusieurs événements du même genre se regroupent tant que vous ne les avez pas lus.
      </p>
    </Panneau>
  );
}

function SelecteurNiveau({
  nom,
  valeur,
  defaut,
  onChange,
}: {
  nom: string;
  valeur: NiveauNotification;
  defaut: NiveauNotification;
  onChange: (v: NiveauNotification) => void;
}) {
  return (
    <div role="radiogroup" aria-label={nom} className="inline-flex w-full rounded-full bg-nude p-1 sm:w-auto">
      {NIVEAUX.map((n) => {
        const actif = valeur === n.valeur;
        return (
          <button
            key={n.valeur}
            type="button"
            role="radio"
            aria-checked={actif}
            onClick={() => onChange(n.valeur)}
            title={n.valeur === defaut ? "Réglage par défaut" : undefined}
            className={cx(
              "relative h-9 flex-1 whitespace-nowrap rounded-full px-3 text-small transition-colors sm:flex-none",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
              actif
                ? n.valeur === "important"
                  ? "bg-prune font-semibold text-on-prune"
                  : "bg-raised font-semibold text-ink shadow-card"
                : "text-ink-muted hover:text-ink",
            )}
          >
            {n.libelle}
            {n.valeur === defaut && !actif && <span aria-hidden="true" className="absolute right-1.5 top-1.5 size-1 rounded-full bg-ink-muted/50" />}
          </button>
        );
      })}
    </div>
  );
}
