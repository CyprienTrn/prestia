import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { IconeCorbeille, boutonAlerte, boutonAlertePlein, boutonSecondaire } from "@/components/espace/EspaceUI";
import { Champ, ChampSelect, Interrupteur, Intertitre, Panneau } from "@/components/espace/Formulaire";
import { formatDate } from "@/lib/affichage";
import { listClientes, nomComplet } from "@/lib/clientesService";
import { listPrestations } from "@/lib/prestationsService";
import {
  MAX_A_LA_UNE,
  listRealisations,
  modifierRealisation,
  supprimerRealisation,
  type Realisation,
} from "@/lib/portfolioService";

/** Rafraîchit tout ce qui affiche des réalisations. */
export function invaliderRealisations(queryClient: ReturnType<typeof useQueryClient>, proId: string) {
  queryClient.invalidateQueries({ queryKey: ["realisations", proId] });
  queryClient.invalidateQueries({ queryKey: ["realisations-cliente"] });
  queryClient.invalidateQueries({ queryKey: ["page-publique"] });
}

type Props = {
  proId: string;
  realisation: Realisation;
  onFermer: () => void;
};

export function RealisationPanneau({ proId, realisation, onFermer }: Props) {
  const queryClient = useQueryClient();

  // Listes partagées avec les pages Prestations, Clients et Portfolio (même cache).
  const { data: prestations = [] } = useQuery({ queryKey: ["prestations", proId], queryFn: () => listPrestations(proId) });
  const { data: clientes = [] } = useQuery({ queryKey: ["clientes", proId], queryFn: () => listClientes(proId) });
  const { data: realisations = [] } = useQuery({ queryKey: ["realisations", proId], queryFn: () => listRealisations(proId) });
  const nbALaUne = realisations.filter((r) => r.aLaUne && r.id !== realisation.id).length;

  const [legende, setLegende] = useState(realisation.legende);
  const [prestationId, setPrestationId] = useState(realisation.prestationId ?? "");
  const [clienteId, setClienteId] = useState(realisation.clienteId ?? "");
  const [visible, setVisible] = useState(realisation.visible);
  const [aLaUne, setALaUne] = useState(realisation.aLaUne);
  const [confirmerSuppression, setConfirmerSuppression] = useState(false);

  const uneComplete = !realisation.aLaUne && nbALaUne >= MAX_A_LA_UNE;

  const enregistrer = useMutation({
    mutationFn: () =>
      modifierRealisation(realisation.id, {
        legende,
        prestationId: prestationId || null,
        clienteId: clienteId || null,
        visible: aLaUne ? true : visible,
        aLaUne,
        ...(aLaUne && !realisation.aLaUne ? { ordreUne: nbALaUne } : {}),
      }),
    onSuccess: () => {
      invaliderRealisations(queryClient, proId);
      onFermer();
    },
  });

  const supprimer = useMutation({
    mutationFn: () => supprimerRealisation(realisation),
    onSuccess: () => {
      invaliderRealisations(queryClient, proId);
      onFermer();
    },
  });

  function soumettre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    enregistrer.mutate();
  }

  const pied = confirmerSuppression ? (
    <div className="flex flex-wrap items-center justify-between gap-3" role="alert">
      <p className="min-w-0 flex-1 text-small text-ink">Supprimer définitivement cette photo ? Elle disparaîtra aussi de votre page.</p>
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
          {(enregistrer.error ?? supprimer.error)?.message ?? "L'enregistrement n'a pas abouti."}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={boutonAlerte} onClick={() => setConfirmerSuppression(true)}>
          <IconeCorbeille taille={18} />
          Supprimer
        </button>
        <div className="flex items-center gap-2">
          <button type="button" className={boutonSecondaire} onClick={onFermer}>
            Annuler
          </button>
          <Button type="submit" disabled={enregistrer.isPending}>
            {enregistrer.isPending ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <Panneau
      titre="Réalisation"
      sousTitre={`Ajoutée le ${formatDate(realisation.creeLe)}`}
      onFermer={onFermer}
      onSubmit={soumettre}
      pied={pied}
    >
      <div className="space-y-8">
        <div className="flex justify-center overflow-hidden rounded-lg" style={{ backgroundColor: realisation.couleur }}>
          <img
            src={realisation.url}
            alt={legende || "Réalisation"}
            className="max-h-[45dvh] w-auto max-w-full object-contain"
            width={realisation.largeur ?? undefined}
            height={realisation.hauteur ?? undefined}
          />
        </div>

        <section className="space-y-4">
          <Intertitre>Présentation</Intertitre>
          <Champ
            libelle="Légende"
            facultatif
            value={legende}
            onChange={(e) => setLegende(e.target.value)}
            placeholder="Babyboomer et paillettes dorées"
            maxLength={120}
            aide="Affichée sous la photo, sur votre page publique."
          />
          <ChampSelect
            libelle="Prestation réalisée"
            facultatif
            value={prestationId}
            onChange={(e) => setPrestationId(e.target.value)}
            options={[
              { valeur: "", libelle: "Aucune" },
              ...prestations.map((p) => ({ valeur: p.id, libelle: p.nom })),
            ]}
            aide="Vos clients pourront réserver cette prestation depuis la photo."
          />
        </section>

        <section className="space-y-4">
          <Intertitre>Publication</Intertitre>
          <Interrupteur
            actif={visible}
            onChange={setVisible}
            libelle="Visible sur ma page"
            description="Masquée, la photo reste dans votre portfolio et dans la fiche client."
          />
          <Interrupteur
            actif={aLaUne}
            onChange={setALaUne}
            disabled={uneComplete && !aLaUne}
            libelle="À la une"
            description={
              uneComplete && !aLaUne
                ? `Déjà ${MAX_A_LA_UNE} photos à la une : retirez-en une pour ajouter celle-ci.`
                : `Elle ouvre votre portfolio sur votre page publique (${MAX_A_LA_UNE} au maximum).`
            }
          />
          {aLaUne && !visible && (
            <p className="rounded-md bg-nude px-4 py-3 text-small text-ink">
              Cette photo est à la une mais masquée : elle n'apparaîtra pas tant qu'elle n'est pas visible.
            </p>
          )}
        </section>

        <section>
          <Intertitre>Suivi</Intertitre>
          <ChampSelect
            libelle="Client"
            facultatif
            value={clienteId}
            onChange={(e) => setClienteId(e.target.value)}
            options={[
              { valeur: "", libelle: "Aucune" },
              ...[...clientes]
                .sort((a, b) => nomComplet(a).localeCompare(nomComplet(b), "fr"))
                .map((c) => ({ valeur: c.id, libelle: nomComplet(c) })),
            ]}
            aide="La photo apparaît dans sa fiche. Son nom n'est jamais affiché publiquement."
          />
        </section>
      </div>
    </Panneau>
  );
}
