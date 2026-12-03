import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, EtatCarte, boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { ApercuCadre, type Appareil } from "@/components/signature/ApercuCadre";
import { AjoutPhotoContexte, creerAjoutPhoto } from "@/components/signature/ajoutPhoto";
import { EditeurEntete } from "@/components/signature/EditeurEntete";
import { EditeurGrille } from "@/components/signature/EditeurGrille";
import { EditeurSections } from "@/components/signature/EditeurSections";
import { EditeurStyle } from "@/components/signature/EditeurStyle";
import { PanneauOffre } from "@/components/signature/PanneauOffre";
import { PhotoAccueil } from "@/components/signature/PhotoAccueil";
import { Button } from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/PageLoader";
import { useMyPro } from "@/hooks/useMyPro";
import { useSauvegardeAuto } from "@/hooks/useSauvegardeAuto";
import { useTitle } from "@/hooks/useTitle";
import { formatDate } from "@/lib/affichage";
import { getPagePublique, type PagePublique } from "@/lib/pagePubliqueService";
import { FORMULES, configParDefaut, memeConfig, teinteLisible, type ConfigSignature } from "@/lib/pageSignature";
import {
  enregistrerBrouillon,
  getPageSignature,
  CLE_FORMULE,
  maFormule,
  publierPage,
  retirerPublication,
  type EtatPageSignature,
  type MaFormule,
} from "@/lib/pageSignatureService";

export const cleEdition = (proId: string | undefined) => ["page-signature-edition", proId] as const;

/** Espace pro : personnalisation de la page publique (route /espace/personnaliser). */
export function PersonnaliserPage() {
  useTitle("Personnaliser ma page");
  const pro = useMyPro();
  const slug = (pro.data as { slug?: string } | undefined)?.slug;
  const formule = useQuery({ queryKey: CLE_FORMULE, queryFn: maFormule, enabled: !!pro.data });
  const page = useQuery({
    queryKey: ["page-publique", slug?.toLowerCase()],
    queryFn: () => getPagePublique(slug!),
    enabled: !!slug,
  });
  const etat = useQuery({
    queryKey: cleEdition(pro.data?.id),
    queryFn: () => getPageSignature(pro.data!.id, page.data!),
    enabled: !!pro.data && !!page.data,
    // L'édition garde sa propre copie : pas de rechargement en arrière-plan qui écraserait la saisie.
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  });

  if (pro.isLoading || formule.isLoading || page.isLoading || etat.isLoading) return <PageLoader variant="global" pleinEcran={false} />;

  const erreur = pro.error || formule.error || page.error || etat.error;
  if (erreur || !pro.data || !page.data || !etat.data || !formule.data) {
    return (
      <main className="px-4 py-16 sm:px-6">
        <EtatCarte ton="alerte" titre="L'éditeur n'a pas pu s'ouvrir">
          {erreur instanceof Error ? erreur.message : "Vérifiez que votre page publique est configurée dans les réglages."}
        </EtatCarte>
      </main>
    );
  }

  return <Editeur proId={pro.data.id} page={page.data} etat={etat.data} formule={formule.data} />;
}

type Onglet = "sections" | "entete" | "style" | "reservation";

const ONGLETS: Record<Onglet, string> = { sections: "Sections", entete: "En-tête", style: "Style", reservation: "Réservation" };

function Editeur({ proId, page, etat, formule }: { proId: string; page: PagePublique; etat: EtatPageSignature; formule: MaFormule }) {
  const queryClient = useQueryClient();
  const [config, setConfig] = useState<ConfigSignature>(etat.brouillon);
  const [onglet, setOnglet] = useState<Onglet>("sections");
  const [appareil, setAppareil] = useState<Appareil>("ordinateur");
  const [apercuMobile, setApercuMobile] = useState(false);
  const [offre, setOffre] = useState(false);
  const [action, setAction] = useState<"publication" | "retrait" | null>(null);
  // Une photo peut être ajoutée depuis l'éditeur : elle rejoint le portfolio et se choisit aussitôt.
  const ajouterPhoto = useMemo(() => creerAjoutPhoto(proId, page.slug, queryClient), [proId, page.slug, queryClient]);
  const [annonce, setAnnonce] = useState<{ ton: "succes" | "erreur"; texte: string } | null>(null);
  const signature = formule.formule === "signature";

  const statut = useSauvegardeAuto(
    config,
    async (valeur) => {
      await enregistrerBrouillon(proId, valeur);
      queryClient.setQueryData<EtatPageSignature>(cleEdition(proId), (e) => (e ? { ...e, brouillon: valeur, nouveau: false } : e));
    },
    700,
  );

  const publie = etat.publie;
  const aJour = !!publie && memeConfig(publie, config);
  const libelleStatut = useMemo(() => {
    if (statut === "erreur") return { texte: "Échec de l'enregistrement du brouillon. Vos modifications restent à l'écran.", classe: "text-alerte" };
    if (statut === "attente" || statut === "enregistrement") return { texte: "Enregistrement…", classe: "text-ink-muted" };
    if (statut === "enregistre") return { texte: "Brouillon enregistré", classe: "text-sauge" };
    return { texte: etat.nouveau ? "Vos réglages sont enregistrés au fur et à mesure." : "Brouillon à jour", classe: "text-ink-muted" };
  }, [statut, etat.nouveau]);

  function modifier(suivante: ConfigSignature) {
    setAnnonce(null);
    setConfig(suivante);
  }

  async function publier() {
    if (!signature) {
      setOffre(true);
      return;
    }
    setAction("publication");
    setAnnonce(null);
    try {
      await enregistrerBrouillon(proId, config);
      const quand = await publierPage();
      queryClient.setQueryData<EtatPageSignature>(cleEdition(proId), (e) => (e ? { ...e, brouillon: config, publie: config, publieAt: quand } : e));
      await queryClient.invalidateQueries({ queryKey: ["page-signature", proId] });
      setAnnonce({ ton: "succes", texte: "Votre page est en ligne." });
    } catch (e) {
      setAnnonce({ ton: "erreur", texte: e instanceof Error ? e.message : "La publication n'a pas abouti." });
    } finally {
      setAction(null);
    }
  }

  async function retirer() {
    setAction("retrait");
    setAnnonce(null);
    try {
      await retirerPublication();
      queryClient.setQueryData<EtatPageSignature>(cleEdition(proId), (e) => (e ? { ...e, publie: null, publieAt: null } : e));
      await queryClient.invalidateQueries({ queryKey: ["page-signature", proId] });
      setAnnonce({ ton: "succes", texte: "Votre page publique est revenue en mode simple. Vos réglages Signature sont conservés." });
    } catch (e) {
      setAnnonce({ ton: "erreur", texte: e instanceof Error ? e.message : "Le retrait n'a pas abouti." });
    } finally {
      setAction(null);
    }
  }

  const editeurs = {
    sections: <EditeurSections config={config} onChange={modifier} page={page} />,
    entete: <EditeurEntete config={config} onChange={modifier} page={page} />,
    style: <EditeurStyle config={config} onChange={modifier} />,
    reservation: <EditeurGrille config={config} onChange={modifier} />,
  };
  // Onglet Réservation : l'aperçu descend jusqu'à la grille (et la suit si elle change de place).
  const cibleApercu = onglet === "reservation" ? `grille:${config.grille.emplacement}:${config.grille.cote}` : null;

  return (
    <main className="px-4 py-6 sm:px-6 lg:flex lg:h-dvh lg:flex-col lg:overflow-hidden lg:py-5">
      {/* ---------- En-tête : formule et état de la page en ligne ---------- */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-title-1 text-ink">Personnaliser ma page</h1>
            <Badge ton={signature ? "prune" : "contour"}>Formule {FORMULES[formule.formule].nom}</Badge>
          </div>
          <p className="mt-1 text-small text-ink-muted">
            {publie
              ? `En ligne : votre page Signature${etat.publieAt ? `, publiée le ${formatDate(etat.publieAt)}` : ""}.`
              : "En ligne : votre page simple, réglée dans Réglages."}
            {signature && formule.jusqua && ` Signature active jusqu'au ${formatDate(formule.jusqua)}.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/espace/reglages" className={cx(boutonSecondaire, "h-10 text-small no-underline")}>
            Réglages du mode simple
          </Link>
          <Link to={`/pros/${page.slug}`} state={{ depuis: "espace" }} className={cx(boutonSecondaire, "h-10 text-small no-underline")}>
            Voir ma page
          </Link>
        </div>
      </header>

      <div className="mt-5 lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-6">
        {/* ---------- Panneau de réglages ---------- */}
        <section aria-label="Réglages de la page" className="flex min-h-0 flex-col rounded-lg border border-line bg-raised">
          {!signature && (
            <div className="m-3 mb-0 rounded-md bg-prune-soft p-4">
              <p className="font-semibold text-prune">Essai de Signature</p>
              <p className="mt-0.5 text-small text-ink">
                Réglez tout, voyez le résultat : vos choix sont enregistrés. La publication se débloque avec la formule Signature.
              </p>
              {formule.commande ? (
                <p className="mt-2 text-small font-semibold text-ink">Commande du {formatDate(formule.commande.createdAt)} en attente de paiement.</p>
              ) : (
                formule.demande && <p className="mt-2 text-small font-semibold text-ink">Demande d'activation envoyée le {formatDate(formule.demande.le)}.</p>
              )}
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                <button type="button" className="text-small font-semibold text-prune underline-offset-2 hover:underline" onClick={() => setOffre(true)}>
                  Découvrir Signature
                </button>
                <Link to="/espace/abonnement" className="text-small font-semibold text-prune underline-offset-2 hover:underline">
                  Voir les formules et les prix
                </Link>
              </div>
            </div>
          )}

          <AjoutPhotoContexte.Provider value={ajouterPhoto}>
            <PhotoAccueil config={config} onChange={modifier} page={page} onReglerEntete={() => setOnglet("entete")} />
          </AjoutPhotoContexte.Provider>

          <div role="tablist" aria-label="Réglages" className="m-3 grid grid-cols-4 rounded-full bg-nude p-1">
            {(Object.entries(ONGLETS) as Array<[Onglet, string]>).map(([valeur, libelle]) => (
              <button
                key={valeur}
                type="button"
                role="tab"
                aria-selected={onglet === valeur}
                onClick={() => setOnglet(valeur)}
                className={cx(
                  "h-9 rounded-full px-1 text-small transition-colors",
                  onglet === valeur ? "bg-raised font-semibold text-ink shadow-card" : "text-ink-muted hover:text-ink",
                )}
              >
                {libelle}
              </button>
            ))}
          </div>

          <div role="tabpanel" aria-label={ONGLETS[onglet]} className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-1">
            <AjoutPhotoContexte.Provider value={ajouterPhoto}>{editeurs[onglet]}</AjoutPhotoContexte.Provider>

            <details className="mt-8 rounded-md border border-line">
              <summary className="cursor-pointer px-4 py-3 text-small font-semibold text-ink">Autres actions</summary>
              <div className="grid gap-2 border-t border-line p-3">
                {publie && !aJour && (
                  <button type="button" className={cx(boutonSecondaire, "h-10 justify-start text-small")} onClick={() => modifier(publie)}>
                    Revenir à la version en ligne
                  </button>
                )}
                <button
                  type="button"
                  className={cx(boutonSecondaire, "h-10 justify-start text-small")}
                  onClick={() => modifier(configParDefaut(page))}
                >
                  Repartir de la page simple
                </button>
                {publie && (
                  <button
                    type="button"
                    className={cx(boutonSecondaire, "h-10 justify-start text-small text-alerte")}
                    disabled={action !== null}
                    onClick={retirer}
                  >
                    {action === "retrait" ? "Retrait…" : "Remettre ma page en mode simple"}
                  </button>
                )}
              </div>
            </details>
          </div>

          {/* ---------- Barre d'action ---------- */}
          <div className="sticky bottom-0 flex flex-wrap items-center gap-3 rounded-b-lg border-t border-line bg-raised px-4 py-3">
            <p className={cx("min-w-0 flex-1 text-small", annonce ? (annonce.ton === "erreur" ? "text-alerte" : "font-semibold text-sauge") : libelleStatut.classe)} aria-live="polite">
              {annonce?.texte ?? libelleStatut.texte}
            </p>
            <button type="button" className={cx(boutonSecondaire, "h-10 text-small lg:hidden")} onClick={() => setApercuMobile(true)}>
              Aperçu
            </button>
            <Button type="button" onClick={publier} disabled={action !== null || (signature && aJour)}>
              {action === "publication" ? "Publication…" : signature ? (aJour ? "En ligne" : publie ? "Publier les changements" : "Publier") : "Publier"}
            </Button>
          </div>
          {!teinteLisible(config.style.teinte) && (
            <p className="px-4 pb-3 text-small text-alerte">La couleur principale est trop claire pour des boutons lisibles (onglet Style).</p>
          )}
        </section>

        {/* ---------- Aperçu (ordinateur) ---------- */}
        <section aria-label="Aperçu" className="hidden min-h-0 lg:flex lg:flex-col">
          <ApercuCadre config={config} appareil={appareil} onAppareil={setAppareil} cible={cibleApercu} />
        </section>
      </div>

      {/* ---------- Aperçu (téléphone) : plein écran ---------- */}
      {apercuMobile && (
        <div role="dialog" aria-label="Aperçu de votre page" className="fixed inset-0 z-50 flex flex-col bg-surface p-3 lg:hidden">
          <div className="flex items-center justify-between pb-2">
            <p className="font-semibold text-ink">Aperçu</p>
            <button type="button" className={cx(boutonSecondaire, "h-9 text-small")} onClick={() => setApercuMobile(false)}>
              Fermer
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <ApercuCadre config={config} appareil="telephone" onAppareil={() => {}} pleinEcran cible={cibleApercu} />
          </div>
        </div>
      )}

      {offre && <PanneauOffre onFermer={() => setOffre(false)} />}
    </main>
  );
}
