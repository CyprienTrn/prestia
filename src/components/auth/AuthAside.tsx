import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/* ------------------------------------------------------------------ */
/*  Décor du panneau prune                                             */
/* ------------------------------------------------------------------ */

/** Formes en amande (clin d'œil à l'ongle) + trame de points. Purement décoratif. */
export function AsideDecor() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute -right-28 -top-36 h-[36rem] w-[23rem] rotate-[18deg] rounded-[50%] border border-on-prune/15" />
      <div className="absolute -right-12 -top-20 h-[27rem] w-[17rem] rotate-[18deg] rounded-[50%] border border-on-prune/10" />
      <div className="absolute -right-2 top-0 h-[18rem] w-[11rem] rotate-[18deg] rounded-[50%] bg-on-prune/5" />
      <div className="absolute -bottom-48 -left-32 h-[32rem] w-[32rem] rounded-full bg-on-prune/5" />
      <div className="absolute bottom-36 right-12 h-28 w-44 opacity-25 [background-image:radial-gradient(currentColor_1px,transparent_1px)] [background-size:14px_14px]" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Blocs de texte                                                     */
/* ------------------------------------------------------------------ */

type AsideIntroProps = {
  eyebrow: string;
  title: ReactNode;
  text: string;
};

export function AsideIntro({ eyebrow, title, text }: AsideIntroProps) {
  return (
    <div className="max-w-lg">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-on-prune/70">
        {eyebrow}
      </p>
      {/* <p> et non <h1> : le vrai titre de la page est dans le formulaire (visible aussi sur mobile) */}
      <p className="mt-3 text-balance font-display text-[30px] font-semibold leading-[1.08] sm:text-[38px] lg:mt-4 lg:text-[clamp(2.25rem,3.3vw,3.5rem)] lg:leading-[1.05]">
        {title}
      </p>
      <p className="mt-3 max-w-md text-small text-on-prune/80 sm:text-base lg:mt-5">{text}</p>
    </div>
  );
}

export type AsideFeature = { title: string; text: string };

export function AsideFeatures({ items }: { items: AsideFeature[] }) {
  return (
    <ul className="grid grid-cols-3 gap-6 border-t border-on-prune/15 pt-8">
      {items.map((item, i) => (
        <li key={item.title}>
          <span className="font-display text-sm tabular-nums text-on-prune/60">
            {String(i + 1).padStart(2, "0")}
          </span>
          <p className="mt-2 text-sm font-semibold">{item.title}</p>
          <p className="mt-1 text-xs leading-relaxed text-on-prune/70">
            {item.text}
          </p>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/*  Aperçus d'interface (illustratifs)                                 */
/* ------------------------------------------------------------------ */

const cardBase =
  "rounded-xl border border-line bg-raised text-ink shadow-2xl shadow-black/25";

type Slot =
  | { time: string; name: string; service: string; free?: false; tone: string }
  | { time: string; free: true };

const SLOTS: Slot[] = [
  { time: "09:30", name: "Camille D.", service: "Remplissage gel", tone: "bg-prune" },
  { time: "11:00", name: "Inès R.", service: "Semi-permanent", tone: "bg-prune/50" },
  { time: "14:30", free: true },
  { time: "16:00", name: "Sarah M.", service: "Pose complète", tone: "bg-prune/75" },
];

/** Mini agenda du jour. */
export function AgendaPreview({ className }: { className?: string }) {
  return (
    <div className={cn(cardBase, "p-5", className)}>
      <div className="flex items-baseline justify-between">
        <p className="font-display text-lg font-semibold">Aujourd'hui</p>
        <p className="text-xs text-ink-muted">mar. 24 nov.</p>
      </div>
      <ul className="mt-4 space-y-2.5">
        {SLOTS.map((slot) => (
          <li key={slot.time} className="flex items-center gap-3">
            <span className="w-10 text-xs tabular-nums text-ink-muted">
              {slot.time}
            </span>
            {slot.free ? (
              <span className="flex-1 rounded-md border border-dashed border-line px-3 py-1.5 text-xs text-ink-muted">
                Créneau libre
              </span>
            ) : (
              <>
                <span className={cn("h-8 w-1 shrink-0 rounded-full", slot.tone)} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">
                    {slot.name}
                  </span>
                  <span className="block truncate text-xs text-ink-muted">
                    {slot.service}
                  </span>
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Mini page publique d'un professionnel (nom fictif). */
export function ProfilePreview({ className }: { className?: string }) {
  return (
    <div className={cn(cardBase, "p-5", className)}>
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-full bg-prune/15 font-display font-semibold text-prune">
          AL
        </span>
        <span className="min-w-0">
          <span className="block font-semibold">Atelier Lou</span>
          <span className="block text-xs text-ink-muted">
            Prothésiste ongulaire · Tours
          </span>
        </span>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {["bg-prune", "bg-prune/60", "bg-prune/30"].map((tone) => (
          <div
            key={tone}
            className={cn("grid aspect-[3/4] place-items-center rounded-md", tone)}
          >
            <span className="h-3/5 w-2/5 rounded-[50%] bg-on-prune/25" />
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between rounded-md bg-surface px-3 py-2">
        <span className="text-xs text-ink-muted">Prochaine dispo</span>
        <span className="text-sm font-semibold">jeu. 10:00</span>
      </div>
    </div>
  );
}

/** Petite notification flottante. */
export function NoticePreview({
  title,
  lines,
  icon,
  className,
}: {
  title: string;
  lines: string[];
  /** Icône de la pastille (coche par défaut). */
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(cardBase, "flex items-start gap-3 p-4", className)}>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-prune text-on-prune">
        {icon ?? <CheckIcon />}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        {lines.map((line) => (
          <span key={line} className="block text-xs text-ink-muted">
            {line}
          </span>
        ))}
      </span>
    </div>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4" aria-hidden>
      <path
        d="M5 10.5l3 3 7-7"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
