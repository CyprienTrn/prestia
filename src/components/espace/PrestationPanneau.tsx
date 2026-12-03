import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import {
  IconeCorbeille,
  boutonAlerte,
  boutonAlertePlein,
  boutonSecondaire,
  cx,
} from "@/components/espace/EspaceUI";
import { Champ, ChampSelect, Interrupteur, Intertitre, Panneau, ZoneTexte } from "@/components/espace/Formulaire";
import { formatDuree, formatPrix, lirePrix, saisiePrix } from "@/lib/affichage";
import {
  archiverPrestation,
  type CategoriePrestation,
  enregistrerPrestation,
  type Prestation,
  type PrestationSaisie,
  type OptionCatalogue,
  type OptionPrestation,
  type TypeAcompte,
} from "@/lib/prestationsService";

const DUREES = Array.from({ length: 20 }, (_, i) => (i + 1) * 15); // 15 min → 5 h
const PAUSES = [0, 5, 10, 15, 20, 30, 45, 60];
const RELANCES = [2, 3, 4, 5, 6, 8];

const optionsDuree = (valeurs: number[], actuelle: number) =>
  [...new Set([...valeurs, actuelle])].sort((a, b) => a - b).map((minutes) => ({ valeur: minutes, libelle: formatDuree(minutes) }));

function valeurAcompteInitiale(prestation: Prestation | null) {
  if (!prestation) return "";
  if (prestation.acompteType === "fixe") return saisiePrix(prestation.acompteValeur);
  if (prestation.acompteType === "pourcentage") return String(prestation.acompteValeur);
  return "";
}

type Props = {
  proId: string;
  categories: CategoriePrestation[];
  optionsDisponibles: OptionCatalogue[];
  /** null = nouvelle prestation. */
  prestation: Prestation | null;
  ordreSuivant: number;
  onFermer: () => void;
};

export function PrestationPanneau({ proId, categories, optionsDisponibles, prestation, ordreSuivant, onFermer }: Props) {
  const queryClient = useQueryClient();

  const [nom, setNom] = useState(prestation?.nom ?? "");
  const [categorie, setCategorie] = useState(prestation?.categorie ?? "");
  const [description, setDescription] = useState(prestation?.description ?? "");
  const [duree, setDuree] = useState(prestation?.dureeMinutes ?? 60);
  const [prix, setPrix] = useState(prestation ? saisiePrix(prestation.prixCentimes) : "");
  const [pause, setPause] = useState(prestation?.pauseMinutes ?? 0);
  const [visible, setVisible] = useState(prestation?.visible ?? true);
  const [options, setOptions] = useState<OptionPrestation[]>(prestation?.options ?? []);
  const [acompteType, setAcompteType] = useState<TypeAcompte>(prestation?.acompteType ?? "aucun");
  const [acompte, setAcompte] = useState(valeurAcompteInitiale(prestation));
  const [relance, setRelance] = useState<number | null>(prestation?.relanceSemaines ?? null);
  const [tentee, setTentee] = useState(false);
  const [confirmerRetrait, setConfirmerRetrait] = useState(false);

  /* ---------- Validation ---------- */
  const prixCentimes = lirePrix(prix);
  const erreurs: Record<string, string> = {};
  if (!nom.trim()) erreurs.nom = "Donnez un nom à la prestation.";
  if (prixCentimes === null) erreurs.prix = "Indiquez un tarif, par exemple 45 ou 42,50.";
  let acompteValeur = 0;
  if (acompteType === "fixe") {
    const montant = lirePrix(acompte);
    if (!montant) erreurs.acompte = "Indiquez le montant de l'acompte.";
    else if (prixCentimes !== null && montant > prixCentimes) erreurs.acompte = "L'acompte ne peut pas dépasser le tarif.";
    else acompteValeur = montant;
  } else if (acompteType === "pourcentage") {
    const pourcent = Number(acompte.replace(/\s|%/g, ""));
    if (!Number.isInteger(pourcent) || pourcent < 1 || pourcent > 100) erreurs.acompte = "Indiquez un pourcentage entre 1 et 100.";
    else acompteValeur = pourcent;
  }
  const invalide = Object.keys(erreurs).length > 0;
  const erreur = (cle: string) => (tentee ? erreurs[cle] : undefined);

  /* ---------- Enregistrement ---------- */
  const enregistrer = useMutation({
    mutationFn: (saisie: PrestationSaisie) => enregistrerPrestation(proId, saisie, prestation?.id, ordreSuivant),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["prestations", proId] });
      onFermer();
    },
  });

  const retirer = useMutation({
    mutationFn: () => archiverPrestation(prestation!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["prestations", proId] });
      onFermer();
    },
  });

  function soumettre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTentee(true);
    if (invalide || prixCentimes === null) return;
    enregistrer.mutate({
      nom,
      categorie,
      description,
      dureeMinutes: duree,
      prixCentimes,
      pauseMinutes: pause,
      visible,
      options,
      acompteType,
      acompteValeur,
      relanceSemaines: relance,
    });
  }

  function basculerOption(option: OptionCatalogue) {
    setOptions((liste) => {
      const dejaSelectionnee = liste.some((selection) => selection.id === option.id);
      if (dejaSelectionnee) return liste.filter((selection) => selection.id !== option.id);
      return [...liste, option];
    });
  }

  /* ---------- Pied du panneau ---------- */
  const pied = confirmerRetrait ? (
    <div className="flex flex-wrap items-center justify-between gap-3" role="alert">
      <p className="min-w-0 flex-1 text-small text-ink">
        Retirer « {prestation?.nom} » de votre carte ? Les rendez-vous déjà pris sont conservés.
      </p>
      <div className="flex gap-2">
        <button type="button" className={boutonSecondaire} onClick={() => setConfirmerRetrait(false)}>
          Garder
        </button>
        <button type="button" className={boutonAlertePlein} disabled={retirer.isPending} onClick={() => retirer.mutate()}>
          {retirer.isPending ? "Retrait…" : "Retirer"}
        </button>
      </div>
    </div>
  ) : (
    <div className="space-y-2">
      {(enregistrer.isError || retirer.isError) && (
        <p className="text-small text-alerte" role="alert">
          L'enregistrement n'a pas abouti. Réessayez dans un instant.
        </p>
      )}
      {tentee && invalide && (
        <p className="text-small text-alerte" role="alert">
          Vérifiez les champs signalés.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {prestation ? (
          <button type="button" className={boutonAlerte} onClick={() => setConfirmerRetrait(true)}>
            <IconeCorbeille taille={18} />
            Retirer
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          <button type="button" className={boutonSecondaire} onClick={onFermer}>
            Annuler
          </button>
          <Button type="submit" disabled={enregistrer.isPending}>
            {enregistrer.isPending ? "Enregistrement…" : prestation ? "Enregistrer" : "Ajouter la prestation"}
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <Panneau
      titre={prestation ? "Modifier la prestation" : "Nouvelle prestation"}
      sousTitre="Ce que vos clients verront et réserveront sur votre page."
      onFermer={onFermer}
      onSubmit={soumettre}
      pied={pied}
    >
      <div className="space-y-8">
        {/* L'essentiel */}
        <section className="space-y-4">
          <Intertitre>L'essentiel</Intertitre>
          <ChampSelect
            libelle="Catégorie"
            value={categorie}
            onChange={(e) => setCategorie(e.target.value)}
            options={[
              { valeur: "", libelle: "Sans catégorie" },
              ...categories.map((item) => ({ valeur: item.nom, libelle: item.nom })),
            ]}
          />
          <Champ
            libelle="Nom"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder="Pose complète gel"
            maxLength={80}
            erreur={erreur("nom")}
            autoFocus={!prestation}
          />
          <ZoneTexte
            libelle="Description"
            facultatif
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Couleur unie ou french, dépose comprise…"
            maxLength={240}
            rows={3}
          />
          <div className="grid grid-cols-2 gap-3">
            <ChampSelect
              libelle="Durée"
              value={duree}
              onChange={(e) => setDuree(Number(e.target.value))}
              options={optionsDuree(DUREES, duree)}
            />
            <Champ
              libelle="Tarif"
              inputMode="decimal"
              value={prix}
              onChange={(e) => setPrix(e.target.value)}
              placeholder="45"
              suffixe="€"
              erreur={erreur("prix")}
              className="tabular-nums"
            />
          </div>
        </section>

        {/* Options */}
        <section>
          <Intertitre description="Choisissez les suppléments déjà créés dans votre catalogue d'options.">
            Options
          </Intertitre>
          {optionsDisponibles.length === 0 ? (
            <p className="rounded-md bg-nude px-4 py-3 text-small text-ink-muted">
              Créez d&apos;abord une option dans le catalogue ci-dessous.
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {optionsDisponibles.map((option) => {
                const selectionnee = options.some((selection) => selection.id === option.id);
                return (
                  <label key={option.id} className={cx("flex cursor-pointer items-center gap-3 rounded-md border p-3", selectionnee ? "border-prune bg-prune-soft" : "border-line bg-raised")}>
                    <input type="checkbox" checked={selectionnee} onChange={() => basculerOption(option)} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{option.nom}</span>
                      <span className="block text-small text-ink-muted">
                        {formatPrix(option.prixCentimes)} · {option.unite === "ongle" ? "par ongle" : "forfait"}
                        {option.dureeMinutes > 0 && ` · + ${formatDuree(option.dureeMinutes)}`}
                      </span>
                      {option.description && <span className="mt-1 block text-small text-ink-muted">{option.description}</span>}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </section>

        {/* Organisation */}
        <section className="space-y-4">
          <Intertitre>Organisation</Intertitre>
          <ChampSelect
            libelle="Pause après le rendez-vous"
            value={pause}
            onChange={(e) => setPause(Number(e.target.value))}
            options={optionsDuree(PAUSES, pause).map((o) => (o.valeur === 0 ? { ...o, libelle: "Aucune" } : o))}
            aide="Nettoyage, préparation du poste. Jamais affichée à le client."
          />
          <p className="rounded-md bg-nude px-4 py-3 text-small text-ink tabular-nums">
            Créneau bloqué dans votre agenda : <strong className="font-semibold">{formatDuree(duree + pause)}</strong>
            {pause > 0 && (
              <span className="text-ink-muted">
                {" "}
                ({formatDuree(duree)} + {formatDuree(pause)} de pause)
              </span>
            )}
            {options.some((o) => o.dureeMinutes > 0) && <span className="text-ink-muted">, plus le temps des options choisies</span>}
            .
          </p>
          <Interrupteur
            actif={visible}
            onChange={setVisible}
            libelle="Proposée sur votre page publique"
            description="Désactivez-la pour la garder en réserve sans la proposer à la réservation."
          />
        </section>

        {/* Acompte (P1) */}
        <section className="space-y-3">
          <Intertitre description="Le paiement de l'acompte en ligne sera activé avec l'intégration du paiement.">
            Acompte
          </Intertitre>
          <Segments
            libelle="Type d'acompte"
            valeur={acompteType}
            onChange={(type) => {
              setAcompteType(type);
              setAcompte("");
            }}
            options={[
              { valeur: "aucun", libelle: "Aucun" },
              { valeur: "fixe", libelle: "Montant" },
              { valeur: "pourcentage", libelle: "Pourcentage" },
            ]}
          />
          {acompteType !== "aucun" && (
            <Champ
              libelle={acompteType === "fixe" ? "Montant de l'acompte" : "Part du tarif"}
              inputMode={acompteType === "fixe" ? "decimal" : "numeric"}
              value={acompte}
              onChange={(e) => setAcompte(e.target.value)}
              placeholder={acompteType === "fixe" ? "15" : "30"}
              suffixe={acompteType === "fixe" ? "€" : "%"}
              erreur={erreur("acompte")}
              aide={
                acompteType === "pourcentage" && prixCentimes !== null && acompteValeur > 0
                  ? `Soit ${formatPrix(Math.round((prixCentimes * acompteValeur) / 100))} sur ${formatPrix(prixCentimes)}.`
                  : undefined
              }
              className="max-w-[220px]"
            />
          )}
        </section>

        {/* Relance (P1) */}
        <section>
          <Intertitre>Relance</Intertitre>
          <ChampSelect
            libelle="Proposer de reprendre rendez-vous"
            value={relance ?? ""}
            onChange={(e) => setRelance(e.target.value === "" ? null : Number(e.target.value))}
            options={[
              { valeur: "", libelle: "Ne pas relancer" },
              ...RELANCES.map((semaines) => ({ valeur: semaines, libelle: `${semaines} semaines après` })),
            ]}
            aide="Un e-mail invite le client à réserver à nouveau, uniquement s'il accepte les relances."
          />
        </section>
      </div>
    </Panneau>
  );
}

/** Sélecteur segmenté, comme « Jour / Semaine » dans l'agenda. */
function Segments<T extends string>({
  libelle,
  valeur,
  onChange,
  options,
}: {
  libelle: string;
  valeur: T;
  onChange: (valeur: T) => void;
  options: Array<{ valeur: T; libelle: string }>;
}) {
  return (
    <div role="radiogroup" aria-label={libelle} className="inline-flex rounded-full bg-nude p-1">
      {options.map((option) => {
        const actif = option.valeur === valeur;
        return (
          <button
            key={option.valeur}
            type="button"
            role="radio"
            aria-checked={actif}
            onClick={() => onChange(option.valeur)}
            className={cx(
              "h-9 rounded-full px-4 text-small transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
              actif ? "bg-raised font-semibold text-ink shadow-card" : "text-ink hover:text-prune",
            )}
          >
            {option.libelle}
          </button>
        );
      })}
    </div>
  );
}
