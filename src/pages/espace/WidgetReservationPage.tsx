import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, EtatCarte, boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { Button } from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/PageLoader";
import { ApercuWidget, type AppareilWidget } from "@/components/widget/ApercuWidget";
import { CodeWidget } from "@/components/widget/CodeWidget";
import { EditeurContenu, EditeurIntegration, EditeurStyleWidget } from "@/components/widget/EditeursWidget";
import { useMyPro } from "@/hooks/useMyPro";
import { useTitle } from "@/hooks/useTitle";
import { getPagePublique, type PagePublique } from "@/lib/pagePubliqueService";
import { CLE_FORMULE, getPageSignature, maFormule } from "@/lib/pageSignatureService";
import { adresseWidget, configWidgetParDefaut, hoteDe, memeConfigWidget, reglagesSignature, type ConfigWidget } from "@/lib/widget";
import {
  CLE_MON_WIDGET,
  ErreurWidget,
  enregistrerWidget,
  monWidget,
  nouvelleCleWidget,
  origineApplication,
  type MonWidget,
} from "@/lib/widgetService";

/** Espace pro : le widget de réservation pour le site du professionnel (route /espace/widget). */
export function WidgetReservationPage() {
  useTitle("Widget de réservation");
  const pro = useMyPro();
  const slug = (pro.data as { slug?: string } | undefined)?.slug;
  const page = useQuery({ queryKey: ["page-publique", slug?.toLowerCase()], queryFn: () => getPagePublique(slug!), enabled: !!slug });
  const widget = useQuery({
    queryKey: CLE_MON_WIDGET,
    queryFn: () => monWidget(page.data?.teinte),
    enabled: !!page.data,
    // L'édition garde sa propre copie : pas de rechargement qui écraserait la saisie.
    refetchOnWindowFocus: false,
  });
  const formule = useQuery({ queryKey: CLE_FORMULE, queryFn: maFormule, enabled: !!pro.data });

  if (pro.isLoading || page.isLoading || widget.isLoading || formule.isLoading) return <PageLoader variant="global" pleinEcran={false} />;

  const erreur = pro.error || page.error || widget.error;
  if (erreur || !pro.data || !page.data || !widget.data) {
    return (
      <main className="px-4 py-16 sm:px-6">
        <EtatCarte ton="alerte" titre="Le widget n'a pas pu s'ouvrir">
          {erreur instanceof Error ? erreur.message : "Vérifiez que votre page publique est configurée dans les réglages."}
        </EtatCarte>
      </main>
    );
  }
  return <Editeur proId={pro.data.id} page={page.data} widget={widget.data} signature={formule.data?.formule === "signature"} />;
}

type Onglet = "integration" | "contenu" | "style" | "code";
const ONGLETS: Record<Onglet, string> = { integration: "Intégration", contenu: "Contenu", style: "Style", code: "Code" };

const texteDomaines = (domaines: string[]) => domaines.join("\n");
const lireDomaines = (texte: string) =>
  texte
    .split(/[\n,;\s]+/)
    .map((d) => d.trim())
    .filter(Boolean);

function Editeur({ proId, page, widget, signature }: { proId: string; page: PagePublique; widget: MonWidget; signature: boolean }) {
  const queryClient = useQueryClient();
  const [config, setConfig] = useState<ConfigWidget>(widget.config);
  const [actif, setActif] = useState(widget.actif);
  const [domaines, setDomaines] = useState(texteDomaines(widget.domaines));
  const [cle, setCle] = useState(widget.cle);
  const [onglet, setOnglet] = useState<Onglet>("integration");
  const [appareil, setAppareil] = useState<AppareilWidget>("ordinateur");
  const [apercuMobile, setApercuMobile] = useState(false);
  const [enCours, setEnCours] = useState<"enregistrement" | "cle" | null>(null);
  const [annonce, setAnnonce] = useState<{ ton: "succes" | "erreur"; texte: string } | null>(null);
  const origine = origineApplication();

  // Style de la page personnalisée (brouillon), pour le reprendre en un clic.
  const pageSignature = useQuery({ queryKey: ["page-signature-style", proId], queryFn: () => getPageSignature(proId, page), staleTime: 60_000, retry: false });
  const stylePage = pageSignature.data && !pageSignature.data.nouveau ? (pageSignature.data.publie ?? pageSignature.data.brouillon).style : null;

  const domainesSaisis = useMemo(() => lireDomaines(domaines), [domaines]);
  const modifie =
    !memeConfigWidget(config, widget.config) || actif !== widget.actif || domainesSaisis.map((d) => hoteDe(d)).join("|") !== widget.domaines.join("|");

  // Quitter la page avec des modifications non enregistrées : le navigateur demande confirmation.
  useEffect(() => {
    if (!modifie) return;
    const retenir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", retenir);
    return () => window.removeEventListener("beforeunload", retenir);
  }, [modifie]);

  const modifier = (c: ConfigWidget) => {
    setAnnonce(null);
    setConfig(c);
  };

  async function enregistrer() {
    setEnCours("enregistrement");
    setAnnonce(null);
    try {
      const nettoyes = await enregistrerWidget(config, domainesSaisis, actif);
      setDomaines(texteDomaines(nettoyes));
      queryClient.setQueryData<MonWidget>(CLE_MON_WIDGET, (w) => (w ? { ...w, config, actif, domaines: nettoyes, majLe: new Date().toISOString() } : w));
      setAnnonce({ ton: "succes", texte: "Enregistré : votre widget est à jour sur votre site." });
    } catch (e) {
      setAnnonce({ ton: "erreur", texte: e instanceof ErreurWidget ? e.message : "L'enregistrement n'a pas abouti." });
    } finally {
      setEnCours(null);
    }
  }

  async function changerCle() {
    setEnCours("cle");
    setAnnonce(null);
    try {
      const nouvelle = await nouvelleCleWidget();
      setCle(nouvelle);
      queryClient.setQueryData<MonWidget>(CLE_MON_WIDGET, (w) => (w ? { ...w, cle: nouvelle } : w));
      setAnnonce({ ton: "succes", texte: "Nouvelle clé : collez le nouveau code sur votre site." });
    } catch (e) {
      setAnnonce({ ton: "erreur", texte: e instanceof ErreurWidget ? e.message : "Le changement de clé n'a pas abouti." });
    } finally {
      setEnCours(null);
    }
  }

  const signatureSeulement = signature ? [] : reglagesSignature(config);
  const libelleStatut = modifie ? "Modifications non enregistrées" : widget.majLe ? "Tout est enregistré" : "Réglez votre widget, puis enregistrez.";

  const editeurs: Record<Onglet, ReactNode> = {
    integration: <EditeurIntegration config={config} onChange={modifier} actif={actif} onActif={setActif} domaines={domaines} onDomaines={setDomaines} />,
    contenu: <EditeurContenu config={config} onChange={modifier} prestations={page.prestations} nomAtelier={page.nomAtelier} signature={signature} />,
    style: <EditeurStyleWidget config={config} onChange={modifier} stylePage={stylePage} />,
    code: (
      <CodeWidget
        origine={origine}
        cle={cle}
        config={config}
        nonEnregistre={modifie}
        suivi={widget.suivi}
        onNouvelleCle={changerCle}
        changementCle={enCours === "cle"}
      />
    ),
  };

  return (
    <main className="px-4 py-6 sm:px-6 lg:flex lg:h-dvh lg:flex-col lg:overflow-hidden lg:py-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-title-1 text-ink">Widget de réservation</h1>
            <Badge ton={widget.actif ? "sauge" : "contour"}>{widget.actif ? "Réservation ouverte" : "Réservation fermée"}</Badge>
          </div>
          <p className="mt-1 text-small text-ink-muted">Vos clients réservent directement depuis votre site, avec vos prestations et vos disponibilités.</p>
        </div>
        <a href={adresseWidget(origine, cle)} target="_blank" rel="noopener" className={cx(boutonSecondaire, "h-10 text-small no-underline")}>
          Ouvrir le widget
        </a>
      </header>

      <div className="mt-5 lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[420px_minmax(0,1fr)] lg:gap-6">
        <section aria-label="Réglages du widget" className="flex min-h-0 flex-col rounded-lg border border-line bg-raised">
          {signatureSeulement.length > 0 && (
            <div className="m-3 mb-0 rounded-md bg-prune-soft p-4">
              <p className="font-semibold text-prune">Style Signature en aperçu</p>
              <p className="mt-0.5 text-small text-ink">
                Avec votre formule, votre site affiche le style Prestia, avec votre couleur, votre largeur et votre cadre. Le reste ({signatureSeulement.join(", ")}) s'appliquera avec Signature.
              </p>
              <Link to="/espace/abonnement" className="mt-2 inline-block text-small font-semibold text-prune underline-offset-2 hover:underline">
                Voir les formules et les prix
              </Link>
            </div>
          )}

          <div role="tablist" aria-label="Réglages" className="m-3 grid grid-cols-4 rounded-full bg-nude p-1">
            {(Object.entries(ONGLETS) as Array<[Onglet, string]>).map(([valeur, libelle]) => (
              <button
                key={valeur}
                type="button"
                role="tab"
                aria-selected={onglet === valeur}
                onClick={() => setOnglet(valeur)}
                className={cx("h-9 rounded-full px-1 text-small transition-colors", onglet === valeur ? "bg-raised font-semibold text-ink shadow-card" : "text-ink-muted hover:text-ink")}
              >
                {libelle}
              </button>
            ))}
          </div>

          <div role="tabpanel" aria-label={ONGLETS[onglet]} className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-1">
            {editeurs[onglet]}
            {onglet !== "code" && (
              <details className="mt-8 rounded-md border border-line">
                <summary className="cursor-pointer px-4 py-3 text-small font-semibold text-ink">Autres actions</summary>
                <div className="grid gap-2 border-t border-line p-3">
                  {modifie && (
                    <button
                      type="button"
                      className={cx(boutonSecondaire, "h-10 justify-start text-small")}
                      onClick={() => {
                        setConfig(widget.config);
                        setActif(widget.actif);
                        setDomaines(texteDomaines(widget.domaines));
                        setAnnonce(null);
                      }}
                    >
                      Annuler les modifications
                    </button>
                  )}
                  <button type="button" className={cx(boutonSecondaire, "h-10 justify-start text-small")} onClick={() => modifier(configWidgetParDefaut(page.teinte))}>
                    Revenir aux réglages d'origine
                  </button>
                </div>
              </details>
            )}
          </div>

          <div className="sticky bottom-0 flex flex-wrap items-center gap-3 rounded-b-lg border-t border-line bg-raised px-4 py-3">
            <p
              className={cx("min-w-0 flex-1 text-small", annonce ? (annonce.ton === "erreur" ? "text-alerte" : "font-semibold text-sauge") : modifie ? "text-ink" : "text-ink-muted")}
              aria-live="polite"
            >
              {annonce?.texte ?? libelleStatut}
            </p>
            <button type="button" className={cx(boutonSecondaire, "h-10 text-small lg:hidden")} onClick={() => setApercuMobile(true)}>
              Aperçu
            </button>
            <Button type="button" onClick={enregistrer} disabled={enCours !== null || !modifie}>
              {enCours === "enregistrement" ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </div>
        </section>

        <section aria-label="Aperçu" className="hidden min-h-0 lg:flex lg:flex-col">
          <ApercuWidget config={config} slug={page.slug} appareil={appareil} onAppareil={setAppareil} />
        </section>
      </div>

      {apercuMobile && (
        <div role="dialog" aria-label="Aperçu du widget" className="fixed inset-0 z-50 flex flex-col bg-surface p-3 lg:hidden">
          <div className="flex items-center justify-between pb-2">
            <p className="font-semibold text-ink">Aperçu</p>
            <button type="button" className={cx(boutonSecondaire, "h-9 text-small")} onClick={() => setApercuMobile(false)}>
              Fermer
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <ApercuWidget config={config} slug={page.slug} appareil="telephone" onAppareil={() => {}} pleinEcran />
          </div>
        </div>
      )}
    </main>
  );
}
