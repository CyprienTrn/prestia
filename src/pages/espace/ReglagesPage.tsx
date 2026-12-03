import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { EtatCarte, PageHeader, cx } from "@/components/espace/EspaceUI";
import {
  SectionAbonnement,
  SectionAnnulation,
  SectionEmails,
  SectionLieu,
  SectionPagePublique,
  SectionProfil,
  SectionReservation,
  Vitrine,
  type Erreurs,
  type SectionId,
} from "@/components/espace/ReglagesSections";
import { useMyPro } from "@/hooks/useMyPro";
import { useTitle } from "@/hooks/useTitle";
import { enregistrerReglages, getReglages, slugDisponible, versSlug, type Reglages } from "@/lib/reglagesService";
import { PageLoader } from "@/components/ui/PageLoader";

const SECTIONS: Array<{ id: SectionId; libelle: string }> = [
  { id: "profil", libelle: "Profil" },
  { id: "lieu", libelle: "Lieu" },
  { id: "page", libelle: "Page publique" },
  { id: "reservation", libelle: "Réservation" },
  { id: "annulation", libelle: "Annulation" },
  { id: "emails", libelle: "E-mails et rappels" },
  { id: "abonnement", libelle: "Abonnement et données" },
];

const SECTION_DU_CHAMP: Partial<Record<keyof Reglages, SectionId>> = {
  nomAtelier: "profil",
  telephonePublic: "profil",
  ville: "lieu",
  adresse: "lieu",
  slug: "page",
};

const FORMAT_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function valider(r: Reglages, slugPris: boolean): Erreurs {
  const erreurs: Erreurs = {};
  if (r.nomAtelier.trim().length < 2) erreurs.nomAtelier = "Indiquez le nom de votre atelier.";
  if (r.afficherTelephone && !r.telephonePublic.trim()) erreurs.telephonePublic = "Indiquez le numéro à afficher, ou masquez-le.";
  if (!r.ville.trim()) erreurs.ville = "Indiquez votre ville : elle permet de vous trouver dans l'annuaire.";
  if (r.typeLieu === "salon" && r.afficherAdresse && !r.adresse.trim()) erreurs.adresse = "Indiquez l'adresse à afficher.";
  if (!r.slug) erreurs.slug = "Choisissez l'adresse de votre page.";
  else if (r.slug.length < 3 || !FORMAT_SLUG.test(r.slug))
    erreurs.slug = "3 à 40 caractères : lettres minuscules et chiffres, séparés par des tirets.";
  else if (slugPris) erreurs.slug = "Cette adresse est déjà prise. Choisissez-en une autre.";
  return erreurs;
}

/** Valeur stabilisée après `delai` ms sans changement. */
function useStabilise<T>(valeur: T, delai = 400) {
  const [stable, setStable] = useState(valeur);
  useEffect(() => {
    const minuteur = window.setTimeout(() => setStable(valeur), delai);
    return () => window.clearTimeout(minuteur);
  }, [valeur, delai]);
  return stable;
}

export function ReglagesPage() {
  useTitle("Réglages");
  const { data: pro, isLoading: chargementPro, error: erreurPro } = useMyPro();
  const proId = pro?.id;
  const queryClient = useQueryClient();
  const cle = ["reglages", proId];

  const { data: enregistres, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: cle,
    queryFn: () => getReglages(proId as string),
    enabled: !!proId,
  });

  const [reglages, setReglages] = useState<Reglages | null>(null);
  const [tentee, setTentee] = useState(false);
  const slugManuel = useRef(false);

  useEffect(() => {
    if (enregistres) {
      setReglages(enregistres);
      slugManuel.current = !!enregistres.slug;
    }
  }, [enregistres]);

  /* ---------- Disponibilité de l'adresse de page ---------- */
  const slugStable = useStabilise(reglages?.slug ?? "");
  const slugAVerifier =
    !!proId && !!slugStable && slugStable.length >= 3 && FORMAT_SLUG.test(slugStable) && slugStable !== enregistres?.slug;
  const { data: slugLibre, isFetching: verificationSlug } = useQuery({
    queryKey: ["slug-disponible", slugStable, proId],
    queryFn: () => slugDisponible(slugStable, proId as string),
    enabled: slugAVerifier,
    staleTime: 30_000,
  });
  const slugPris = slugAVerifier && slugLibre === false && slugStable === reglages?.slug;
  const etatSlug: "verification" | "libre" | "pris" | null = !reglages?.slug || reglages.slug === enregistres?.slug
    ? null
    : reglages.slug !== slugStable || verificationSlug
      ? "verification"
      : slugLibre === false
        ? "pris"
        : slugLibre
          ? "libre"
          : null;

  /* ---------- Enregistrement ---------- */
  const modifie = useMemo(
    () => !!reglages && !!enregistres && JSON.stringify(reglages) !== JSON.stringify(enregistres),
    [reglages, enregistres],
  );

  const sauvegarder = useMutation({
    mutationFn: (valeurs: Reglages) => enregistrerReglages(proId as string, valeurs),
    onSuccess: (resultat) => {
      queryClient.setQueryData(cle, resultat);
      setTentee(false);
    },
  });

  // Prévenir avant de quitter la page avec des modifications non enregistrées.
  useEffect(() => {
    if (!modifie) return;
    const avertir = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", avertir);
    return () => window.removeEventListener("beforeunload", avertir);
  }, [modifie]);

  /* ---------- Section active dans la navigation ---------- */
  const [sectionActive, setSectionActive] = useState<SectionId>("profil");
  useEffect(() => {
    if (!reglages) return;
    const observateur = new IntersectionObserver(
      (entrees) => {
        const visible = entrees.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setSectionActive(visible.target.id as SectionId);
      },
      { rootMargin: "-20% 0px -65% 0px" },
    );
    SECTIONS.forEach(({ id }) => {
      const element = document.getElementById(id);
      if (element) observateur.observe(element);
    });
    return () => observateur.disconnect();
  }, [reglages === null]); // eslint-disable-line react-hooks/exhaustive-deps

  if (chargementPro || isLoading || (!reglages && !error && !erreurPro)) return <PageLoader variant="reglages" pleinEcran={false} />;

  if (erreurPro || error || !proId || !reglages) {
    return (
      <main className="px-4 py-16 sm:px-6">
        <EtatCarte
          ton="alerte"
          titre="Vos réglages n'ont pas pu être chargés"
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

  const erreursCompletes = valider(reglages, slugPris);
  const erreurs: Erreurs = tentee ? erreursCompletes : slugPris ? { slug: erreursCompletes.slug } : {};
  const sectionsEnErreur = new Set(
    Object.keys(erreurs)
      .map((champ) => SECTION_DU_CHAMP[champ as keyof Reglages])
      .filter(Boolean),
  );

  const maj = (changement: Partial<Reglages>) => {
    if (sauvegarder.isSuccess || sauvegarder.isError) sauvegarder.reset();
    setReglages((r) => (r ? { ...r, ...changement } : r));
  };

  function changerNom(nomAtelier: string) {
    // Tant que l'adresse n'a jamais été choisie à la main, elle suit le nom de l'atelier.
    maj(slugManuel.current ? { nomAtelier } : { nomAtelier, slug: versSlug(nomAtelier) });
  }

  function soumettre() {
    setTentee(true);
    const premiere = Object.keys(erreursCompletes)[0] as keyof Reglages | undefined;
    if (premiere) {
      const section = SECTION_DU_CHAMP[premiere];
      if (section) document.getElementById(section)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    // Si la vérification de l'adresse est encore en cours, la contrainte d'unicité tranche à l'enregistrement.
    sauvegarder.mutate(reglages!);
  }

  const nbErreurs = tentee ? Object.keys(erreursCompletes).length : 0;
  let statut: { texte: string; classe: string } | null = null;
  if (sauvegarder.isError) statut = { texte: sauvegarder.error.message, classe: "text-alerte" };
  else if (nbErreurs > 0) statut = { texte: `${nbErreurs} champ${nbErreurs > 1 ? "s" : ""} à compléter`, classe: "text-alerte" };
  else if (sauvegarder.isSuccess && !modifie) statut = { texte: "Réglages enregistrés.", classe: "text-sauge font-semibold" };
  else if (modifie) statut = { texte: "Modifications non enregistrées", classe: "text-ink-muted" };

  const proprietes = { reglages, maj, erreurs };

  return (
    <main className="px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-[1080px]">
        <PageHeader titre="Réglages" description="Votre profil, votre page publique et les règles de vos réservations." />

        {/* Navigation mobile : pastilles collées en haut */}
        <nav aria-label="Sections des réglages" className="sticky top-0 z-20 -mx-4 mt-4 overflow-x-auto border-b border-line bg-surface px-4 py-2 lg:hidden">
          <ul className="flex gap-2">
            {SECTIONS.map(({ id, libelle }) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  aria-current={sectionActive === id ? "true" : undefined}
                  className={cx(
                    "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-small transition-colors",
                    sectionActive === id ? "bg-prune-soft font-semibold text-ink" : "text-ink-muted hover:text-ink",
                  )}
                >
                  {libelle}
                  {sectionsEnErreur.has(id) && <span className="h-1.5 w-1.5 rounded-full bg-alerte" aria-label="à compléter" />}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-6 grid gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
          {/* Navigation desktop : sommaire à capsules */}
          <nav aria-label="Sections des réglages" className="hidden lg:block">
            <ul className="sticky top-6 space-y-1">
              {SECTIONS.map(({ id, libelle }) => {
                const active = sectionActive === id;
                return (
                  <li key={id}>
                    <a
                      href={`#${id}`}
                      aria-current={active ? "true" : undefined}
                      className={cx(
                        "flex items-center gap-3 rounded-md px-3 py-2 text-small transition-colors",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                        active ? "font-semibold text-ink" : "text-ink-muted hover:bg-nude hover:text-ink",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cx(
                          "h-5 w-3 flex-none rounded-b-[4px] rounded-t-full transition-colors duration-300",
                          active ? "bg-prune" : "bg-line",
                        )}
                      />
                      <span className="flex-1">{libelle}</span>
                      {sectionsEnErreur.has(id) && <span className="h-1.5 w-1.5 rounded-full bg-alerte" aria-label="à compléter" />}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>

          <form
            noValidate
            className="min-w-0 space-y-6"
            onSubmit={(event) => {
              event.preventDefault();
              soumettre();
            }}
          >
            <Vitrine reglages={reglages} />
            <SectionProfil {...proprietes} onNom={changerNom} proId={proId} />
            <SectionLieu {...proprietes} />
            <SectionPagePublique
              {...proprietes}
              etatSlug={etatSlug}
              onSlugManuel={() => {
                slugManuel.current = true;
              }}
            />
            <SectionReservation {...proprietes} />
            <SectionAnnulation {...proprietes} />
            <SectionEmails {...proprietes} />
            <SectionAbonnement proId={proId} />

            {/* Barre d'enregistrement : collée en bas sur mobile, carte flottante sur desktop */}
            <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-raised px-4 py-3 sm:-mx-6 sm:px-6 lg:bottom-4 lg:mx-0 lg:rounded-md lg:border lg:shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className={cx("min-h-[18px] text-small", statut?.classe)} aria-live="polite">
                  {statut?.texte}
                </p>
                <Button type="submit" disabled={sauvegarder.isPending || !modifie}>
                  {sauvegarder.isPending ? "Enregistrement…" : "Enregistrer les réglages"}
                </Button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}

