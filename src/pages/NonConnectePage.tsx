import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ButtonLink } from "@/components/ui/Button";
import { useTitle } from "@/hooks/useTitle";
import { AgendaPreview, NoticePreview } from "@/components/auth/AuthAside";
import { StatusLayout } from "@/components/layout/StatusLayout";

const REDIRECT_DELAY = 5; // secondes

/**
 * Page affichée quand l'utilisateur tente d'accéder à une zone protégée
 * sans être connecté. Elle invite à se connecter ou à rejoindre la
 * marketplace publique.
 *
 * Redirection automatique vers la marketplace après REDIRECT_DELAY secondes,
 * annulable (« Rester ici ») pour laisser le temps de lire.
 */
export function NonConnectePage() {
  useTitle("Accès réservé");
  const navigate = useNavigate();
  const [seconds, setSeconds] = useState(REDIRECT_DELAY);
  const [cancelled, setCancelled] = useState(false);
  const [barStarted, setBarStarted] = useState(false);

  // Compte à rebours
  useEffect(() => {
    if (cancelled) return;
    if (seconds <= 0) {
      navigate("/", { replace: true });
      return;
    }
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds, cancelled, navigate]);

  // Lance la barre après le premier rendu pour que la transition parte de 0 %
  useEffect(() => {
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setBarStarted(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, []);

  return (
    <StatusLayout
      visual={<LockedVisual />}
      footnote="La marketplace reste accessible sans compte : profils, prestations, tarifs et disponibilités."
    >
      <p className="text-label font-semibold uppercase tracking-[0.2em] text-prune">
        Connexion requise
      </p>
      <h1 className="mt-3 font-display text-title-1 text-ink">Accès réservé</h1>
      <p className="mt-4 text-body-lg leading-relaxed text-ink-muted">
        Cette page est réservée aux utilisateurs connectés. Vous pouvez
        continuer à parcourir la marketplace sans compte, ou vous connecter
        pour accéder à votre espace.
      </p>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <ButtonLink to="/login" variant="primary" size="lg" className="sm:flex-1">
          Se connecter
        </ButtonLink>
        <ButtonLink to="/" variant="secondary" size="lg" className="sm:flex-1">
          Aller sur la marketplace
        </ButtonLink>
      </div>

      <p className="mt-5 text-small text-ink-muted">
        Pas encore de compte ?{" "}
        <Link to="/register" className="font-semibold text-prune hover:underline">
          Créer un compte
        </Link>
      </p>

      {/* ---------- Redirection automatique ---------- */}
      <div className="mt-10 rounded-lg border border-line bg-raised p-4">
        {cancelled ? (
          <p className="text-small text-ink-muted" role="status">
            Redirection annulée, vous pouvez rester sur cette page.
          </p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-4">
              <p className="text-small text-ink-muted">
                Redirection vers la marketplace dans{" "}
                <span className="font-semibold tabular-nums text-ink">
                  {seconds} s
                </span>
              </p>
              <button
                type="button"
                onClick={() => setCancelled(true)}
                className="shrink-0 rounded-sm text-small font-semibold text-prune hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2 focus-visible:ring-offset-raised"
              >
                Rester ici
              </button>
            </div>
            <div aria-hidden className="mt-3 h-1 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-prune transition-[width] ease-linear motion-reduce:transition-none"
                style={{
                  width: barStarted ? "100%" : "0%",
                  transitionDuration: `${REDIRECT_DELAY}s`,
                }}
              />
            </div>
          </>
        )}
      </div>
    </StatusLayout>
  );
}

/* ------------------------------------------------------------------ */
/*  Visuel : l'espace flouté derrière un badge « réservé »             */
/* ------------------------------------------------------------------ */

function LockedVisual() {
  return (
    <div aria-hidden className="relative w-64 sm:w-72">
      <div className="-rotate-2 select-none opacity-90 blur-[3px]">
        <AgendaPreview />
      </div>

      <div className="absolute inset-0 grid place-items-center">
        <div className="flex items-center gap-2.5 rounded-full border border-line bg-raised py-2 pl-2 pr-4 text-sm font-semibold text-ink shadow-xl shadow-black/25">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-prune text-on-prune">
            <LockIcon />
          </span>
          Espace réservé
        </div>
      </div>

      <div className="absolute -bottom-14 -right-24 hidden w-60 rotate-[3deg] xl:block">
        <NoticePreview
          title="Connexion requise"
          lines={["Agenda, fiches clients, réglages"]}
          icon={<LockIcon />}
        />
      </div>
    </div>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4" aria-hidden>
      <rect x="4.5" y="9" width="11" height="8" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M7 9V6.5a3 3 0 016 0V9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
