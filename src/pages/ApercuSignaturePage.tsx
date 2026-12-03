import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { MESSAGE_CIBLE, MESSAGE_CONFIG, MESSAGE_PRET } from "@/components/signature/ApercuCadre";
import { useAuth } from "@/hooks/useAuth";
import { useRolePro } from "@/hooks/useRolePro";
import { getPagePublique } from "@/lib/pagePubliqueService";
import { lireConfig, type ConfigSignature } from "@/lib/pageSignature";
import { getPageSignature } from "@/lib/pageSignatureService";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { ContenuPagePublique } from "@/pages/public/PagePublique";

/** Fait défiler l'aperçu jusqu'à la grille de réservation visible (panneau ou section), une fois la page rendue. */
function montrerGrille() {
  window.setTimeout(() => {
    const cadres = Array.from(document.querySelectorAll<HTMLElement>("[data-grille-cadre]"));
    const visible = cadres.find((el) => el.getClientRects().length > 0);
    visible?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, 180);
}

/** Photos citées par la configuration (en-tête, « À propos », galeries). */
export function photosCitees(config: ConfigSignature): string[] {
  const ids = config.entete.photoId ? [config.entete.photoId] : [];
  for (const s of config.sections) {
    if (s.type === "apropos" && s.photoId) ids.push(s.photoId);
    if (s.type === "galerie") ids.push(...s.photos);
  }
  return ids;
}

/**
 * Page affichée dans le cadre d'aperçu de l'éditeur (route /apercu-signature).
 * Rendu identique à la page publique, avec la configuration reçue de l'éditeur à chaque modification.
 * Les liens qui quitteraient la page sont neutralisés : l'aperçu reste un aperçu.
 */
export function ApercuSignaturePage() {
  const { user, loading } = useAuth();
  const { estPro, pret } = useRolePro();
  const pro = useQuery({ queryKey: ["my-pro", user?.id], queryFn: getOrCreateMyPro, enabled: !!user && pret && estPro });
  const slug = (pro.data as { slug?: string } | undefined)?.slug;
  const page = useQuery({
    queryKey: ["page-publique", slug?.toLowerCase()],
    queryFn: () => getPagePublique(slug!),
    enabled: !!slug,
  });
  const etat = useQuery({
    queryKey: ["page-signature-edition", pro.data?.id],
    queryFn: () => getPageSignature(pro.data!.id, page.data!),
    enabled: !!pro.data && !!page.data,
  });
  const [config, setConfig] = useState<ConfigSignature | null>(null);
  // Une photo ajoutée depuis l'éditeur n'est pas encore dans les données de l'aperçu : on les recharge.
  const recharger = useRef(page.refetch);
  recharger.current = page.refetch;

  useEffect(() => {
    if (!page.data) return;
    const contexte = page.data;
    const recevoir = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const message = event.data as { type?: string; config?: unknown } | null;
      if (message?.type === MESSAGE_CONFIG) {
        const recue = lireConfig(message.config, contexte);
        setConfig(recue);
        const connues = new Set(contexte.realisations.map((r) => r.id));
        if (photosCitees(recue).some((id) => !connues.has(id))) void recharger.current();
      }
      if (message?.type === MESSAGE_CIBLE && (message as { cible?: unknown }).cible === "grille") montrerGrille();
    };
    window.addEventListener("message", recevoir);
    window.parent?.postMessage({ type: MESSAGE_PRET }, window.location.origin);
    return () => window.removeEventListener("message", recevoir);
  }, [page.data]);

  // Pas de navigation depuis l'aperçu (sauf les ancres internes à la page).
  function bloquerLiens(event: MouseEvent<HTMLDivElement>) {
    const lien = (event.target as Element).closest("a[href]");
    if (lien && !lien.getAttribute("href")?.startsWith("#")) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  if (loading || !pret) return null;
  if (!user || !estPro) {
    return <p className="p-6 text-center text-small text-ink-muted">L'aperçu est réservé aux comptes professionnels.</p>;
  }
  if (!page.data || !etat.data) {
    return (
      <p role="status" className="p-6 text-center text-small text-ink-muted">
        Chargement de l'aperçu…
      </p>
    );
  }

  return (
    <div onClickCapture={bloquerLiens}>
      <ContenuPagePublique page={page.data} signature={config ?? etat.data.brouillon} />
    </div>
  );
}
