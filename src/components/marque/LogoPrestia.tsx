import type { ImgHTMLAttributes } from "react";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "alt"> & {
  ton?: "auto" | "encre" | "blanc";
  titre?: string | null;
};

/** Logo vectoriel officiel Prestia issu du fichier public partagé. */
export function LogoPrestia({
  titre = "Prestia",
  className,
  ...props
}: Props) {
  return (
    <img
      src="/logo/logo-prestia.svg"
      alt={titre ?? ""}
      aria-hidden={titre ? undefined : true}
      className={className}
      {...props}
    />
  );
}
