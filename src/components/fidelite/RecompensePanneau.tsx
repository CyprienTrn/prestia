import { useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { boutonAlerte, boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { Champ, ChampSelect, Interrupteur, Panneau } from "@/components/espace/Formulaire";
import { Button } from "@/components/ui/Button";
import { clesFidelite } from "@/hooks/useFidelite";
import {
  TYPES_RECOMPENSE,
  enregistrerRecompense,
  formatUnites,
  supprimerRecompense,
  titreRecompense,
  type ModeFidelite,
  type PrestationFidelite,
  type Recompense,
  type TypeRecompense,
} from "@/lib/fideliteService";

type Props = {
  proId: string;
  mode: ModeFidelite;
  /** Points gagnés en moyenne par visite, pour estimer le nombre de visites nécessaires. */
  pointsParVisiteMoyens: number;
  prestations: PrestationFidelite[];
  recompense: Recompense | null;
  /** Valeurs de départ pour une suggestion. */
  modele?: Partial<Recompense>;
  onFermer: () => void;
};

export function RecompensePanneau({ proId, mode, pointsParVisiteMoyens, prestations, recompense, modele, onFermer }: Props) {
  const queryClient = useQueryClient();
  const depart = recompense ?? modele ?? {};
  const [type, setType] = useState<TypeRecompense>(depart.type ?? "remise_euros");
  const [seuil, setSeuil] = useState(String(depart.seuil ?? (mode === "tampons" ? 10 : 100)));
  const [euros, setEuros] = useState(depart.type === "remise_euros" && depart.valeur ? String(depart.valeur / 100).replace(".", ",") : "10");
  const [pourcent, setPourcent] = useState(depart.type === "remise_pourcent" && depart.valeur ? String(depart.valeur) : "15");
  const [prestationId, setPrestationId] = useState(depart.prestationId ?? prestations[0]?.id ?? "");
  const [libelle, setLibelle] = useState(depart.libelle ?? "");
  const [actif, setActif] = useState(depart.actif ?? true);
  const [envoi, setEnvoi] = useState(false);
  const [confirmerSuppression, setConfirmerSuppression] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const seuilNombre = Math.round(Number(seuil.replace(",", ".")));
  const centimes = Math.round(Number(euros.replace(",", ".").replace(/\s/g, "")) * 100);
  const pct = Math.round(Number(pourcent));
  const prestation = prestations.find((p) => p.id === prestationId) ?? null;
  const valeur = type === "remise_euros" ? centimes : type === "remise_pourcent" ? pct : 0;

  const erreurs = {
    seuil: !(seuilNombre >= 1 && seuilNombre <= 100000) ? "Indiquez un nombre entier supérieur à zéro." : null,
    euros: type === "remise_euros" && !(centimes > 0) ? "Indiquez un montant." : null,
    pourcent: type === "remise_pourcent" && !(pct >= 1 && pct <= 100) ? "Entre 1 et 100 %." : null,
    prestation: type === "prestation_offerte" && !prestation ? "Choisissez une prestation." : null,
    libelle: (type === "option_offerte" || type === "cadeau") && !libelle.trim() ? "Décrivez ce qui est offert." : null,
  };
  const invalide = Object.values(erreurs).some(Boolean);

  const titre = titreRecompense({ type, valeur, libelle: libelle.trim(), prestationNom: prestation?.nom ?? null });
  const visites =
    mode === "tampons" ? seuilNombre : pointsParVisiteMoyens > 0 ? Math.ceil(seuilNombre / pointsParVisiteMoyens) : null;

  const rafraichir = () => {
    void queryClient.invalidateQueries({ queryKey: clesFidelite.recompenses(proId) });
    void queryClient.invalidateQueries({ queryKey: clesFidelite.cartes });
  };

  async function enregistrer(event: FormEvent) {
    event.preventDefault();
    if (invalide || envoi) return;
    setEnvoi(true);
    setErreur(null);
    try {
      await enregistrerRecompense(proId, {
        id: recompense?.id,
        type,
        seuil: seuilNombre,
        valeur,
        prestationId: type === "prestation_offerte" ? prestationId : null,
        libelle: type === "option_offerte" || type === "cadeau" ? libelle : "",
        actif,
        ordre: recompense?.ordre ?? 0,
      });
      rafraichir();
      onFermer();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "L'enregistrement n'a pas abouti.");
      setEnvoi(false);
    }
  }

  async function supprimer() {
    if (!recompense) return;
    setEnvoi(true);
    try {
      await supprimerRecompense(recompense.id);
      rafraichir();
      onFermer();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "La suppression n'a pas abouti.");
      setEnvoi(false);
    }
  }

  const unite = mode === "tampons" ? "tampons" : "points";

  return (
    <Panneau
      titre={recompense ? "Modifier la récompense" : "Nouvelle récompense"}
      sousTitre="Ce que vos clients débloquent avec leur carte."
      onFermer={onFermer}
      onSubmit={enregistrer}
      pied={
        <div className="flex flex-wrap items-center gap-3">
          {recompense &&
            (confirmerSuppression ? (
              <span className="flex items-center gap-2 text-small">
                Supprimer ?
                <button type="button" className={cx(boutonAlerte, "h-10")} onClick={supprimer} disabled={envoi}>
                  Oui
                </button>
                <button type="button" className={cx(boutonSecondaire, "h-10")} onClick={() => setConfirmerSuppression(false)}>
                  Non
                </button>
              </span>
            ) : (
              <button type="button" className={boutonAlerte} onClick={() => setConfirmerSuppression(true)}>
                Supprimer
              </button>
            ))}
          <p className="min-h-[18px] flex-1 text-small text-alerte" role="alert">
            {erreur}
          </p>
          <button type="button" className={boutonSecondaire} onClick={onFermer}>
            Annuler
          </button>
          <Button type="submit" disabled={invalide || envoi}>
            {envoi ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </div>
      }
    >
      {/* Aperçu de l'intitulé, tel que le client le lira */}
      <div className="flex items-center gap-4 rounded-md bg-nude px-4 py-3">
        <span className="flex h-12 w-10 flex-none items-center justify-center rounded-b-[10px] rounded-t-full bg-prune text-on-prune">
          <IconeType type={type} />
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink">{titre}</p>
          <p className="text-small text-ink-muted">
            {erreurs.seuil ? "—" : `Dès ${formatUnites(seuilNombre, mode)}`}
            {visites && !erreurs.seuil ? ` · environ ${visites} visite${visites > 1 ? "s" : ""}` : ""}
          </p>
        </div>
      </div>

      <fieldset className="mt-6">
        <legend className="font-semibold text-ink">Ce que le client reçoit</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {TYPES_RECOMPENSE.map((t) => {
            const choisi = type === t.valeur;
            return (
              <label
                key={t.valeur}
                className={cx(
                  "flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors focus-within:ring-2 focus-within:ring-prune",
                  choisi ? "border-prune bg-prune-soft/60" : "border-line hover:bg-surface",
                )}
              >
                <input type="radio" name="type" className="sr-only" checked={choisi} onChange={() => setType(t.valeur)} />
                <span className={cx("mt-0.5 flex-none", choisi ? "text-prune" : "text-ink-muted")}>
                  <IconeType type={t.valeur} />
                </span>
                <span>
                  <span className="block font-semibold text-ink">{t.libelle}</span>
                  <span className="block text-small text-ink-muted">{t.aide}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {type === "remise_euros" && (
          <Champ libelle="Montant de la remise" inputMode="decimal" suffixe="€" value={euros} erreur={erreurs.euros ?? undefined} onChange={(e) => setEuros(e.target.value)} />
        )}
        {type === "remise_pourcent" && (
          <Champ libelle="Pourcentage" inputMode="numeric" suffixe="%" value={pourcent} erreur={erreurs.pourcent ?? undefined} onChange={(e) => setPourcent(e.target.value)} />
        )}
        {type === "prestation_offerte" &&
          (prestations.length ? (
            <ChampSelect
              libelle="Prestation offerte"
              value={prestationId}
              onChange={(e) => setPrestationId(e.target.value)}
              options={prestations.map((p) => ({ valeur: p.id, libelle: p.nom }))}
            />
          ) : (
            <p className="text-small text-ink-muted sm:col-span-2">Ajoutez d'abord des prestations pour pouvoir en offrir une.</p>
          ))}
        {type === "option_offerte" && (
          <Champ libelle="Option offerte" placeholder="Nail art sur 2 ongles" maxLength={80} value={libelle} erreur={erreurs.libelle ?? undefined} onChange={(e) => setLibelle(e.target.value)} />
        )}
        {type === "cadeau" && (
          <Champ libelle="Cadeau" placeholder="Une huile à cuticules" maxLength={80} value={libelle} erreur={erreurs.libelle ?? undefined} onChange={(e) => setLibelle(e.target.value)} />
        )}
        <Champ
          libelle={mode === "tampons" ? "Débloquée au tampon n°" : "Débloquée à partir de"}
          inputMode="numeric"
          suffixe={mode === "tampons" ? undefined : unite}
          value={seuil}
          erreur={erreurs.seuil ?? undefined}
          onChange={(e) => setSeuil(e.target.value)}
        />
      </div>

      <div className="mt-6 rounded-md bg-surface p-4">
        <Interrupteur
          actif={actif}
          onChange={setActif}
          libelle="Proposée aux clients"
          description="Désactivée, elle disparaît des cartes sans effacer les bons déjà obtenus."
        />
      </div>
    </Panneau>
  );
}

/** Pictogramme par type de récompense. */
export function IconeType({ type, taille = 20 }: { type: TypeRecompense; taille?: number }) {
  const traits: Record<TypeRecompense, ReactNode> = {
    remise_euros: (
      <>
        <path d="M17 7.5A6 6 0 1 0 17 16.5" />
        <path d="M5 10.5h8M5 13.5h8" />
      </>
    ),
    remise_pourcent: (
      <>
        <path d="m19 5-14 14" />
        <circle cx="7" cy="7" r="2.2" />
        <circle cx="17" cy="17" r="2.2" />
      </>
    ),
    prestation_offerte: (
      <>
        <path d="M8 21V10a4 4 0 0 1 8 0v11" />
        <path d="M5 21h14" />
        <path d="M10 13h4" />
      </>
    ),
    option_offerte: (
      <>
        <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
        <path d="m12 8 1.2 2.8L16 12l-2.8 1.2L12 16l-1.2-2.8L8 12l2.8-1.2Z" />
      </>
    ),
    cadeau: (
      <>
        <rect x="3" y="8" width="18" height="4" rx="1" />
        <path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
        <path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" />
      </>
    ),
  };
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      {traits[type]}
    </svg>
  );
}
