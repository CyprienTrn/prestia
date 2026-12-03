import { useLocation, useNavigate } from "react-router";
import { Button, ButtonLink } from "@/components/ui/Button";
import { useTitle } from "@/hooks/useTitle";
import { NoticePreview } from "@/components/auth/AuthAside";
import { StatusLayout, StatusSteps } from "@/components/layout/StatusLayout";

export function NotFoundPage() {
  useTitle("Page introuvable");
  const navigate = useNavigate();
  const location = useLocation();

  // "default" = première page de la session : pas d'historique interne où revenir
  const canGoBack = location.key !== "default";

  return (
    <StatusLayout
      visual={<NotFoundVisual />}
      footnote="Les professionnels peuvent renommer leur page : l'ancien lien ne fonctionne alors plus."
    >
      <p className="text-label font-semibold uppercase tracking-[0.2em] text-prune">
        Erreur 404
      </p>
      <h1 className="mt-3 font-display text-title-1 text-ink">
        Cette page n&apos;existe pas
      </h1>
      <p className="mt-4 text-ink-muted">
        Le lien est peut-être ancien, ou le professionnel a changé
        l&apos;adresse de sa page.
      </p>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <ButtonLink to="/" variant="primary" size="lg" className="sm:flex-1">
          Retour à la recherche
        </ButtonLink>
        {canGoBack && (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="sm:flex-1"
            onClick={() => navigate(-1)}
          >
            Page précédente
          </Button>
        )}
      </div>

      <StatusSteps
        title="Quelques pistes"
        items={[
          "Vérifiez l'orthographe de l'adresse dans la barre du navigateur.",
          "Cherchez le professionnel par son nom ou sa ville.",
          "Demandez-lui le lien actuel de sa page.",
        ]}
      />
    </StatusLayout>
  );
}

/* ------------------------------------------------------------------ */
/*  Visuel : « 4 [amande] 4 »                                          */
/* ------------------------------------------------------------------ */

function NotFoundVisual() {
  return (
    <div className="relative">
      {/* Tailles en em : l'amande suit la taille du chiffre */}
      <p
        aria-hidden
        className="flex items-center gap-[0.08em] font-display text-[6.5rem] font-semibold leading-none sm:text-[8rem] lg:text-[clamp(9rem,13vw,13rem)]"
      >
        <span>4</span>
        <span className="relative inline-block h-[0.82em] w-[0.56em] rotate-[18deg] rounded-[50%] border-[0.07em] border-on-prune">
          {/* reflet de vernis */}
          <span className="absolute left-[22%] top-[16%] h-[28%] w-[16%] -rotate-[8deg] rounded-full bg-on-prune/40" />
        </span>
        <span>4</span>
      </p>

      <div
        aria-hidden
        className="absolute -bottom-10 -right-6 hidden w-60 rotate-[3deg] lg:block xl:-right-16"
      >
        <NoticePreview
          title="Adresse introuvable"
          lines={["Aucune page à cette adresse"]}
          icon={<XIcon />}
        />
      </div>
    </div>
  );
}

function XIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4" aria-hidden>
      <path
        d="M6 6l8 8M14 6l-8 8"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
