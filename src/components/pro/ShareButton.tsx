import { useState } from "react";
import { IconButton } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

/** Partage natif sur mobile, copie du lien sinon. */
export function ShareButton({ titre }: { titre: string }) {
  const [copie, setCopie] = useState(false);

  async function partager() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: titre, url });
      } catch {
        /* partage annulé */
      }
      return;
    }
    await navigator.clipboard?.writeText(url);
    setCopie(true);
    setTimeout(() => setCopie(false), 2000);
  }

  return (
    <div className="relative">
      <IconButton label="Partager la page" onClick={partager} className="border-transparent">
        <Icon name="share" />
      </IconButton>
      <span role="status" className="absolute right-0 top-12 whitespace-nowrap text-small text-ink">
        {copie ? "Lien copié" : ""}
      </span>
    </div>
  );
}
