import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useParams, useSearchParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { WidgetReservation } from "@/components/widget/WidgetReservation";
import type { PagePublique } from "@/lib/pagePubliqueService";
import { detailReservation } from "@/lib/reservation";
import { cleReservation, type DemandeReservation, type RendezVousConfirme } from "@/lib/reservationService";
import {
  CLE_APERCU,
  MESSAGE_APERCU_CONFIG,
  MESSAGE_APERCU_PRET,
  MESSAGE_WIDGET,
  configEnLigne,
  hoteDe,
  lireConfigWidget,
  palette,
  siteAutorise,
  type ConfigWidget,
  type EvenementWidget,
} from "@/lib/widget";
import { cleWidgetPublic, reserverParWidget, widgetPublic } from "@/lib/widgetService";

/**
 * Page affichée dans le cadre (iframe) posé par widget.js sur le site du professionnel : /widget/:clé.
 * Ouverte directement, elle sert aussi de lien de réservation à partager.
 * /widget/apercu : aperçu de l'éditeur (réglages reçus par message, réservation simulée).
 */
export function WidgetPage() {
  const { cle = "" } = useParams();
  return cle === CLE_APERCU ? <Apercu /> : <EnLigne cle={cle} />;
}

/* ------------------------------------------------------------------ */
/* Échanges avec la page d'accueil                                     */
/* ------------------------------------------------------------------ */

const dansUnCadre = () => typeof window !== "undefined" && window.parent !== window;

/** Message au site d'accueil (hauteur, étape, confirmation) ; rien de personnel n'y figure. */
function signaler(evenement: EvenementWidget, cible = "*") {
  if (!dansUnCadre()) return;
  window.parent.postMessage({ type: MESSAGE_WIDGET, ...evenement }, cible);
}

/** Le cadre prend la hauteur du contenu (mode intégré) ; Échap ferme la fenêtre (mode bouton). */
function useCadre(cible = "*") {
  useEffect(() => {
    if (!dansUnCadre()) return;
    signaler({ evenement: "pret" }, cible);
    let precedente = 0;
    const mesurer = () => {
      const hauteur = Math.ceil(document.documentElement.getBoundingClientRect().height);
      if (Math.abs(hauteur - precedente) < 2) return;
      precedente = hauteur;
      signaler({ evenement: "hauteur", hauteur }, cible);
    };
    mesurer();
    const observateur = typeof ResizeObserver !== "undefined" ? new ResizeObserver(mesurer) : null;
    observateur?.observe(document.body);
    const echap = (e: KeyboardEvent) => e.key === "Escape" && signaler({ evenement: "fermer" }, cible);
    window.addEventListener("keydown", echap);
    return () => {
      observateur?.disconnect();
      window.removeEventListener("keydown", echap);
    };
  }, [cible]);
}

/** Fond de la page : celui du widget (transparent pour se fondre dans le site). */
function useFondPage(fond: string | null) {
  useEffect(() => {
    if (!fond) return;
    const elements = [document.documentElement, document.body];
    const avant = elements.map((e) => e.style.background);
    elements.forEach((e) => (e.style.background = fond));
    return () => elements.forEach((e, i) => (e.style.background = avant[i]));
  }, [fond]);
}

function useTitre(titre: string) {
  useEffect(() => {
    document.title = titre;
  }, [titre]);
}

/** Site qui affiche le widget : connu du navigateur, sinon annoncé par widget.js. */
function hoteAccueil(site: string | null): string | null {
  if (!dansUnCadre()) return null;
  const ancetres = (window.location as Location & { ancestorOrigins?: DOMStringList }).ancestorOrigins;
  return hoteDe(ancetres?.[0] ?? null) ?? hoteDe(site) ?? hoteDe(document.referrer);
}

/* ------------------------------------------------------------------ */
/* Widget en ligne                                                     */
/* ------------------------------------------------------------------ */

function EnLigne({ cle }: { cle: string }) {
  const [params] = useSearchParams();
  const site = params.get("site");
  const widget = useQuery({ queryKey: cleWidgetPublic(cle), queryFn: () => widgetPublic(cle), staleTime: 60_000, retry: 1 });
  const config = useMemo(
    () => (widget.data ? configEnLigne(lireConfigWidget(widget.data.reglages), widget.data.signature) : null),
    [widget.data],
  );
  const hote = useMemo(() => hoteAccueil(site), [site]);
  useCadre();
  useFondPage(config ? palette(config.style).fond : null);
  useTitre("Prendre rendez-vous");

  const reserver = useCallback((d: DemandeReservation) => reserverParWidget(cle, hote, d), [cle, hote]);
  const confirme = useCallback(
    (rdv: RendezVousConfirme) =>
      signaler({ evenement: "confirme", rendezVous: { prestation: rdv.prestation, debut: rdv.debut, fin: rdv.fin, prixCentimes: rdv.prixCentimes } }),
    [],
  );
  const etape = useCallback((e: string) => signaler({ evenement: "etape", etape: e }), []);

  if (widget.isLoading) {
    return (
      <p role="status" className="px-4 py-16 text-center text-small text-ink-muted">
        Chargement…
      </p>
    );
  }
  if (widget.isError) {
    return (
      <Message titre="La réservation n'a pas pu se charger">
        Vérifiez votre connexion puis réessayez.
        <button type="button" onClick={() => widget.refetch()} className="mt-3 block font-semibold text-prune underline-offset-2 hover:underline">
          Réessayer
        </button>
      </Message>
    );
  }
  if (!widget.data || !config) {
    return (
      <Message titre="Ce module de réservation n'est plus disponible">
        Le code installé sur ce site n'est plus valable. Si vous êtes le professionnel, copiez le nouveau code depuis votre espace Prestia.
      </Message>
    );
  }
  const lienPage = `/pros/${widget.data.slug}`;
  if (!widget.data.actif) {
    return (
      <Message titre="Réservation en ligne momentanément fermée" lien={lienPage}>
        Vous pouvez retrouver ce professionnel et ses coordonnées sur sa page Prestia.
      </Message>
    );
  }
  if (!siteAutorise(hote, widget.data.domaines)) {
    return (
      <Message titre="Ce module de réservation n'est pas prévu pour ce site" lien={lienPage}>
        Pour réserver, rendez-vous sur la page Prestia de ce professionnel.
      </Message>
    );
  }
  return <WidgetReservation slug={widget.data.slug} config={config} reserver={reserver} onEtape={etape} onConfirme={confirme} />;
}

function Message({ titre, lien, children }: { titre: string; lien?: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-4 py-12 text-center">
      <h1 className="font-display text-title-2 text-ink">{titre}</h1>
      <div className="mt-2 text-small text-ink-muted">{children}</div>
      {lien && (
        <a href={lien} target="_blank" rel="noopener" className="mt-4 inline-flex h-11 items-center rounded-full border border-line bg-raised px-5 font-semibold text-ink no-underline hover:bg-nude">
          Voir la page du professionnel
        </a>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Aperçu de l'éditeur                                                 */
/* ------------------------------------------------------------------ */

function Apercu() {
  const queryClient = useQueryClient();
  const [recu, setRecu] = useState<{ slug: string; config: ConfigWidget } | null>(null);
  const [simulee, setSimulee] = useState(false);
  const origine = window.location.origin;
  useCadre(origine);
  useFondPage(recu ? palette(recu.config.style).fond : null);

  useEffect(() => {
    const ecouter = (event: MessageEvent) => {
      if (event.origin !== origine || event.source !== window.parent) return;
      const d = event.data as { type?: string; slug?: unknown; config?: unknown } | null;
      if (d?.type !== MESSAGE_APERCU_CONFIG || typeof d.slug !== "string") return;
      setRecu({ slug: d.slug, config: lireConfigWidget(d.config) });
    };
    window.addEventListener("message", ecouter);
    if (dansUnCadre()) window.parent.postMessage({ type: MESSAGE_APERCU_PRET }, origine);
    return () => window.removeEventListener("message", ecouter);
  }, [origine]);

  // Aperçu : rien n'est réservé, la confirmation est simulée avec les vrais prix.
  const reserver = useCallback(
    async (d: DemandeReservation): Promise<RendezVousConfirme> => {
      await new Promise((r) => setTimeout(r, 500));
      const page = queryClient.getQueryData<PagePublique | null>(cleReservation(d.slug));
      const prestation = page?.prestations.find((p) => p.id === d.prestationId);
      const detail = prestation ? detailReservation(prestation, d.options) : null;
      setSimulee(true);
      return {
        id: "apercu",
        debut: d.debut.toISOString(),
        fin: new Date(d.debut.getTime() + (detail?.dureeMinutes ?? 60) * 60_000).toISOString(),
        prestation: prestation?.nom ?? "Prestation",
        prixCentimes: detail?.prixCentimes ?? 0,
        prixInitialCentimes: detail?.prixInitialCentimes ?? null,
        promotionMotif: prestation?.promo?.motif ?? null,
        collaborateur: (() => {
          const choisie = page?.equipe?.find((c) => c.id === d.collaborateurId) ?? null;
          return choisie ? { id: choisie.id, prenom: choisie.prenom } : null;
        })(),
      };
    },
    [queryClient],
  );

  if (!recu) return null;
  return (
    <WidgetReservation
      slug={recu.slug}
      config={recu.config}
      reserver={reserver}
      onConfirme={() => setSimulee(true)}
      bandeau={simulee ? "Aperçu : cette réservation n'a pas été enregistrée." : undefined}
    />
  );
}
