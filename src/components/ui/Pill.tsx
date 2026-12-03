import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

type PillProps = ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean };

/** Filtre / onglet en forme de pastille. */
export function Pill({ active = false, className, type = "button", ...rest }: PillProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={cn(
        "inline-flex h-10 items-center rounded-full px-4 text-small transition-colors",
        active ? "bg-ink font-semibold text-white" : "border border-line bg-raised text-ink hover:bg-nude",
        className,
      )}
      {...rest}
    />
  );
}

/** Badge statique (non cliquable). */
export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "sauge" | "corail" | "prune";
  className?: string;
}) {
  const tones = {
    neutral: "border border-line bg-raised text-ink",
    sauge: "border border-line bg-raised text-sauge",
    corail: "bg-corail text-ink",
    prune: "bg-prune-soft text-prune",
  };
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-label", tones[tone], className)}>
      {children}
    </span>
  );
}
