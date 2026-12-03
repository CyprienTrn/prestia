import type { ReactNode } from "react";
import { Link } from "react-router";
import { AsideDecor } from "@/components/auth/AuthAside";

type StatusLayoutProps = {
  /** Composition visuelle affichée dans le panneau prune. */
  visual: ReactNode;
  /** Ligne discrète en bas du panneau (desktop uniquement). */
  footnote?: ReactNode;
  children: ReactNode;
};

/**
 * Mise en page des pages d'état (404, accès réservé…).
 * Même grammaire que AuthLayout :
 * - lg et + : panneau prune sticky à gauche, contenu à droite.
 * - < lg : le panneau devient un bandeau en haut (le visuel porte le message).
 */
export function StatusLayout({ visual, footnote, children }: StatusLayoutProps) {
  return (
    <div className="min-h-dvh bg-surface lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* ---------- Panneau visuel ---------- */}
      <aside className="relative overflow-hidden bg-prune text-on-prune lg:sticky lg:top-0 lg:h-dvh">
        <AsideDecor />

        <div className="relative z-10 flex h-full flex-col px-5 pb-10 pt-6 sm:px-8 lg:p-12 xl:p-16">
          <Link
            to="/"
            className="inline-flex items-center gap-2 self-start font-display text-title-3 font-semibold text-on-prune no-underline"
          >
            Prestia
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-on-prune" />
          </Link>

          <div className="flex flex-1 items-center justify-center pt-8 lg:pt-0">
            {visual}
          </div>

          {footnote && (
            <p className="hidden border-t border-on-prune/15 pt-6 text-xs text-on-prune/70 lg:block">
              {footnote}
            </p>
          )}
        </div>
      </aside>

      {/* ---------- Contenu ---------- */}
      <main className="flex px-5 py-12 sm:px-8 lg:min-h-dvh lg:items-center lg:px-12 lg:py-16 xl:px-20">
        <div className="mx-auto w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}

/** Liste numérotée « 01 / 02 / 03 », version claire (sur fond surface). */
export function StatusSteps({
  title,
  items,
}: {
  title: string;
  items: string[];
}) {
  return (
    <div className="mt-10 border-t border-line pt-6">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ink-muted">
        {title}
      </p>
      <ol className="mt-4 space-y-3">
        {items.map((item, i) => (
          <li key={item} className="flex gap-4 text-small text-ink">
            <span className="w-6 shrink-0 font-display tabular-nums text-prune">
              {String(i + 1).padStart(2, "0")}
            </span>
            <span className="text-ink-muted">{item}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
