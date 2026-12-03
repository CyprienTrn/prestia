import { useId, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { AvatarPersonne } from "@/components/equipe/Avatar";
import { boutonAlerte, boutonAlertePlein, boutonIconeDiscret, boutonSecondaire, cx, IconeCorbeille } from "@/components/espace/EspaceUI";
import { Champ, Interrupteur, Intertitre, Panneau } from "@/components/espace/Formulaire";
import { LigneJour } from "@/pages/espace/HorairesPage";
import { formatDate } from "@/lib/affichage";
import {
  COULEURS_EQUIPE,
  LIBELLES_ACCES,
  etatAcces,
  lienInvitation,
  messageEquipe,
  nomComplet,
  type Collaborateur,
  type SaisieCollaborateur,
} from "@/lib/equipe";
import {
  ajouterAbsence,
  ajouterCollaborateur,
  cleEquipe,
  inviterCollaborateur,
  listerAbsences,
  modifierCollaborateur,
  retirerCollaborateur,
  supprimerAbsence,
} from "@/lib/equipeService";
import { aujourdhuiIso, type ExceptionSaisie } from "@/lib/exceptionsPlanningService";
import { JOURS_SEMAINE, erreurJour, type HorairesSemaine } from "@/lib/horairesSemaine";
import type { Prestation } from "@/lib/prestationsService";

type Props = {
  proId: string;
  /** null : nouvelle personne. */
  personne: Collaborateur | null;
  prestations: Prestation[];
  /** Horaires du salon, point de départ des horaires propres. */
  horairesSalon: HorairesSemaine | null;
  /** Une personne de plus peut-elle être active (limite de la formule) ? */
  placeLibre: boolean;
  /** Dans la limite de la formule (accès et réservation possibles). */
  enService: boolean;
  ordreSuivant: number;
  onFermer: () => void;
};

const copie = (h: HorairesSemaine): HorairesSemaine =>
  Object.fromEntries(Object.entries(h).map(([j, v]) => [j, { ouvert: v.ouvert, plages: v.plages.map((p) => ({ ...p })) }])) as HorairesSemaine;

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Fiche d'une personne de l'équipe : identité, horaires, prestations, accès et absences. */
export function FichePersonne({ proId, personne, prestations, horairesSalon, placeLibre, enService, ordreSuivant, onFermer }: Props) {
  const queryClient = useQueryClient();
  const nouvelle = personne === null;
  const titulaire = personne?.titulaire ?? false;
  const [saisie, setSaisie] = useState<SaisieCollaborateur>(() => ({
    prenom: personne?.prenom ?? "",
    nom: personne?.nom ?? "",
    email: personne?.email ?? "",
    couleur: personne?.couleur ?? COULEURS_EQUIPE[ordreSuivant % COULEURS_EQUIPE.length],
    actif: personne?.actif ?? placeLibre,
    reservable: personne?.reservable ?? true,
    toutesPrestations: personne?.toutesPrestations ?? true,
    prestations: personne?.prestations ?? [],
    horaires: personne?.horaires ? copie(personne.horaires) : null,
  }));
  const [tente, setTente] = useState(false);
  const maj = (partiel: Partial<SaisieCollaborateur>) => setSaisie((s) => ({ ...s, ...partiel }));

  const erreurs = {
    prenom: saisie.prenom.trim() ? undefined : "Indiquez son prénom.",
    email: !saisie.email.trim() || EMAIL.test(saisie.email.trim()) ? undefined : "Adresse e-mail invalide.",
    horaires: saisie.horaires && JOURS_SEMAINE.some((j) => saisie.horaires![j.index].ouvert && erreurJour(saisie.horaires![j.index])) ? "Vérifiez les horaires." : undefined,
    prestations: !saisie.toutesPrestations && saisie.prestations.length === 0 ? "Choisissez au moins une prestation." : undefined,
  };
  const valide = !Object.values(erreurs).some(Boolean);

  const enregistrement = useMutation({
    mutationFn: async () => {
      if (personne) await modifierCollaborateur(personne, saisie);
      else await ajouterCollaborateur(proId, saisie, ordreSuivant);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: cleEquipe(proId) });
      onFermer();
    },
  });

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    setTente(true);
    if (valide) enregistrement.mutate();
  };

  const idCouleurs = useId();
  const idPrestations = useId();
  const nom = personne ? (titulaire ? `${personne.prenom} (vous)` : nomComplet(personne)) : "Nouveau collaborateur";

  return (
    <Panneau
      titre={nom}
      sousTitre={titulaire ? "Titulaire du compte" : nouvelle ? "Il pourra relier son propre compte ensuite." : LIBELLES_ACCES[etatAcces(personne!)]}
      onFermer={onFermer}
      onSubmit={soumettre}
      pied={
        <div className="flex flex-wrap items-center justify-end gap-3">
          {enregistrement.isError && (
            <p role="alert" className="mr-auto text-small text-alerte">
              {messageEquipe(enregistrement.error)}
            </p>
          )}
          <Button type="submit" disabled={enregistrement.isPending}>
            {enregistrement.isPending ? "Enregistrement…" : nouvelle ? "Ajouter à l'équipe" : "Enregistrer"}
          </Button>
        </div>
      }
    >
      <div className="grid gap-8">
        <section className="grid gap-4">
          <div className="flex items-center gap-3">
            <AvatarPersonne prenom={saisie.prenom || "?"} couleur={saisie.couleur} taille={48} />
            <div className="grid flex-1 gap-3 sm:grid-cols-2">
              <Champ libelle="Prénom" value={saisie.prenom} onChange={(e) => maj({ prenom: e.target.value })} maxLength={60} erreur={tente ? erreurs.prenom : undefined} autoComplete="off" />
              <Champ libelle="Nom" facultatif value={saisie.nom} onChange={(e) => maj({ nom: e.target.value })} maxLength={60} autoComplete="off" />
            </div>
          </div>
          {!titulaire && (
            <Champ
              libelle="E-mail"
              type="email"
              facultatif
              value={saisie.email}
              onChange={(e) => maj({ email: e.target.value })}
              erreur={tente ? erreurs.email : undefined}
              aide="Pour l'inviter à consulter son agenda et ses clients avec son propre compte."
              autoComplete="off"
            />
          )}
          <div>
            <span id={idCouleurs} className="text-small font-semibold text-ink">
              Couleur dans les plannings
            </span>
            <div role="radiogroup" aria-labelledby={idCouleurs} className="mt-2 flex flex-wrap gap-2">
              {COULEURS_EQUIPE.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={saisie.couleur === c}
                  aria-label={c}
                  onClick={() => maj({ couleur: c })}
                  className={cx(
                    "size-9 rounded-full border-2 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2",
                    saisie.couleur === c ? "scale-110 border-ink" : "border-transparent hover:scale-105",
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </section>

        <section className="grid gap-4">
          <Intertitre>Réservation et accès</Intertitre>
          <Interrupteur
            actif={saisie.reservable}
            onChange={(reservable) => maj({ reservable })}
            libelle="Réservable en ligne"
            description={titulaire ? "Les clients peuvent vous choisir, ou tomber sur vous avec « Peu importe »." : "Les clients peuvent le choisir, ou tomber sur lui avec « Peu importe »."}
          />
          {!titulaire && (
            <Interrupteur
              actif={saisie.actif}
              onChange={(actif) => maj({ actif })}
              disabled={!saisie.actif && !placeLibre && !personne?.actif}
              libelle="Actif"
              description={
                !saisie.actif && !placeLibre && !personne?.actif
                  ? "La formule Essentiel compte 3 personnes actives au plus, vous compris."
                  : "Inactif, il n'est plus réservable et n'a plus accès à son espace. Son historique est gardé."
              }
            />
          )}
        </section>

        <section className="grid gap-3">
          <Intertitre description="Ses horaires propres ne suivent pas les ouvertures exceptionnelles du salon. Les fermetures et congés du salon valent pour tout le monde.">
            Horaires
          </Intertitre>
          <div role="radiogroup" aria-label="Horaires" className="grid grid-cols-2 rounded-full bg-nude p-1">
            {[
              { valeur: false, libelle: "Comme le salon" },
              { valeur: true, libelle: "Horaires propres" },
            ].map((o) => {
              const actif = !!saisie.horaires === o.valeur;
              return (
                <button
                  key={o.libelle}
                  type="button"
                  role="radio"
                  aria-checked={actif}
                  onClick={() => maj({ horaires: o.valeur ? (saisie.horaires ?? (horairesSalon ? copie(horairesSalon) : null)) : null })}
                  disabled={o.valeur && !horairesSalon && !saisie.horaires}
                  className={cx("h-10 rounded-full text-small transition-colors", actif ? "bg-raised font-semibold text-ink shadow-card" : "text-ink-muted hover:text-ink")}
                >
                  {o.libelle}
                </button>
              );
            })}
          </div>
          {saisie.horaires && (
            <ul className="divide-y divide-line">
              {JOURS_SEMAINE.map((j) => (
                <LigneJour
                  key={j.index}
                  index={j.index}
                  horaires={saisie.horaires!}
                  onBasculer={() => {
                    const h = copie(saisie.horaires!);
                    h[j.index].ouvert = !h[j.index].ouvert;
                    if (h[j.index].ouvert && h[j.index].plages.length === 0) h[j.index].plages = [{ debut: 9 * 60, fin: 18 * 60 }];
                    maj({ horaires: h });
                  }}
                  onChange={(plages) => {
                    const h = copie(saisie.horaires!);
                    h[j.index].plages = plages;
                    maj({ horaires: h });
                  }}
                  onCopier={() => {
                    const h = copie(saisie.horaires!);
                    for (const autre of JOURS_SEMAINE) if (h[autre.index].ouvert) h[autre.index].plages = h[j.index].plages.map((p) => ({ ...p }));
                    maj({ horaires: h });
                  }}
                />
              ))}
            </ul>
          )}
          {tente && erreurs.horaires && <p className="text-small text-alerte">{erreurs.horaires}</p>}
        </section>

        <section className="grid gap-3">
          <Intertitre>Prestations</Intertitre>
          <Interrupteur
            actif={saisie.toutesPrestations}
            onChange={(toutesPrestations) => maj({ toutesPrestations })}
            libelle="Toutes les prestations"
            description="Y compris celles que vous ajouterez plus tard."
          />
          {!saisie.toutesPrestations && (
            <fieldset aria-labelledby={idPrestations} className="grid gap-1">
              <legend id={idPrestations} className="sr-only">
                Prestations faites
              </legend>
              {prestations.length === 0 && <p className="text-small text-ink-muted">Aucune prestation pour l'instant.</p>}
              {prestations.map((p) => {
                const coche = saisie.prestations.includes(p.id);
                return (
                  <label key={p.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-nude">
                    <input
                      type="checkbox"
                      className="size-5 accent-prune"
                      checked={coche}
                      onChange={() => maj({ prestations: coche ? saisie.prestations.filter((id) => id !== p.id) : [...saisie.prestations, p.id] })}
                    />
                    <span className="text-ink">{p.nom}</span>
                  </label>
                );
              })}
              {tente && erreurs.prestations && <p className="text-small text-alerte">{erreurs.prestations}</p>}
            </fieldset>
          )}
        </section>

        {personne && !titulaire && <AccesPersonne proId={proId} personne={personne} enService={enService} emailSaisi={saisie.email.trim()} />}
        {personne && <AbsencesPersonne proId={proId} personne={personne} />}
        {personne && !titulaire && <RetirerPersonne proId={proId} personne={personne} onRetiree={onFermer} />}
      </div>
    </Panneau>
  );
}

/* ================================================================== */
/* Accès à son espace                                                  */
/* ================================================================== */

function AccesPersonne({ proId, personne, enService, emailSaisi }: { proId: string; personne: Collaborateur; enService: boolean; emailSaisi: string }) {
  const queryClient = useQueryClient();
  const etat = etatAcces(personne);
  const [annonce, setAnnonce] = useState<string | null>(null);
  const invitation = useMutation({
    mutationFn: (envoyer: boolean) => inviterCollaborateur(personne.id, envoyer),
    onSuccess: async (inv, envoyer) => {
      if (envoyer) setAnnonce(`Invitation envoyée à ${personne.email}.`);
      else {
        try {
          await navigator.clipboard.writeText(lienInvitation(inv.cle));
          setAnnonce("Lien copié. Il est valable 14 jours.");
        } catch {
          setAnnonce(`Lien d'invitation : ${lienInvitation(inv.cle)}`);
        }
      }
      void queryClient.invalidateQueries({ queryKey: cleEquipe(proId) });
    },
  });

  const emailModifie = emailSaisi !== personne.email;
  return (
    <section className="grid gap-3">
      <Intertitre description="Avec son propre compte, il consulte son agenda et les fiches de ses clients. Il ne voit ni vos réglages ni le reste du salon.">
        Accès à son espace
      </Intertitre>
      {!enService && personne.actif ? (
        <p className="rounded-md bg-nude px-4 py-3 text-small text-ink">
          Accès suspendu : votre formule ne couvre pas ce collaborateur. Passez à Signature pour le réactiver.
        </p>
      ) : etat === "relie" ? (
        <p className="rounded-md border border-sauge bg-raised px-4 py-3 text-small text-ink">
          Compte relié{personne.rejointLe ? ` le ${formatDate(personne.rejointLe)}` : ""}. {personne.prenom} voit son agenda et ses clients.
        </p>
      ) : etat === "sans_email" || emailModifie ? (
        <p className="text-small text-ink-muted">
          {emailModifie ? "Enregistrez sa nouvelle adresse e-mail pour l'inviter." : "Ajoutez son adresse e-mail pour l'inviter."}
        </p>
      ) : (
        <>
          {etat === "invite" && personne.invitation && (
            <p className="text-small text-ink-muted">Invitation en attente, valable jusqu'au {formatDate(personne.invitation.expireLe)}.</p>
          )}
          {etat === "expire" && <p className="text-small text-ink-muted">L'invitation a expiré : envoyez-en une nouvelle.</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={boutonSecondaire} disabled={invitation.isPending || !personne.actif} onClick={() => invitation.mutate(true)}>
              {etat === "a_inviter" ? "Envoyer l'invitation" : "Renvoyer l'invitation"}
            </button>
            <button type="button" className={boutonSecondaire} disabled={invitation.isPending || !personne.actif} onClick={() => invitation.mutate(false)}>
              Copier le lien
            </button>
          </div>
        </>
      )}
      {annonce && (
        <p role="status" className="break-words text-small text-ink">
          {annonce}
        </p>
      )}
      {invitation.isError && (
        <p role="alert" className="text-small text-alerte">
          {messageEquipe(invitation.error)}
        </p>
      )}
    </section>
  );
}

/* ================================================================== */
/* Congés et absences                                                  */
/* ================================================================== */

function AbsencesPersonne({ proId, personne }: { proId: string; personne: Collaborateur }) {
  const queryClient = useQueryClient();
  const cle = ["absences", proId, personne.id] as const;
  const absences = useQuery({ queryKey: cle, queryFn: () => listerAbsences(proId, personne.id, aujourdhuiIso()) });
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState<ExceptionSaisie>(() => ({
    type: "conges",
    dateDebut: aujourdhuiIso(),
    dateFin: aujourdhuiIso(),
    heureDebut: "14:00",
    heureFin: "16:00",
    motif: "",
  }));
  const erreur =
    saisie.dateFin < saisie.dateDebut
      ? "La fin doit suivre le début."
      : saisie.type === "fermeture" && (saisie.heureFin ?? "") <= (saisie.heureDebut ?? "")
        ? "L'heure de fin doit suivre l'heure de début."
        : null;

  const ajout = useMutation({
    mutationFn: () => ajouterAbsence(proId, personne.id, { ...saisie, dateFin: saisie.type === "fermeture" ? saisie.dateDebut : saisie.dateFin }),
    onSuccess: async () => {
      setOuvert(false);
      await queryClient.invalidateQueries({ queryKey: cle });
    },
  });
  const suppression = useMutation({
    mutationFn: supprimerAbsence,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cle }),
  });

  const decrire = (a: { type: string; dateDebut: string; dateFin: string; heureDebut: string | null; heureFin: string | null }) =>
    a.type === "conges"
      ? a.dateDebut === a.dateFin
        ? `Congé le ${formatDate(a.dateDebut)}`
        : `Congés du ${formatDate(a.dateDebut)} au ${formatDate(a.dateFin)}`
      : a.type === "ouverture"
        ? `Présence exceptionnelle le ${formatDate(a.dateDebut)}, de ${a.heureDebut} à ${a.heureFin}`
        : a.heureDebut
          ? `Absent le ${formatDate(a.dateDebut)}, de ${a.heureDebut} à ${a.heureFin}`
          : `Absent le ${formatDate(a.dateDebut)}`;

  return (
    <section className="grid gap-3">
      <Intertitre description={`Seule ${personne.titulaire ? "votre" : "sa"} disponibilité change : le reste de l'équipe reste réservable.`}>
        Congés et absences
      </Intertitre>
      {(absences.data ?? []).length === 0 && !absences.isLoading && <p className="text-small text-ink-muted">Aucune absence prévue.</p>}
      {(absences.data ?? []).length > 0 && (
        <ul className="divide-y divide-line rounded-md border border-line">
          {absences.data!.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="text-small text-ink">
                {decrire(a)}
                {a.motif && <span className="text-ink-muted"> · {a.motif}</span>}
              </span>
              <button type="button" aria-label={`Supprimer : ${decrire(a)}`} className={boutonIconeDiscret} onClick={() => suppression.mutate(a.id)}>
                <IconeCorbeille />
              </button>
            </li>
          ))}
        </ul>
      )}
      {ouvert ? (
        <div className="grid gap-3 rounded-md border border-line p-3">
          <div role="radiogroup" aria-label="Type d'absence" className="grid grid-cols-2 rounded-full bg-nude p-1">
            {(
              [
                ["conges", "Jours de congé"],
                ["fermeture", "Quelques heures"],
              ] as const
            ).map(([type, libelle]) => (
              <button
                key={type}
                type="button"
                role="radio"
                aria-checked={saisie.type === type}
                onClick={() => setSaisie((s) => ({ ...s, type }))}
                className={cx("h-9 rounded-full text-small", saisie.type === type ? "bg-raised font-semibold text-ink shadow-card" : "text-ink-muted")}
              >
                {libelle}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Champ libelle={saisie.type === "conges" ? "Du" : "Le"} type="date" value={saisie.dateDebut} min={aujourdhuiIso()} onChange={(e) => setSaisie((s) => ({ ...s, dateDebut: e.target.value, dateFin: s.dateFin < e.target.value ? e.target.value : s.dateFin }))} />
            {saisie.type === "conges" ? (
              <Champ libelle="Au" type="date" value={saisie.dateFin} min={saisie.dateDebut} onChange={(e) => setSaisie((s) => ({ ...s, dateFin: e.target.value }))} />
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Champ libelle="De" type="time" step={900} value={saisie.heureDebut ?? ""} onChange={(e) => setSaisie((s) => ({ ...s, heureDebut: e.target.value }))} />
                <Champ libelle="À" type="time" step={900} value={saisie.heureFin ?? ""} onChange={(e) => setSaisie((s) => ({ ...s, heureFin: e.target.value }))} />
              </div>
            )}
          </div>
          <Champ libelle="Motif" facultatif value={saisie.motif} maxLength={80} onChange={(e) => setSaisie((s) => ({ ...s, motif: e.target.value }))} aide="Visible par vous seul." />
          {(erreur || ajout.isError) && (
            <p role="alert" className="text-small text-alerte">
              {erreur ?? messageEquipe(ajout.error)}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className={boutonSecondaire} onClick={() => setOuvert(false)}>
              Annuler
            </button>
            <button type="button" className={boutonSecondaire} disabled={!!erreur || ajout.isPending} onClick={() => ajout.mutate()}>
              Ajouter l'absence
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={cx(boutonSecondaire, "justify-self-start")} onClick={() => setOuvert(true)}>
          Ajouter une absence
        </button>
      )}
    </section>
  );
}

/* ================================================================== */
/* Retrait                                                             */
/* ================================================================== */

function RetirerPersonne({ proId, personne, onRetiree }: { proId: string; personne: Collaborateur; onRetiree: () => void }) {
  const queryClient = useQueryClient();
  const [confirmer, setConfirmer] = useState(false);
  const retrait = useMutation({
    mutationFn: () => retirerCollaborateur(personne.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: cleEquipe(proId) });
      onRetiree();
    },
  });
  return (
    <section className="border-t border-line pt-5">
      {confirmer ? (
        <div role="alertdialog" aria-label="Retirer de l'équipe" className="grid gap-3 rounded-md border border-line p-4">
          <p className="text-small text-ink">
            {personne.prenom} n'aura plus accès à son espace. Ses rendez-vous à venir vous reviennent ; son historique passe à votre nom.
          </p>
          {retrait.isError && (
            <p role="alert" className="text-small text-alerte">
              {messageEquipe(retrait.error)}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className={boutonSecondaire} onClick={() => setConfirmer(false)}>
              Annuler
            </button>
            <button type="button" className={boutonAlertePlein} disabled={retrait.isPending} onClick={() => retrait.mutate()}>
              Retirer {personne.prenom}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={boutonAlerte} onClick={() => setConfirmer(true)}>
          Retirer de l'équipe
        </button>
      )}
    </section>
  );
}
