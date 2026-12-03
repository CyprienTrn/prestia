import { cx } from "@/components/espace/EspaceUI";
import { useNonLus } from "@/hooks/useMessagerie";
import type { RoleMessagerie } from "@/lib/messagerieService";

/** Compteur de messages non lus, mis à jour en direct. N'affiche rien quand tout est lu. */
export function PastilleNonLus({ role, className }: { role?: RoleMessagerie; className?: string }) {
  const nonLus = useNonLus(role);
  if (!nonLus) return null;
  return (
    <span
      className={cx(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-prune px-1.5 text-[11px] font-semibold tabular-nums leading-none text-on-prune",
        className,
      )}
    >
      {nonLus > 99 ? "99+" : nonLus}
      <span className="sr-only"> message{nonLus > 1 ? "s" : ""} non lu{nonLus > 1 ? "s" : ""}</span>
    </span>
  );
}
