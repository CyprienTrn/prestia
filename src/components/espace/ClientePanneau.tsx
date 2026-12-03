import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { IconeCorbeille, boutonAlerte, boutonAlertePlein, boutonSecondaire } from "@/components/espace/EspaceUI";
import { Champ, Interrupteur, Intertitre, Panneau } from "@/components/espace/Formulaire";
import { enregistrerCliente, nomComplet, supprimerCliente, type Cliente } from "@/lib/clientesService";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Props = {
  proId: string;
  /** null = nouveau client. */
  cliente: Cliente | null;
  onFermer: () => void;
  onEnregistree: (id: string) => void;
  onSupprimee: () => void;
};

export function ClientePanneau({ proId, cliente, onFermer, onEnregistree, onSupprimee }: Props) {
  const queryClient = useQueryClient();
  const [prenom, setPrenom] = useState(cliente?.prenom ?? "");
  const [nom, setNom] = useState(cliente?.nom ?? "");
  const [telephone, setTelephone] = useState(cliente?.telephone ?? "");
  const [email, setEmail] = useState(cliente?.email ?? "");
  const [accepteRelances, setAccepteRelances] = useState(cliente?.accepteRelances ?? true);
  const [tentee, setTentee] = useState(false);
  const [confirmerSuppression, setConfirmerSuppression] = useState(false);

  const erreurs: Record<string, string> = {};
  if (!prenom.trim()) erreurs.prenom = "Indiquez au moins le prénom.";
  if (!telephone.trim() && !email.trim()) erreurs.contact = "Indiquez un téléphone ou une adresse e-mail.";
  if (email.trim() && !EMAIL.test(email.trim())) erreurs.email = "Cette adresse e-mail semble incomplète.";
  const invalide = Object.keys(erreurs).length > 0;
  const erreur = (cle: string) => (tentee ? erreurs[cle] : undefined);

  const invalider = () => queryClient.invalidateQueries({ queryKey: ["clientes", proId] });

  const enregistrer = useMutation({
    mutationFn: () => enregistrerCliente(proId, { prenom, nom, telephone, email, accepteRelances }, cliente?.id),
    onSuccess: async (id) => {
      await invalider();
      onEnregistree(id);
    },
  });

  const supprimer = useMutation({
    mutationFn: () => supprimerCliente(cliente!.id),
    onSuccess: async () => {
      await invalider();
      onSupprimee();
    },
  });

  function soumettre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTentee(true);
    if (!invalide) enregistrer.mutate();
  }

  const pied = confirmerSuppression ? (
    <div className="flex flex-wrap items-center justify-between gap-3" role="alert">
      <p className="min-w-0 flex-1 text-small text-ink">
        Supprimer définitivement la fiche de {cliente ? nomComplet(cliente) : "ce client"} ? Ses rendez-vous restent dans
        l'agenda, sans lien vers la fiche.
      </p>
      <div className="flex gap-2">
        <button type="button" className={boutonSecondaire} onClick={() => setConfirmerSuppression(false)}>
          Garder
        </button>
        <button type="button" className={boutonAlertePlein} disabled={supprimer.isPending} onClick={() => supprimer.mutate()}>
          {supprimer.isPending ? "Suppression…" : "Supprimer"}
        </button>
      </div>
    </div>
  ) : (
    <div className="space-y-2">
      {(enregistrer.isError || supprimer.isError) && (
        <p className="text-small text-alerte" role="alert">
          {enregistrer.error?.message.startsWith("Une fiche") || enregistrer.error?.message.startsWith("Indiquez")
            ? enregistrer.error.message
            : "L'enregistrement n'a pas abouti. Réessayez dans un instant."}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {cliente ? (
          <button type="button" className={boutonAlerte} onClick={() => setConfirmerSuppression(true)}>
            <IconeCorbeille taille={18} />
            Supprimer la fiche
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          <button type="button" className={boutonSecondaire} onClick={onFermer}>
            Annuler
          </button>
          <Button type="submit" disabled={enregistrer.isPending}>
            {enregistrer.isPending ? "Enregistrement…" : cliente ? "Enregistrer" : "Ajouter le client"}
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <Panneau
      titre={cliente ? "Coordonnées" : "Nouveau client"}
      sousTitre={cliente ? nomComplet(cliente) : "Un client qui réserve en ligne est ajouté automatiquement."}
      onFermer={onFermer}
      onSubmit={soumettre}
      pied={pied}
    >
      <div className="space-y-8">
        <section className="space-y-4">
          <Intertitre>Identité</Intertitre>
          <div className="grid grid-cols-2 gap-3">
            <Champ
              libelle="Prénom"
              value={prenom}
              onChange={(e) => setPrenom(e.target.value)}
              autoComplete="off"
              maxLength={60}
              erreur={erreur("prenom")}
              autoFocus={!cliente}
            />
            <Champ libelle="Nom" facultatif value={nom} onChange={(e) => setNom(e.target.value)} autoComplete="off" maxLength={60} />
          </div>
        </section>

        <section className="space-y-4">
          <Intertitre description="Au moins l'un des deux : pour la confirmation et le rappel la veille.">Contact</Intertitre>
          <Champ
            libelle="Téléphone"
            type="tel"
            inputMode="tel"
            value={telephone}
            onChange={(e) => setTelephone(e.target.value)}
            placeholder="06 12 34 56 78"
            autoComplete="off"
            erreur={erreur("contact")}
          />
          <Champ
            libelle="E-mail"
            type="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="clara@exemple.fr"
            autoComplete="off"
            erreur={erreur("email")}
          />
        </section>

        <section>
          <Intertitre>Préférences</Intertitre>
          <Interrupteur
            actif={accepteRelances}
            onChange={setAccepteRelances}
            libelle="Accepte les propositions de rendez-vous"
            description="Un e-mail l'invite à reprendre rendez-vous quand le délai de la prestation est passé. Il peut s'y opposer à tout moment."
          />
        </section>
      </div>
    </Panneau>
  );
}
