import type { ReactNode } from "react";
import { Link } from "react-router";
import { AsideDecor, AsideFeatures, type AsideFeature } from "./AuthAside";

type AuthLayoutProps = {
  /** Accroche du panneau prune (AsideIntro). */
  intro: ReactNode;
  /** Carte principale de l'aperçu (toujours visible en lg). */
  preview: ReactNode;
  /** Carte flottante secondaire (visible à partir de xl). */
  previewSecondary?: ReactNode;
  features: AsideFeature[];
  /** Lien de bascule en haut à droite. */
  switchPrompt: string;
  switchLabel: string;
  switchTo: string;
  children: ReactNode;
};

/**
 * Mise en page commune connexion / inscription.
 * - lg et + : panneau prune éditorial (sticky) à gauche, formulaire à droite.
 * - < lg : bandeau prune (marque, accroche) puis le formulaire sur une feuille arrondie, comme l'app mobile.
 */
export function AuthLayout({
  intro,
  preview,
  previewSecondary,
  features,
  switchPrompt,
  switchLabel,
  switchTo,
  children,
}: AuthLayoutProps) {
  return (
    <div className="min-h-dvh bg-surface lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* ---------- Panneau éditorial ---------- */}
      <aside className="relative hidden overflow-hidden bg-prune text-on-prune lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <AsideDecor />

        <div className="relative z-10 flex h-full flex-col p-12 xl:p-16">
          <Link
            to="/"
            className="inline-flex items-center gap-2 self-start font-display text-title-3 font-semibold text-on-prune no-underline"
          >
            Prestia
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-on-prune" />
          </Link>

          <div className="my-auto py-10">
            {intro}

            {/* Aperçu masqué sur les écrans peu hauts pour éviter de couper le contenu */}
            <div
              aria-hidden
              className="relative mt-12 h-72 [@media(max-height:820px)]:hidden"
            >
              <div className="absolute left-0 top-0 w-72 -rotate-2">
                {preview}
              </div>
              {previewSecondary && (
                <div className="absolute left-56 top-32 hidden w-64 rotate-[3deg] xl:block">
                  {previewSecondary}
                </div>
              )}
            </div>
          </div>

          <AsideFeatures items={features} />
        </div>
      </aside>

      {/* ---------- Colonne formulaire ----------
          < lg : comme l'app mobile, un bandeau prune (marque, accroche) et le formulaire sur une
          feuille arrondie qui le recouvre. lg et + : simple en-tête, le panneau prune est à gauche. */}
      <main className="flex min-h-dvh flex-col lg:px-12 xl:px-20">
        <div className="relative overflow-hidden bg-prune px-5 pb-14 text-on-prune sm:px-8 sm:pb-16 lg:overflow-visible lg:bg-transparent lg:p-0 lg:text-ink">
          <div className="lg:hidden">
            <AsideDecor />
          </div>

          <div className="relative mx-auto w-full max-w-md lg:max-w-none">
            <header className="flex items-center gap-4 pt-5 lg:py-6">
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 font-display text-title-3 font-semibold text-on-prune no-underline lg:hidden"
              >
                Prestia
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-on-prune" />
              </Link>
              <p className="ml-auto flex items-center gap-2 text-small">
                <span className="hidden text-on-prune/75 sm:inline lg:text-ink-muted">
                  {switchPrompt}
                </span>
                <Link
                  to={switchTo}
                  className="inline-flex h-9 items-center rounded-full border border-on-prune/35 px-4 font-semibold text-on-prune no-underline transition-colors hover:bg-on-prune/10 lg:h-auto lg:border-0 lg:px-0 lg:text-prune lg:hover:bg-transparent lg:hover:underline"
                >
                  {switchLabel}
                </Link>
              </p>
            </header>

            <div className="mt-9 lg:hidden">{intro}</div>
          </div>
        </div>

        <div className="relative -mt-7 flex flex-1 justify-center rounded-t-[28px] bg-surface px-5 pb-10 pt-8 sm:px-8 lg:mt-0 lg:items-center lg:rounded-none lg:p-0 lg:py-12">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </main>
    </div>
  );
}

/** Bandeau d'erreur partagé. */
export function AuthAlert({
  tone = "error",
  children,
}: {
  tone?: "error" | "success";
  children: ReactNode;
}) {
  const isError = tone === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      className={
        isError
          ? "mb-6 flex gap-3 rounded-md border border-alerte/20 bg-alerte/5 p-3 text-sm text-alerte"
          : "mb-6 flex gap-3 rounded-md border border-prune/20 bg-prune/5 p-3 text-sm text-ink"
      }
    >
      <span
        aria-hidden
        className={
          isError
            ? "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-alerte"
            : "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-prune"
        }
      />
      <span>{children}</span>
    </div>
  );
}
