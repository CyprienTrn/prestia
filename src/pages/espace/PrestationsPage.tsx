import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import {
  Badge,
  Capsules,
  EtatCarte,
  IconeChevronBas,
  IconeChevronHaut,
  IconeCorbeille,
  IconeCrayon,
  IconePlus,
  PageHeader,
  boutonAlertePlein,
  boutonIconeDiscret,
  boutonSecondaire,
  cx,
} from "@/components/espace/EspaceUI";
import { Champ, ChampSelect, Interrupteur, ZoneTexte } from "@/components/espace/Formulaire";
import { PrestationPanneau } from "@/components/espace/PrestationPanneau";
import { GestionPromotions, clePromotions } from "@/components/espace/GestionPromotions";
import { BadgePromo, PrixPromo } from "@/components/promotions/PrixPromo";
import { useMyPro } from "@/hooks/useMyPro";
import { useTitle } from "@/hooks/useTitle";
import { formatDuree, formatPrix, lirePrix, saisiePrix } from "@/lib/affichage";
import {
  changerVisibilitePrestation,
  creerCategorie,
  creerOption,
  modifierCategorie,
  modifierOption,
  listOptions,
  listCategories,
  listPrestations,
  reordonnerPrestations,
  supprimerCategorie,
  supprimerOption,
  type Prestation,
} from "@/lib/prestationsService";
import { PageLoader } from "@/components/ui/PageLoader";
import { meilleurePromotion, statutPromotion, type PromoPrestation } from "@/lib/promotions";
import { listPromotions } from "@/lib/promotionsService";

type Categorie = Awaited<ReturnType<typeof listCategories>>[number];
type OptionCatalogue = Awaited<ReturnType<typeof listOptions>>[number];
type Onglet = "prestations" | "categories" | "options" | "promotions";

const SANS_CATEGORIE = "Sans catégorie";
const SUGGESTIONS_CATEGORIES = ["Gel", "Semi-permanent", "Manucure", "Nail art", "Pédicure", "Soins"];
const DUREES_OPTION = [0, 5, 10, 15, 20, 30, 45, 60];

const optionsDuree = (actuelle: number) =>
  [...new Set([...DUREES_OPTION, actuelle])]
    .sort((a, b) => a - b)
    .map((minutes) => ({ valeur: minutes, libelle: minutes === 0 ? "Aucun" : `+ ${formatDuree(minutes)}` }));

function libelleAcompte(prestation: Prestation) {
  if (prestation.acompteType === "fixe") return `Acompte ${formatPrix(prestation.acompteValeur)}`;
  if (prestation.acompteType === "pourcentage") return `Acompte ${prestation.acompteValeur} %`;
  return null;
}

export function PrestationsPage() {
  useTitle("Prestations");
  const { data: pro, isLoading: chargementPro, error: erreurPro } = useMyPro();
  const proId = pro?.id;
  const queryClient = useQueryClient();
  const cle = ["prestations", proId];

  const { data: prestations = [], isLoading, error, refetch, isFetching } = useQuery({
    queryKey: cle,
    queryFn: () => listPrestations(proId as string),
    enabled: !!proId,
  });
  const { data: categories = [] } = useQuery({
    queryKey: ["categories-prestations", proId],
    queryFn: () => listCategories(proId as string),
    enabled: !!proId,
  });
  const { data: optionsDisponibles = [] } = useQuery({
    queryKey: ["options-prestations", proId],
    queryFn: () => listOptions(proId as string),
    enabled: !!proId,
  });
  // Sans la migration des promotions, la carte reste utilisable : l'onglet affiche l'erreur.
  const promotions = useQuery({
    queryKey: clePromotions(proId ?? ""),
    queryFn: () => listPromotions(proId as string),
    enabled: !!proId,
    retry: false,
  });

  const [edition, setEdition] = useState<Prestation | "nouvelle" | null>(null);
  const [onglet, setOnglet] = useState<Onglet>("prestations");

  const majCache = (maj: (liste: Prestation[]) => Prestation[]) =>
    queryClient.setQueryData<Prestation[]>(cle, (liste) => (liste ? maj(liste) : liste));
  const resynchroniser = () => queryClient.invalidateQueries({ queryKey: cle });

  const visibilite = useMutation({
    mutationFn: ({ id, visible }: { id: string; visible: boolean }) => changerVisibilitePrestation(id, visible),
    onMutate: ({ id, visible }) => majCache((liste) => liste.map((p) => (p.id === id ? { ...p, visible } : p))),
    onError: resynchroniser,
  });

  const ordre = useMutation({ mutationFn: reordonnerPrestations, onError: resynchroniser });

  function deplacer(index: number, sens: -1 | 1) {
    const cible = index + sens;
    if (cible < 0 || cible >= prestations.length) return;
    const liste = [...prestations];
    [liste[index], liste[cible]] = [liste[cible], liste[index]];
    majCache(() => liste.map((p, i) => ({ ...p, ordre: i })));
    ordre.mutate(liste.map((p) => p.id));
  }

  if (chargementPro || isLoading) return <PageLoader variant="prestations" pleinEcran={false} />;

  if (erreurPro || error || !proId) {
    return (
      <main className="px-4 py-16 sm:px-6">
        <EtatCarte
          ton="alerte"
          titre="Vos prestations n'ont pas pu être chargées"
          action={
            <Button type="button" onClick={() => refetch()} disabled={isFetching}>
              {isFetching ? "Nouvelle tentative…" : "Réessayer"}
            </Button>
          }
        >
          Vérifiez votre connexion puis réessayez.
        </EtatCarte>
      </main>
    );
  }

  const nbVisibles = prestations.filter((p) => p.visible).length;
  const maintenant = new Date();
  const listePromotions = promotions.data ?? [];
  const nbPromotionsActives = listePromotions.filter((p) => ["en-cours", "programmee"].includes(statutPromotion(p, maintenant))).length;
  const vide = prestations.length === 0;

  // Catégories créées + catégories encore portées par des prestations ; « Sans catégorie » en dernier.
  const nomsCategories = Array.from(
    new Set([...categories.map((c) => c.nom), ...prestations.map((p) => p.categorie).filter(Boolean)]),
  ).sort((a, b) => a.localeCompare(b, "fr"));
  const groupes = [
    ...nomsCategories.map((nom) => ({ nom, prestations: prestations.filter((p) => p.categorie === nom) })),
    { nom: SANS_CATEGORIE, prestations: prestations.filter((p) => !p.categorie) },
  ].filter((groupe) => groupe.nom !== SANS_CATEGORIE || groupe.prestations.length > 0);

  const boutonAjouter = (
    <Button type="button" onClick={() => setEdition("nouvelle")}>
      <span className="inline-flex items-center gap-2">
        <IconePlus taille={18} />
        Ajouter une prestation
      </span>
    </Button>
  );
  const afficherAjouter = !vide && onglet === "prestations";

  return (
    <main className="px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-[1180px]">
        <PageHeader
          titre="Prestations"
          description="Votre carte : ce que vous proposez, le temps que cela prend et à quel tarif."
          actions={afficherAjouter && <div className="hidden sm:block">{boutonAjouter}</div>}
        />

        {/* Onglets : même sélecteur segmenté que « Jour / Semaine » dans l'agenda. */}
        <div className="mt-6 overflow-x-auto">
          <div role="tablist" aria-label="Gestion de la carte" className="inline-flex rounded-full bg-nude p-1">
            {(
              [
                ["prestations", "Prestations", prestations.length],
                ["categories", "Catégories", categories.length],
                ["options", "Options", optionsDisponibles.length],
                ["promotions", "Promotions", nbPromotionsActives],
              ] as const
            ).map(([valeur, libelle, compte]) => {
              const actif = onglet === valeur;
              return (
                <button
                  key={valeur}
                  id={`onglet-${valeur}`}
                  type="button"
                  role="tab"
                  aria-selected={actif}
                  aria-controls={`panneau-${valeur}`}
                  onClick={() => setOnglet(valeur)}
                  className={cx(
                    "inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full px-4 text-small transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                    actif ? "bg-raised font-semibold text-ink shadow-card" : "text-ink hover:text-prune",
                  )}
                >
                  {libelle}
                  <span
                    className={cx(
                      "min-w-[22px] rounded-full px-1.5 text-center text-label tabular-nums",
                      actif ? "bg-prune-soft text-prune" : "bg-raised text-ink-muted",
                    )}
                  >
                    {compte}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div id={`panneau-${onglet}`} role="tabpanel" aria-labelledby={`onglet-${onglet}`}>
          {onglet === "categories" && <GestionCategories proId={proId} categories={categories} prestations={prestations} />}

          {onglet === "options" && <GestionOptions proId={proId} options={optionsDisponibles} />}

          {onglet === "promotions" &&
            (promotions.error ? (
              <div className="mt-6">
                <EtatCarte ton="alerte" titre="Vos promotions n'ont pas pu être chargées">
                  {promotions.error.message}
                </EtatCarte>
              </div>
            ) : (
              <GestionPromotions proId={proId} prestations={prestations} promotions={listePromotions} />
            ))}

          {onglet === "prestations" &&
            (vide ? (
              <section className="relative mt-6 max-w-3xl overflow-hidden rounded-lg bg-nude p-6 sm:min-h-[220px] sm:p-8">
                <Capsules className="absolute bottom-0 right-8 hidden sm:flex" />
                <h2 className="font-display text-title-2 text-ink">Votre carte est encore vide</h2>
                <p className="mt-2 text-ink sm:max-w-[60%]">
                  Ajoutez votre première prestation : elle apparaîtra sur votre page publique et vos clients pourront la
                  réserver en ligne.
                </p>
                <div className="mt-5">{boutonAjouter}</div>
              </section>
            ) : (
              <section aria-labelledby="titre-carte" className="mt-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id="titre-carte" className="text-label text-ink-muted">
                    Votre carte
                  </h2>
                  <p className="text-small text-ink-muted tabular-nums" aria-live="polite">
                    {(visibilite.isError || ordre.isError) && (
                      <span className="text-alerte">La dernière modification n'a pas été enregistrée. </span>
                    )}
                    {prestations.length} prestation{prestations.length > 1 ? "s" : ""} · {nbVisibles} proposée
                    {nbVisibles > 1 ? "s" : ""} en ligne
                  </p>
                </div>

                <div className="mt-4 space-y-8">
                  {groupes.map((groupe, position) => (
                    <section key={groupe.nom} aria-labelledby={`categorie-${position}`}>
                      <div className="mb-3 flex items-center gap-3">
                        <h3 id={`categorie-${position}`} className="font-display text-title-2 text-ink">
                          {groupe.nom}
                        </h3>
                        <Badge ton="prune">{groupe.prestations.length}</Badge>
                      </div>
                      {groupe.prestations.length === 0 ? (
                        <p className="rounded-md border border-dashed border-line bg-surface px-4 py-3 text-small text-ink-muted">
                          Aucune prestation dans cette catégorie pour le moment.
                        </p>
                      ) : (
                        <ul className="grid gap-3 xl:grid-cols-2">
                          {groupe.prestations.map((prestation) => {
                            const index = prestations.findIndex((item) => item.id === prestation.id);
                            return (
                              <CartePrestation
                                key={prestation.id}
                                prestation={prestation}
                                promo={meilleurePromotion(prestation, listePromotions, maintenant)}
                                premiere={index === 0}
                                derniere={index === prestations.length - 1}
                                onMonter={() => deplacer(index, -1)}
                                onDescendre={() => deplacer(index, 1)}
                                onModifier={() => setEdition(prestation)}
                                onVisibilite={(visible) => visibilite.mutate({ id: prestation.id, visible })}
                              />
                            );
                          })}
                        </ul>
                      )}
                    </section>
                  ))}
                </div>
              </section>
            ))}
        </div>

        {/* Action principale fixée en bas d'écran sur mobile. */}
        {afficherAjouter && (
          <div className="sticky bottom-0 z-10 -mx-4 mt-6 border-t border-line bg-raised px-4 py-3 sm:hidden [&_button]:w-full">
            {boutonAjouter}
          </div>
        )}
      </div>

      {edition && (
        <PrestationPanneau
          key={edition === "nouvelle" ? "nouvelle" : edition.id}
          proId={proId}
          categories={categories}
          optionsDisponibles={optionsDisponibles}
          prestation={edition === "nouvelle" ? null : edition}
          ordreSuivant={prestations.length}
          onFermer={() => setEdition(null)}
        />
      )}
    </main>
  );
}

/* ================================================================== */
/* Catégories                                                          */
/* ================================================================== */

function GestionCategories({
  proId,
  categories,
  prestations,
}: {
  proId: string;
  categories: Categorie[];
  prestations: Prestation[];
}) {
  const queryClient = useQueryClient();
  const invalider = () => queryClient.invalidateQueries({ queryKey: ["categories-prestations", proId] });

  const [nom, setNom] = useState("");
  const creer = useMutation({
    mutationFn: () => creerCategorie(proId, nom.trim()),
    onSuccess: () => {
      setNom("");
      invalider();
    },
  });

  const existantes = new Set(categories.map((c) => c.nom.toLowerCase()));
  const suggestions = SUGGESTIONS_CATEGORIES.filter((s) => !existantes.has(s.toLowerCase()));
  const doublon = existantes.has(nom.trim().toLowerCase());

  function soumettre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (nom.trim() && !doublon) creer.mutate();
  }

  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      {/* Création — en premier sur mobile, à droite sur desktop. */}
      <section aria-labelledby="titre-nouvelle-categorie" className="rounded-lg border border-line bg-raised p-4 sm:p-6 lg:sticky lg:top-6 lg:order-2">
        <h2 id="titre-nouvelle-categorie" className="font-display text-title-2 text-ink">
          Nouvelle catégorie
        </h2>
        <p className="mt-1 text-small text-ink-muted">
          Elles organisent votre carte, ici et sur votre page publique.
        </p>
        <form onSubmit={soumettre} noValidate className="mt-5 space-y-4">
          <Champ
            libelle="Nom de la catégorie"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder="Gel, manucure, nail art…"
            maxLength={60}
            erreur={doublon ? "Cette catégorie existe déjà." : creer.isError ? creer.error.message : undefined}
          />
          {suggestions.length > 0 && (
            <div>
              <p className="text-small text-ink-muted">Suggestions</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setNom(suggestion)}
                    className="inline-flex h-9 items-center gap-1 rounded-full border border-line bg-surface px-3 text-small text-ink transition-colors hover:bg-nude focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
                  >
                    <IconePlus taille={14} />
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="[&_button]:w-full">
            <Button type="submit" disabled={creer.isPending || !nom.trim() || doublon}>
              {creer.isPending ? "Création…" : "Créer la catégorie"}
            </Button>
          </div>
        </form>
      </section>

      {/* Liste */}
      <section aria-labelledby="titre-liste-categories" className="lg:order-1">
        <h2 id="titre-liste-categories" className="text-label text-ink-muted">
          Vos catégories
        </h2>
        {categories.length === 0 ? (
          <EtatVide>
            Aucune catégorie pour le moment. Créez-en une, puis choisissez-la dans chaque prestation.
          </EtatVide>
        ) : (
          <ul className="mt-3 overflow-hidden rounded-lg border border-line bg-raised">
            {categories.map((categorie) => (
              <LigneCategorie
                key={categorie.id}
                categorie={categorie}
                utilisations={prestations.filter((p) => p.categorie === categorie.nom).length}
                nomsExistants={existantes}
                onChange={invalider}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function LigneCategorie({
  categorie,
  utilisations,
  nomsExistants,
  onChange,
}: {
  categorie: Categorie;
  utilisations: number;
  nomsExistants: Set<string>;
  onChange: () => void;
}) {
  const [mode, setMode] = useState<"lecture" | "edition" | "suppression">("lecture");
  const [nom, setNom] = useState(categorie.nom);

  const modifier = useMutation({
    mutationFn: () => modifierCategorie(categorie.id, nom.trim()),
    onSuccess: () => {
      setMode("lecture");
      onChange();
    },
  });
  const supprimer = useMutation({
    mutationFn: () => supprimerCategorie(categorie.id),
    onSuccess: onChange,
  });

  const doublon = nom.trim().toLowerCase() !== categorie.nom.toLowerCase() && nomsExistants.has(nom.trim().toLowerCase());
  const detail = utilisations === 0 ? "Aucune prestation" : `${utilisations} prestation${utilisations > 1 ? "s" : ""}`;

  return (
    <li className="border-b border-line last:border-b-0">
      {mode === "edition" ? (
        <form
          noValidate
          className="flex flex-wrap items-start gap-2 bg-surface p-3 sm:p-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (nom.trim() && !doublon) modifier.mutate();
          }}
        >
          <Champ
            libelle={`Nouveau nom pour ${categorie.nom}`}
            masquerLibelle
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            maxLength={60}
            autoFocus
            erreur={doublon ? "Cette catégorie existe déjà." : modifier.isError ? modifier.error.message : undefined}
            className="min-w-[200px] flex-1"
          />
          <div className="flex gap-2 pt-0.5">
            <button type="submit" className={boutonSecondaire} disabled={modifier.isPending || !nom.trim() || doublon}>
              {modifier.isPending ? "Enregistrement…" : "Enregistrer"}
            </button>
            <BoutonAnnuler
              onClick={() => {
                setNom(categorie.nom);
                setMode("lecture");
              }}
            />
          </div>
        </form>
      ) : mode === "suppression" ? (
        <Confirmation
          message={
            <>
              Supprimer la catégorie « {categorie.nom} » ?
              {utilisations > 0 && (
                <span className="text-ink-muted">
                  {" "}
                  Elle est utilisée par {utilisations} prestation{utilisations > 1 ? "s" : ""}.
                </span>
              )}
            </>
          }
          enCours={supprimer.isPending}
          erreur={supprimer.isError ? supprimer.error.message : undefined}
          onAnnuler={() => setMode("lecture")}
          onConfirmer={() => supprimer.mutate()}
        />
      ) : (
        <div className="flex items-center gap-3 px-3 py-3 sm:px-4">
          <span aria-hidden="true" className="h-8 w-6 flex-none rounded-b-[6px] rounded-t-full bg-prune-soft" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-ink">{categorie.nom}</p>
            <p className="text-small text-ink-muted tabular-nums">{detail}</p>
          </div>
          <ActionsLigne nom={categorie.nom} onModifier={() => setMode("edition")} onSupprimer={() => setMode("suppression")} />
        </div>
      )}
    </li>
  );
}

/* ================================================================== */
/* Options                                                             */
/* ================================================================== */

type BrouillonOption = { nom: string; description: string; prix: string; duree: number };
const BROUILLON_VIDE: BrouillonOption = { nom: "", description: "", prix: "", duree: 0 };

function erreursOption(brouillon: BrouillonOption) {
  return {
    nom: brouillon.nom.trim() ? undefined : "Nommez l'option.",
    prix: lirePrix(brouillon.prix) === null ? "Indiquez un supplément, par exemple 5 ou 7,50." : undefined,
  };
}

function GestionOptions({ proId, options }: { proId: string; options: OptionCatalogue[] }) {
  const queryClient = useQueryClient();
  const invalider = () => queryClient.invalidateQueries({ queryKey: ["options-prestations", proId] });

  const [brouillon, setBrouillon] = useState<BrouillonOption>(BROUILLON_VIDE);
  const [tentee, setTentee] = useState(false);
  const erreurs = erreursOption(brouillon);

  const creer = useMutation({
    mutationFn: () =>
      creerOption(proId, {
        nom: brouillon.nom.trim(),
        description: brouillon.description.trim(),
        prixCentimes: lirePrix(brouillon.prix) ?? 0,
        dureeMinutes: brouillon.duree,
        unite: "forfait",
      }),
    onSuccess: () => {
      setBrouillon(BROUILLON_VIDE);
      setTentee(false);
      invalider();
    },
  });

  function soumettre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTentee(true);
    if (!erreurs.nom && !erreurs.prix) creer.mutate();
  }

  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <section aria-labelledby="titre-nouvelle-option" className="rounded-lg border border-line bg-raised p-4 sm:p-6 lg:sticky lg:top-6 lg:order-2">
        <h2 id="titre-nouvelle-option" className="font-display text-title-2 text-ink">
          Nouvelle option
        </h2>
        <p className="mt-1 text-small text-ink-muted">
          Créez un supplément une fois, puis proposez-le dans les prestations de votre choix.
        </p>
        <form onSubmit={soumettre} noValidate className="mt-5 space-y-4">
          <ChampsOption brouillon={brouillon} onChange={setBrouillon} erreurs={tentee ? erreurs : {}} />
          {creer.isError && (
            <p className="text-small text-alerte" role="alert">
              {creer.error.message}
            </p>
          )}
          <div className="[&_button]:w-full">
            <Button type="submit" disabled={creer.isPending}>
              {creer.isPending ? "Création…" : "Créer l'option"}
            </Button>
          </div>
        </form>
      </section>

      <section aria-labelledby="titre-liste-options" className="lg:order-1">
        <h2 id="titre-liste-options" className="text-label text-ink-muted">
          Vos options
        </h2>
        {options.length === 0 ? (
          <EtatVide>
            Aucune option pour le moment. Exemples : nail art, dépose d'une autre prothésiste, french.
          </EtatVide>
        ) : (
          <ul className="mt-3 overflow-hidden rounded-lg border border-line bg-raised">
            {options.map((option) => (
              <LigneOption key={option.id} option={option} onChange={invalider} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function ChampsOption({
  brouillon,
  onChange,
  erreurs,
}: {
  brouillon: BrouillonOption;
  onChange: (brouillon: BrouillonOption) => void;
  erreurs: { nom?: string; prix?: string };
}) {
  const maj = (changement: Partial<BrouillonOption>) => onChange({ ...brouillon, ...changement });
  return (
    <>
      <Champ
        libelle="Nom de l'option"
        value={brouillon.nom}
        onChange={(e) => maj({ nom: e.target.value })}
        placeholder="Nail art"
        maxLength={60}
        erreur={erreurs.nom}
      />
      <ZoneTexte
        libelle="Description"
        facultatif
        rows={2}
        value={brouillon.description}
        onChange={(e) => maj({ description: e.target.value })}
        placeholder="Motif simple, sur deux ongles…"
        maxLength={240}
      />
      <div className="grid grid-cols-2 gap-3">
        <Champ
          libelle="Supplément"
          inputMode="decimal"
          value={brouillon.prix}
          onChange={(e) => maj({ prix: e.target.value })}
          placeholder="5"
          suffixe="€"
          erreur={erreurs.prix}
          className="tabular-nums"
        />
        <ChampSelect
          libelle="Temps en plus"
          value={brouillon.duree}
          onChange={(e) => maj({ duree: Number(e.target.value) })}
          options={optionsDuree(brouillon.duree)}
        />
      </div>
    </>
  );
}

function LigneOption({ option, onChange }: { option: OptionCatalogue; onChange: () => void }) {
  const [mode, setMode] = useState<"lecture" | "edition" | "suppression">("lecture");
  const depuisOption = (): BrouillonOption => ({
    nom: option.nom,
    description: option.description ?? "",
    prix: saisiePrix(option.prixCentimes),
    duree: option.dureeMinutes,
  });
  const [brouillon, setBrouillon] = useState<BrouillonOption>(depuisOption);
  const [tentee, setTentee] = useState(false);
  const erreurs = erreursOption(brouillon);

  const modifier = useMutation({
    mutationFn: () =>
      modifierOption(option.id, {
        nom: brouillon.nom.trim(),
        description: brouillon.description.trim(),
        prixCentimes: lirePrix(brouillon.prix) ?? 0,
        dureeMinutes: brouillon.duree,
        unite: "forfait",
      }),
    onSuccess: () => {
      setMode("lecture");
      setTentee(false);
      onChange();
    },
  });
  const supprimer = useMutation({ mutationFn: () => supprimerOption(option.id), onSuccess: onChange });

  if (mode === "edition") {
    return (
      <li className="border-b border-line last:border-b-0">
        <form
          noValidate
          className="space-y-4 bg-surface p-4"
          onSubmit={(event) => {
            event.preventDefault();
            setTentee(true);
            if (!erreurs.nom && !erreurs.prix) modifier.mutate();
          }}
        >
          <ChampsOption brouillon={brouillon} onChange={setBrouillon} erreurs={tentee ? erreurs : {}} />
          {modifier.isError && (
            <p className="text-small text-alerte" role="alert">
              {modifier.error.message}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <BoutonAnnuler
              onClick={() => {
                setBrouillon(depuisOption());
                setTentee(false);
                setMode("lecture");
              }}
            />
            <button type="submit" className={boutonSecondaire} disabled={modifier.isPending}>
              {modifier.isPending ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </form>
      </li>
    );
  }

  if (mode === "suppression") {
    return (
      <li className="border-b border-line last:border-b-0">
        <Confirmation
          message={<>Supprimer l'option « {option.nom} » ? Elle ne sera plus proposée dans vos prestations.</>}
          enCours={supprimer.isPending}
          erreur={supprimer.isError ? supprimer.error.message : undefined}
          onAnnuler={() => setMode("lecture")}
          onConfirmer={() => supprimer.mutate()}
        />
      </li>
    );
  }

  return (
    <li className="flex items-start gap-3 border-b border-line px-3 py-3 last:border-b-0 sm:px-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold text-ink">{option.nom}</p>
          <Badge ton="prune">+ {formatPrix(option.prixCentimes)}</Badge>
          {option.dureeMinutes > 0 && <Badge>+ {formatDuree(option.dureeMinutes)}</Badge>}
        </div>
        {option.description && <p className="mt-1 text-small text-ink-muted">{option.description}</p>}
      </div>
      <ActionsLigne nom={option.nom} onModifier={() => setMode("edition")} onSupprimer={() => setMode("suppression")} />
    </li>
  );
}

/* ================================================================== */
/* Petites briques communes aux deux listes                            */
/* ================================================================== */

function ActionsLigne({ nom, onModifier, onSupprimer }: { nom: string; onModifier: () => void; onSupprimer: () => void }) {
  return (
    <div className="flex flex-none items-center gap-1">
      <button
        type="button"
        onClick={onModifier}
        className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-small font-semibold text-prune transition-colors hover:bg-prune-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
      >
        <IconeCrayon taille={16} />
        <span className="hidden sm:inline">Modifier</span>
        <span className="sr-only sm:hidden">Modifier {nom}</span>
      </button>
      <button
        type="button"
        aria-label={`Supprimer ${nom}`}
        onClick={onSupprimer}
        className={cx(boutonIconeDiscret, "hover:text-alerte")}
      >
        <IconeCorbeille taille={18} />
      </button>
    </div>
  );
}

function BoutonAnnuler({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-11 items-center rounded-md px-3 font-medium text-ink-muted transition-colors hover:bg-nude hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
    >
      Annuler
    </button>
  );
}

function Confirmation({
  message,
  enCours,
  erreur,
  onAnnuler,
  onConfirmer,
}: {
  message: ReactNode;
  enCours: boolean;
  erreur?: string;
  onAnnuler: () => void;
  onConfirmer: () => void;
}) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 bg-nude px-3 py-3 sm:px-4">
      <div className="min-w-0 flex-1">
        <p className="text-small text-ink">{message}</p>
        {erreur && <p className="mt-1 text-small text-alerte">{erreur}</p>}
      </div>
      <div className="flex gap-2">
        <button type="button" className={boutonSecondaire} onClick={onAnnuler}>
          Garder
        </button>
        <button type="button" className={boutonAlertePlein} disabled={enCours} onClick={onConfirmer}>
          {enCours ? "Suppression…" : "Supprimer"}
        </button>
      </div>
    </div>
  );
}

function EtatVide({ children }: { children: ReactNode }) {
  return (
    <p className="mt-3 rounded-lg border border-dashed border-line bg-surface px-4 py-8 text-center text-ink-muted">
      {children}
    </p>
  );
}

/* ================================================================== */
/* Carte prestation et squelette                                       */
/* ================================================================== */

type CartePrestationProps = {
  prestation: Prestation;
  /** Promotion en cours sur cette prestation (prix réduit affiché sur la page publique). */
  promo: PromoPrestation | null;
  premiere: boolean;
  derniere: boolean;
  onMonter: () => void;
  onDescendre: () => void;
  onModifier: () => void;
  onVisibilite: (visible: boolean) => void;
};

function CartePrestation({ prestation, promo, premiere, derniere, onMonter, onDescendre, onModifier, onVisibilite }: CartePrestationProps) {
  const meta = [
    formatDuree(prestation.dureeMinutes),
    prestation.options.length > 0 && `${prestation.options.length} option${prestation.options.length > 1 ? "s" : ""}`,
    prestation.pauseMinutes > 0 && `pause ${formatDuree(prestation.pauseMinutes)}`,
  ]
    .filter(Boolean)
    .join(" · ");
  const acompte = libelleAcompte(prestation);

  return (
    <li
      className={cx(
        "rounded-md border bg-raised p-3 transition-colors sm:p-4",
        prestation.visible ? "border-line" : "border-dashed border-line bg-surface",
      )}
    >
      <div className="flex items-start gap-2 sm:gap-3">
        <div className="flex flex-col">
          <button type="button" aria-label={`Monter ${prestation.nom}`} className={boutonIconeDiscret} disabled={premiere} onClick={onMonter}>
            <IconeChevronHaut />
          </button>
          <button type="button" aria-label={`Descendre ${prestation.nom}`} className={boutonIconeDiscret} disabled={derniere} onClick={onDescendre}>
            <IconeChevronBas />
          </button>
        </div>

        <button
          type="button"
          onClick={onModifier}
          className="flex min-w-0 flex-1 items-start gap-3 rounded-sm py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
        >
          {/* Vignette capsule, comme dans le récapitulatif de réservation. */}
          <span
            aria-hidden="true"
            className={cx(
              "hidden h-14 w-11 flex-none rounded-b-[12px] rounded-t-[22px] sm:block",
              prestation.visible ? "bg-prune-soft" : "bg-nude",
            )}
          />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-ink">{prestation.nom}</span>
              {!prestation.visible && <Badge ton="contour">Masquée</Badge>}
            </span>
            <span className="block text-small text-ink-muted tabular-nums">{meta}</span>
            {prestation.description && (
              <span className="mt-1 line-clamp-2 block text-small text-ink">{prestation.description}</span>
            )}
            {(acompte || prestation.relanceSemaines || promo) && (
              <span className="mt-2 flex flex-wrap gap-1.5">
                {promo && <BadgePromo promo={promo} />}
                {acompte && <Badge ton="prune">{acompte}</Badge>}
                {prestation.relanceSemaines && <Badge>Relance à {prestation.relanceSemaines} semaines</Badge>}
              </span>
            )}
          </span>
          <PrixPromo prixCentimes={promo?.prixCentimes ?? prestation.prixCentimes} promo={promo} className="text-ink" />
        </button>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 sm:ml-11">
        <div className="min-w-0 flex-1 sm:max-w-[260px]">
          <Interrupteur compact actif={prestation.visible} onChange={onVisibilite} libelle="Proposée en ligne" />
        </div>
        <button
          type="button"
          onClick={onModifier}
          className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-small font-semibold text-prune transition-colors hover:bg-prune-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
        >
          <IconeCrayon taille={16} />
          Modifier
        </button>
      </div>
    </li>
  );
}

