import { cn } from "@/lib/cn";

export type Variant = "primary" | "secondary" | "ghost" | "danger";
export type Size = "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-md font-semibold transition-colors no-underline disabled:cursor-not-allowed disabled:opacity-50";

const variants: Record<Variant, string> = {
  primary: "bg-prune text-on-prune hover:bg-prune-hover",
  secondary: "bg-raised text-ink border border-line hover:bg-nude",
  ghost: "text-ink hover:bg-nude",
  danger: "text-alerte hover:bg-nude",
};

const sizes: Record<Size, string> = {
  md: "h-11 px-4",
  lg: "h-12 px-6",
};

export function buttonClasses(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}
