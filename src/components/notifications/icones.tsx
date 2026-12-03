import { Icone, cx } from "@/components/espace/EspaceUI";
import { IconeType } from "@/components/fidelite/RecompensePanneau";
import { IconeMessage } from "@/components/messagerie/outils";
import type { CategorieNotification } from "@/lib/notificationsService";

const STYLES: Record<CategorieNotification, string> = {
  agenda: "bg-prune-soft text-prune",
  changement: "bg-alerte/10 text-alerte",
  message: "bg-[#E9F0EC] text-sauge",
  fidelite: "bg-[#FBE3DD] text-ink",
};

/** Pictogramme de catégorie dans une capsule (forme signature). */
export function IconeCategorie({ categorie, petite }: { categorie: CategorieNotification; petite?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex flex-none items-center justify-center rounded-t-full",
        petite ? "h-9 w-7 rounded-b-[6px]" : "h-10 w-8 rounded-b-[7px]",
        STYLES[categorie],
      )}
    >
      {categorie === "message" ? (
        <IconeMessage taille={16} />
      ) : categorie === "fidelite" ? (
        <IconeType type="cadeau" taille={16} />
      ) : (
        <Icone taille={16}>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M8 3v4M16 3v4M3 10h18" />
          {categorie === "changement" ? <path d="m9.5 13.5 5 5M14.5 13.5l-5 5" /> : <path d="m9 15.5 2 2 4-4" />}
        </Icone>
      )}
    </span>
  );
}

export const IconeReglages = () => (
  <Icone taille={18}>
    <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
    <circle cx="16" cy="7" r="2" />
    <circle cx="10" cy="17" r="2" />
  </Icone>
);
