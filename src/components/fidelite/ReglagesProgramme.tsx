import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Badge, IconeCrayon, IconePlus, boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { Champ, ChampSelect, Interrupteur } from "@/components/espace/Formulaire";
import { Button } from "@/components/ui/Button";
import { CarteFidelite } from "@/components/fidelite/CarteFidelite";
import { IconeType, RecompensePanneau } from "@/components/fidelite/RecompensePanneau";
import { clesFidelite } from "@/hooks/useFidelite";
import { formatPrix } from "@/lib/affichage";
import {
  MOTIFS,
  PALETTE_CARTES,
  couleurTexte,
  enregistrerPointsPrestations,
  enregistrerProgramme,
  formatUnites,
  palierActuel,
  regleCumul,
  synchroniser,
  titreRecompense,
  type MotifCarte,
  type Palier,
  type PrestationFidelite,
  type Programme,
  type Recompense,
} from "@/lib/fideliteService";

type Props = {
  pro: { id: string; nom: string; teinte: string | null };
  programme: Programme;
  recompenses: Recompense[];
  prestations: PrestationFidelite[];
};

type Saisie = { ppe: string; ppv: string; bonus: string; min: string };

const lireNombre = (texte: string) => Number(texte.replace(",", ".").replace(/\s/g, ""));
const versSaisie = (p: Programme): Saisie => ({
  ppe: String(p.pointsParEuro).replace(".", ","),
  ppv: String(p.pointsParVisite),
  bonus: String(p.bonusBienvenue),
  min: p.montantMinCentimes ? String(p.montantMinCentimes / 100).replace(".", ",") : "",
});

const ilYA = (mois: number) => {
  const d = new Date();
  d.setMonth(d.getMonth() - mois);
  return d.toISOString().slice(0, 10);
};

/** Points (ou tampons) qu'une prestation rapporte avec les règles générales. */
export function pointsParRegle(p: Pick<Programme, "mode" | "pointsParEuro" | "pointsParVisite" | "montantMinCentimes">, prixCentimes: number) {
  if (p.mode === "tampons") return prixCentimes >= p.montantMinCentimes ? 1 : 0;
  return Math.floor((prixCentimes / 100) * p.pointsParEuro) + p.pointsParVisite;
}

export function ReglagesProgramme({ pro, programme, recompenses, prestations }: Props) {
  const queryClient = useQueryClient();
  const [brouillon, setBrouillon] = useState(programme);
  const [saisie, setSaisie] = useState<Saisie>(() => versSaisie(programme));
  const [pointsPrestations, setPointsPrestations] = useState<Record<string, string>>({});
  const [panneau, setPanneau] = useState<{ recompense: Recompense | null; modele?: Partial<Recompense> } | null>(null);

  useEffect(() => {
    setBrouillon(programme);
    setSaisie(versSaisie(programme));
  }, [programme]);
  useEffect(() => {
    setPointsPrestations(Object.fromEntries(prestations.map((p) => [p.id, p.points === null ? "" : String(p.points)])));
  }, [prestations]);

  /* ---------------- Programme tel qu'il serait enregistré ---------------- */

  const courant: Programme = useMemo(
    () => ({
      ...brouillon,
      pointsParEuro: lireNombre(saisie.ppe || "0"),
      pointsParVisite: Math.round(lireNombre(saisie.ppv || "0")),
      bonusBienvenue: Math.round(lireNombre(saisie.bonus || "0")),
      montantMinCentimes: Math.round(lireNombre(saisie.min || "0") * 100),
    }),
    [brouillon, saisie],
  );

  const changementsPrestations = prestations
    .map((p) => {
      const texte = (pointsPrestations[p.id] ?? "").trim();
      const valeur = texte === "" ? null : Math.round(lireNombre(texte));
      return { id: p.id, points: valeur, avant: p.points };
    })
    .filter((c) => c.points !== c.avant && !(c.points !== null && Number.isNaN(c.points)));

  const { existe: _e1, ...comparableCourant } = courant;
  const { existe: _e2, ...comparableEnregistre } = programme;
  void _e1;
  void _e2;
  const modifie =
    !programme.existe || JSON.stringify(comparableCourant) !== JSON.stringify(comparableEnregistre) || changementsPrestations.length > 0;

  const erreurs = {
    nom: !courant.nom.trim() ? "Donnez un nom à votre carte." : null,
    ppe: !(courant.pointsParEuro >= 0 && courant.pointsParEuro <= 100) ? "Entre 0 et 100." : null,
    ppv: !(courant.pointsParVisite >= 0 && courant.pointsParVisite <= 1000) ? "Entre 0 et 1 000." : null,
    gain:
      courant.mode === "points" && courant.pointsParEuro === 0 && courant.pointsParVisite === 0
        ? "Choisissez au moins une façon de gagner des points."
        : null,
    bonus: !(courant.bonusBienvenue >= 0 && courant.bonusBienvenue <= 10000) ? "Entre 0 et 10 000." : null,
    min: !(courant.montantMinCentimes >= 0) ? "Montant invalide." : null,
    paliers:
      courant.paliersActifs &&
      (courant.paliers.some((p) => !p.nom.trim()) ||
        new Set(courant.paliers.map((p) => p.seuil)).size !== courant.paliers.length)
        ? "Chaque statut a besoin d'un nom et d'un seuil différent."
        : null,
  };
  const invalide = Object.values(erreurs).some(Boolean);

  const sauvegarde = useMutation({
    mutationFn: async () => {
      const enregistre = await enregistrerProgramme(courant);
      if (changementsPrestations.length) await enregistrerPointsPrestations(changementsPrestations);
      if (enregistre.actif) await synchroniser();
      return enregistre;
    },
    onSuccess: (enregistre) => {
      queryClient.setQueryData(clesFidelite.programme(pro.id), enregistre);
      void queryClient.invalidateQueries({ queryKey: clesFidelite.prestations(pro.id) });
      void queryClient.invalidateQueries({ queryKey: clesFidelite.cartes });
      void queryClient.invalidateQueries({ queryKey: clesFidelite.public(pro.id) });
    },
  });

  function maj(changement: Partial<Programme>) {
    if (sauvegarde.isSuccess || sauvegarde.isError) sauvegarde.reset();
    setBrouillon((b) => ({ ...b, ...changement }));
  }
  function majSaisie(changement: Partial<Saisie>) {
    if (sauvegarde.isSuccess || sauvegarde.isError) sauvegarde.reset();
    setSaisie((s) => ({ ...s, ...changement }));
  }
  function annuler() {
    sauvegarde.reset();
    setBrouillon(programme);
    setSaisie(versSaisie(programme));
    setPointsPrestations(Object.fromEntries(prestations.map((p) => [p.id, p.points === null ? "" : String(p.points)])));
  }

  /* ---------------- Aperçu ---------------- */

  const recompensesActives = recompenses.filter((r) => r.actif).map((r) => ({ seuil: r.seuil, titre: titreRecompense(r) }));
  const soldeExemple =
    courant.mode === "tampons"
      ? Math.max(1, courant.tamponsCarte - 3)
      : recompensesActives.length
        ? Math.max(1, Math.round(recompensesActives[0].seuil * 0.72))
        : 72;
  const palierExemple = courant.paliersActifs ? palierActuel(courant.paliers[1]?.seuil ?? 0, courant.paliers) : null;

  const prixMoyen = prestations.length ? prestations.reduce((t, p) => t + p.prixCentimes, 0) / prestations.length : 5000;
  const pointsMoyens = Math.max(1, pointsParRegle(courant, prixMoyen));
  // Exemple parlant : la prestation la plus chère qui suit la règle générale.
  const exemple = [...prestations].filter((p) => p.points === null).sort((a, b) => b.prixCentimes - a.prixCentimes)[0] ?? prestations[0];

  /* ---------------- Statut de la barre d'action ---------------- */

  let statut: { texte: string; classe: string } | null = null;
  if (sauvegarde.isError) {
    statut = { texte: sauvegarde.error instanceof Error ? sauvegarde.error.message : "L'enregistrement n'a pas abouti.", classe: "text-alerte" };
  } else if (sauvegarde.isSuccess && !modifie) {
    statut = { texte: programme.actif ? "Programme enregistré et actif." : "Programme enregistré.", classe: "font-semibold text-sauge" };
  } else if (invalide) {
    statut = { texte: Object.values(erreurs).find(Boolean) ?? "", classe: "text-alerte" };
  } else if (modifie) {
    statut = { texte: programme.existe ? "Modifications non enregistrées" : "Programme pas encore enregistré", classe: "text-ink-muted" };
  }

  const departs = [
    { valeur: new Date().toISOString().slice(0, 10), libelle: "Les rendez-vous à partir d'aujourd'hui" },
    { valeur: ilYA(3), libelle: "Les rendez-vous des 3 derniers mois" },
    { valeur: ilYA(12), libelle: "Les rendez-vous des 12 derniers mois" },
    { valeur: "2000-01-01", libelle: "Tout l'historique" },
  ];
  const departConnu = departs.find((d) => d.valeur === courant.dateDepart);
  const optionsDepart = departConnu
    ? departs
    : [
        {
          valeur: courant.dateDepart,
          libelle: `Depuis le ${new Date(courant.dateDepart).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}`,
        },
        ...departs,
      ];

  const couleurs = [
    ...PALETTE_CARTES.map((c) => ({ nom: c.nom, valeur: c.valeur })),
    ...(pro.teinte && !PALETTE_CARTES.some((c) => c.valeur.toLowerCase() === pro.teinte!.toLowerCase())
      ? [{ nom: "Ma teinte", valeur: pro.teinte }]
      : []),
  ];

  return (
    <>
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!invalide && modifie) sauvegarde.mutate();
      }}
      className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)] lg:items-start"
    >
      {/* ---------- Aperçu (colonne de droite sur ordinateur, en haut sur mobile) ---------- */}
      <aside className="lg:sticky lg:top-6 lg:order-2">
        <div className="rounded-lg bg-nude p-5 sm:p-6">
          <p className="mb-4 text-label text-ink-muted">Aperçu de la carte de vos clients</p>
          <CarteFidelite
            apparence={{
              nom: courant.nom,
              atelier: pro.nom,
              couleur: courant.couleur,
              motif: courant.motif,
              mode: courant.mode,
              tamponsCarte: courant.tamponsCarte,
              message: courant.message,
            }}
            titulaire="Léa Martin"
            numero="K7P2 9QXM"
            solde={soldeExemple}
            palier={palierExemple}
            recompenses={recompensesActives}
            regle={regleCumul(courant)}
          />
          <p className="mt-2 text-center text-small text-ink-muted">Exemple avec {formatUnites(soldeExemple, courant.mode)}.</p>
        </div>
      </aside>

      <div className="space-y-4 sm:space-y-6 lg:order-1">
        {/* ---------- Activation ---------- */}
        <section
          className={cx(
            "rounded-lg border p-4 transition-colors sm:p-6",
            courant.actif ? "border-prune/30 bg-prune-soft/50" : "border-line bg-raised",
          )}
        >
          <Interrupteur
            actif={courant.actif}
            onChange={(actif) => maj({ actif })}
            libelle={courant.actif ? "Programme actif" : "Programme en pause"}
            description={
              courant.actif
                ? "Vos clients voient leur carte et cumulent après chaque rendez-vous terminé."
                : "Rien n'est crédité tant que le programme est en pause. Les cartes existantes sont conservées."
            }
          />
        </section>

        {/* ---------- Apparence ---------- */}
        <Section icone={<IconeCrayon />} titre="Votre carte" description="Son nom, sa couleur et son motif. L'aperçu suit vos choix.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Champ libelle="Nom de la carte" maxLength={40} value={brouillon.nom} erreur={erreurs.nom ?? undefined} placeholder="Le Cercle" onChange={(e) => maj({ nom: e.target.value })} />
            <Champ
              libelle="Mot au verso"
              facultatif
              maxLength={160}
              value={brouillon.message}
              placeholder="Merci de votre fidélité, à très vite."
              onChange={(e) => maj({ message: e.target.value })}
            />
          </div>

          <fieldset className="mt-5">
            <legend className="text-label text-ink-muted">Couleur</legend>
            <div className="mt-2 flex flex-wrap gap-2.5">
              {couleurs.map((c) => {
                const choisi = c.valeur.toLowerCase() === brouillon.couleur.toLowerCase();
                return (
                  <label key={c.valeur} title={c.nom} className="relative cursor-pointer">
                    <input type="radio" name="couleur" className="peer sr-only" checked={choisi} onChange={() => maj({ couleur: c.valeur })} />
                    <span
                      className={cx(
                        "flex h-11 w-9 items-center justify-center rounded-b-[8px] rounded-t-full border transition-transform peer-focus-visible:ring-2 peer-focus-visible:ring-prune peer-focus-visible:ring-offset-2",
                        choisi ? "scale-110 border-ink shadow-card" : "border-line hover:-translate-y-0.5",
                      )}
                      style={{ backgroundColor: c.valeur, color: couleurTexte(c.valeur) }}
                    >
                      {choisi && (
                        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <path d="m5 12 5 5L20 7" />
                        </svg>
                      )}
                    </span>
                    <span className="sr-only">{c.nom}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="mt-5">
            <legend className="text-label text-ink-muted">Motif</legend>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {MOTIFS.map((m) => {
                const choisi = brouillon.motif === m.valeur;
                return (
                  <label
                    key={m.valeur}
                    className={cx(
                      "flex cursor-pointer flex-col items-center gap-1.5 rounded-md border p-2 transition-colors focus-within:ring-2 focus-within:ring-prune",
                      choisi ? "border-prune bg-prune-soft/60" : "border-line hover:bg-surface",
                    )}
                  >
                    <input type="radio" name="motif" className="sr-only" checked={choisi} onChange={() => maj({ motif: m.valeur })} />
                    <MiniMotif motif={m.valeur} couleur={brouillon.couleur} />
                    <span className={cx("text-small", choisi ? "font-semibold text-prune" : "text-ink")}>{m.libelle}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        </Section>

        {/* ---------- Règles ---------- */}
        <Section icone={<IconeEtoile />} titre="Règles de cumul" description="Ce que rapporte chaque rendez-vous terminé.">
          <div role="radiogroup" aria-label="Type de carte" className="grid grid-cols-2 gap-2">
            {(
              [
                ["points", "Carte à points", "Selon le montant dépensé : idéal pour récompenser les grosses prestations."],
                ["tampons", "Carte à tampons", "Un tampon par visite : simple et visuel, comme la carte papier."],
              ] as const
            ).map(([valeur, titre, aide]) => {
              const choisi = brouillon.mode === valeur;
              return (
                <button
                  key={valeur}
                  type="button"
                  role="radio"
                  aria-checked={choisi}
                  onClick={() => maj({ mode: valeur })}
                  className={cx(
                    "rounded-md border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune sm:p-4",
                    choisi ? "border-prune bg-prune-soft/60" : "border-line hover:bg-surface",
                  )}
                >
                  <span className={cx("block font-semibold", choisi ? "text-prune" : "text-ink")}>{titre}</span>
                  <span className="mt-1 block text-small text-ink-muted">{aide}</span>
                </button>
              );
            })}
          </div>

          {brouillon.mode === "points" ? (
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Champ libelle="Points par euro dépensé" inputMode="decimal" value={saisie.ppe} erreur={erreurs.ppe ?? undefined} onChange={(e) => majSaisie({ ppe: e.target.value })} />
              <Champ libelle="Points en plus par visite" inputMode="numeric" value={saisie.ppv} erreur={erreurs.ppv ?? undefined} onChange={(e) => majSaisie({ ppv: e.target.value })} />
            </div>
          ) : (
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <ChampSelect
                libelle="Cases sur la carte"
                value={brouillon.tamponsCarte}
                onChange={(e) => maj({ tamponsCarte: Number(e.target.value) })}
                options={[6, 8, 10, 12, 14, 16].map((n) => ({ valeur: n, libelle: `${n} tampons` }))}
              />
              <Champ
                libelle="Montant minimum pour un tampon"
                facultatif
                inputMode="decimal"
                suffixe="€"
                placeholder="0"
                value={saisie.min}
                erreur={erreurs.min ?? undefined}
                aide="Vide : chaque rendez-vous compte."
                onChange={(e) => majSaisie({ min: e.target.value })}
              />
            </div>
          )}

          {erreurs.gain && <p className="mt-3 text-small text-alerte">{erreurs.gain}</p>}
          {exemple && !erreurs.gain && (
            <p className="mt-4 rounded-md bg-nude px-4 py-3 text-small text-ink">
              Exemple : « {exemple.nom} » à {formatPrix(exemple.prixCentimes)} rapporte{" "}
              <strong className="font-semibold">{formatUnites(pointsParRegle(courant, exemple.prixCentimes), courant.mode)}</strong>.
            </p>
          )}

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Champ
              libelle="Cadeau de bienvenue"
              facultatif
              inputMode="numeric"
              suffixe={courant.mode === "tampons" ? "tampons" : "points"}
              value={saisie.bonus}
              erreur={erreurs.bonus ?? undefined}
              aide="Offert à l'ouverture de la carte."
              onChange={(e) => majSaisie({ bonus: e.target.value })}
            />
            <ChampSelect
              libelle="Validité du solde"
              value={brouillon.expirationMois ?? ""}
              onChange={(e) => maj({ expirationMois: e.target.value ? Number(e.target.value) : null })}
              options={[
                { valeur: "", libelle: "Sans limite" },
                { valeur: 6, libelle: "6 mois sans visite" },
                { valeur: 12, libelle: "12 mois sans visite" },
                { valeur: 24, libelle: "24 mois sans visite" },
              ]}
            />
            <div className="sm:col-span-2">
              <ChampSelect
                libelle="Rendez-vous pris en compte"
                value={brouillon.dateDepart}
                onChange={(e) => maj({ dateDepart: e.target.value })}
                options={optionsDepart}
                aide="Reprendre l'historique fait démarrer vos fidèles avec les points de leurs visites passées."
              />
            </div>
          </div>

          {prestations.length > 0 && (
            <details className="group mt-5 rounded-md border border-line">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold text-ink marker:hidden">
                Ajuster prestation par prestation
                <span className="text-small font-normal text-ink-muted group-open:hidden">
                  {prestations.filter((p) => p.points !== null).length || "Aucune"} personnalisée{prestations.filter((p) => p.points !== null).length > 1 ? "s" : ""}
                </span>
              </summary>
              <div className="border-t border-line px-4 pb-4 pt-2">
                <p className="text-small text-ink-muted">Laissez vide pour appliquer la règle générale, indiquée en gris.</p>
                <ul className="mt-2 divide-y divide-line">
                  {prestations.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-4 py-2.5">
                      <span className="min-w-0">
                        <span className="block truncate text-ink">{p.nom}</span>
                        <span className="text-small text-ink-muted tabular-nums">{formatPrix(p.prixCentimes)}</span>
                      </span>
                      <label className="flex flex-none items-center gap-2">
                        <span className="sr-only">{`${courant.mode === "tampons" ? "Tampons" : "Points"} pour ${p.nom}`}</span>
                        <input
                          inputMode="numeric"
                          value={pointsPrestations[p.id] ?? ""}
                          placeholder={String(pointsParRegle(courant, p.prixCentimes))}
                          onChange={(e) => {
                            if (sauvegarde.isSuccess) sauvegarde.reset();
                            setPointsPrestations((v) => ({ ...v, [p.id]: e.target.value.replace(/[^\d]/g, "") }));
                          }}
                          className="h-10 w-20 rounded-sm border border-line bg-raised px-3 text-right tabular-nums placeholder:text-ink-muted/60 focus:border-prune focus:outline-none focus:ring-2 focus:ring-prune-soft"
                        />
                        <span className="w-14 text-small text-ink-muted">{courant.mode === "tampons" ? "tampons" : "pts"}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            </details>
          )}
        </Section>

        {/* ---------- Récompenses ---------- */}
        <Section
          icone={<IconeType type="cadeau" />}
          titre="Récompenses"
          description="Ce que la carte débloque. Vos clients les activent eux-mêmes, ou vous les offrez en caisse."
          action={
            <button type="button" className={cx(boutonSecondaire, "h-10 text-small")} onClick={() => setPanneau({ recompense: null })}>
              <IconePlus taille={18} /> Ajouter
            </button>
          }
        >
          {recompenses.length === 0 ? (
            <div className="rounded-md border border-dashed border-line p-4">
              <p className="text-small text-ink-muted">Aucune récompense pour l'instant. Pour démarrer vite :</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {suggestions(courant).map((s) => (
                  <button
                    key={s.texte}
                    type="button"
                    onClick={() => setPanneau({ recompense: null, modele: s.modele })}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-raised px-3 text-small text-ink transition-colors hover:border-prune/40 hover:bg-prune-soft/50"
                  >
                    <IconePlus taille={14} /> {s.texte}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ol className="relative space-y-2">
              {/* Fil vertical : la progression d'une récompense à la suivante */}
              <span aria-hidden="true" className="absolute bottom-6 left-[27px] top-6 w-px bg-line" />
              {recompenses.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => setPanneau({ recompense: r })}
                    className="relative flex w-full items-center gap-4 rounded-md p-2 text-left transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
                  >
                    <span
                      className={cx(
                        "flex h-12 w-10 flex-none items-center justify-center rounded-b-[10px] rounded-t-full",
                        r.actif ? "bg-prune text-on-prune" : "border border-dashed border-line bg-raised text-ink-muted",
                      )}
                    >
                      <IconeType type={r.type} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink">{titreRecompense(r)}</span>
                      <span className="text-small text-ink-muted">
                        Dès {formatUnites(r.seuil, courant.mode)}
                        {courant.mode === "points" && ` · environ ${Math.ceil(r.seuil / pointsMoyens)} visites`}
                      </span>
                    </span>
                    {!r.actif && <Badge ton="contour">Masquée</Badge>}
                    <span className="text-ink-muted">
                      <IconeCrayon taille={18} />
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </Section>

        {/* ---------- Statuts ---------- */}
        <Section icone={<IconeCouronne />} titre="Statuts de fidélité" description="Des paliers qui récompensent l'ancienneté, en plus des points.">
          <Interrupteur
            actif={brouillon.paliersActifs}
            onChange={(paliersActifs) => maj({ paliersActifs })}
            libelle="Afficher un statut sur la carte"
            description="Il se gagne avec le cumul depuis l'ouverture de la carte et ne se perd pas en utilisant une récompense."
          />
          {brouillon.paliersActifs && (
            <div className="mt-5 space-y-3">
              {brouillon.paliers.map((palier, i) => (
                <LignePalier
                  key={i}
                  index={i}
                  palier={palier}
                  mode={courant.mode}
                  premier={i === 0}
                  onChange={(p) => maj({ paliers: brouillon.paliers.map((x, j) => (j === i ? p : x)) })}
                />
              ))}
              {erreurs.paliers && <p className="text-small text-alerte">{erreurs.paliers}</p>}
            </div>
          )}
        </Section>

        {/* ---------- Barre d'action ---------- */}
        <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-raised px-4 py-3 sm:-mx-6 sm:px-6 lg:bottom-4 lg:mx-0 lg:rounded-md lg:border lg:shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className={cx("min-h-[18px] max-w-md text-small", statut?.classe)} aria-live="polite">
              {statut?.texte}
            </p>
            <div className="ml-auto flex items-center gap-2">
              {modifie && programme.existe && !sauvegarde.isPending && (
                <button type="button" className={boutonSecondaire} onClick={annuler}>
                  Annuler
                </button>
              )}
              <Button type="submit" disabled={sauvegarde.isPending || invalide || !modifie}>
                {sauvegarde.isPending ? "Enregistrement…" : "Enregistrer le programme"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </form>

    {/* Hors du formulaire du programme : le panneau a son propre formulaire. */}
    {panneau && (
      <RecompensePanneau
        proId={pro.id}
        mode={courant.mode}
        pointsParVisiteMoyens={pointsMoyens}
        prestations={prestations}
        recompense={panneau.recompense}
        modele={panneau.modele}
        onFermer={() => setPanneau(null)}
      />
    )}
    </>
  );
}

/* ================================================================== */
/* Éléments                                                            */
/* ================================================================== */

function suggestions(p: Programme): Array<{ texte: string; modele: Partial<Recompense> }> {
  if (p.mode === "tampons") {
    const moitie = Math.round(p.tamponsCarte / 2);
    return [
      { texte: `15 % au ${moitie}e tampon`, modele: { type: "remise_pourcent", seuil: moitie, valeur: 15 } },
      { texte: `Une prestation offerte au ${p.tamponsCarte}e`, modele: { type: "prestation_offerte", seuil: p.tamponsCarte } },
    ];
  }
  return [
    { texte: "Nail art offert dès 50 pts", modele: { type: "option_offerte", seuil: 50, libelle: "Nail art sur 2 ongles" } },
    { texte: "10 € dès 100 pts", modele: { type: "remise_euros", seuil: 100, valeur: 1000 } },
    { texte: "Une pose offerte dès 400 pts", modele: { type: "prestation_offerte", seuil: 400 } },
  ];
}

function Section({
  icone,
  titre,
  description,
  action,
  children,
}: {
  icone: ReactNode;
  titre: string;
  description: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-lg border border-line bg-raised p-4 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span aria-hidden="true" className="flex size-10 flex-none items-center justify-center rounded-b-md rounded-t-full bg-prune-soft text-prune">
          {icone}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-title-2 text-ink">{titre}</h2>
          <p className="mt-0.5 text-small text-ink-muted">{description}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function LignePalier({
  index,
  palier,
  mode,
  premier,
  onChange,
}: {
  index: number;
  palier: Palier;
  mode: Programme["mode"];
  premier: boolean;
  onChange: (p: Palier) => void;
}) {
  const teintes = ["#E9D6CD", "#E07A63", "#7A2E4D"];
  return (
    <div className="grid gap-3 rounded-md bg-surface p-3 sm:grid-cols-[40px_1fr_130px] sm:items-start">
      <span
        aria-hidden="true"
        className="hidden h-11 w-9 rounded-b-[8px] rounded-t-full sm:block"
        style={{ backgroundColor: teintes[index] ?? "#7A2E4D" }}
      />
      <div className="grid gap-3">
        <Champ libelle={`Statut ${index + 1}`} maxLength={20} value={palier.nom} onChange={(e) => onChange({ ...palier, nom: e.target.value })} />
        {!premier && (
          <Champ
            libelle="Avantage"
            facultatif
            maxLength={80}
            placeholder="Un soin des mains offert à chaque visite"
            value={palier.avantage}
            onChange={(e) => onChange({ ...palier, avantage: e.target.value })}
          />
        )}
      </div>
      <Champ
        libelle="Dès un cumul de"
        inputMode="numeric"
        suffixe={mode === "tampons" ? "tamp." : "pts"}
        value={String(palier.seuil)}
        disabled={premier}
        aide={premier ? "Statut de départ." : undefined}
        onChange={(e) => onChange({ ...palier, seuil: Number(e.target.value.replace(/[^\d]/g, "")) || 0 })}
      />
    </div>
  );
}

/** Vignette d'un motif, dans la couleur choisie. */
function MiniMotif({ motif, couleur }: { motif: MotifCarte; couleur: string }) {
  const texte = couleurTexte(couleur);
  const trait = texte === "#FFFFFF" ? "rgba(255,255,255,.4)" : "rgba(42,26,36,.25)";
  const style =
    motif === "paillettes"
      ? { backgroundImage: `radial-gradient(circle, ${trait} 0 1.2px, transparent 1.6px)`, backgroundSize: "7px 7px" }
      : motif === "lignes"
        ? { backgroundImage: `repeating-linear-gradient(118deg, ${trait} 0 1px, transparent 1px 6px)` }
        : {};
  return (
    <span aria-hidden="true" className="relative block h-9 w-full max-w-[64px] overflow-hidden rounded-[6px]" style={{ backgroundColor: couleur, ...style }}>
      {motif === "capsules" && (
        <span className="absolute bottom-0 right-1.5 flex items-end gap-[3px]">
          {[10, 16, 12].map((h, i) => (
            <span key={i} className="w-[6px] rounded-t-full" style={{ height: h, backgroundColor: trait }} />
          ))}
        </span>
      )}
    </span>
  );
}

function IconeEtoile() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round">
      <path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7Z" />
    </svg>
  );
}

function IconeCouronne() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5Z" />
    </svg>
  );
}
