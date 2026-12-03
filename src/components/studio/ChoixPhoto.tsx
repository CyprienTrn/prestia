import { useEffect, useMemo, useRef, useState } from "react";
import { boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { formatDate } from "@/lib/affichage";
import type { ClienteStudio, PhotoStudio } from "@/lib/studioService";

export type PhotoChoisie = { source: string; photo: PhotoStudio | null };

type Onglet = "clientes" | "toutes";

/**
 * Choix d'une photo : celles des poses (rangées par cliente), tout le portfolio, ou une photo de l'appareil.
 * Une photo de l'appareil reste sur l'appareil : elle sert au visuel, sans être envoyée.
 */
export function ChoixPhoto({
  photos,
  clientes,
  onChoisir,
  onFermer,
  titre = "Choisir une photo",
}: {
  photos: PhotoStudio[];
  clientes: ClienteStudio[];
  onChoisir: (choix: PhotoChoisie) => void;
  onFermer: () => void;
  titre?: string;
}) {
  const avecCliente = photos.filter((p) => p.clienteId);
  const [onglet, setOnglet] = useState<Onglet>(avecCliente.length ? "clientes" : "toutes");
  const [recherche, setRecherche] = useState("");
  const champ = useRef<HTMLInputElement>(null);
  const fermer = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    fermer.current?.focus();
    const echap = (e: KeyboardEvent) => e.key === "Escape" && onFermer();
    window.addEventListener("keydown", echap);
    return () => window.removeEventListener("keydown", echap);
  }, [onFermer]);

  const groupes = useMemo(() => {
    const nomDe = new Map(clientes.map((c) => [c.id, c.nom]));
    const parCliente = new Map<string, PhotoStudio[]>();
    for (const p of avecCliente) parCliente.set(p.clienteId!, [...(parCliente.get(p.clienteId!) ?? []), p]);
    const filtre = recherche.trim().toLowerCase();
    return [...parCliente.entries()]
      .map(([id, liste]) => ({ id, nom: nomDe.get(id) ?? "Cliente", photos: liste }))
      .filter((g) => !filtre || g.nom.toLowerCase().includes(filtre))
      .sort((a, b) => (b.photos[0]?.creeLe ?? "").localeCompare(a.photos[0]?.creeLe ?? ""));
  }, [avecCliente, clientes, recherche]);

  const depuisAppareil = (fichier: File | undefined) => {
    if (!fichier || !fichier.type.startsWith("image/")) return;
    onChoisir({ source: URL.createObjectURL(fichier), photo: null });
  };

  const grille = (liste: PhotoStudio[]) => (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {liste.map((p) => (
        <li key={p.id}>
          <button
            type="button"
            onClick={() => onChoisir({ source: p.url, photo: p })}
            className="group block aspect-square w-full overflow-hidden rounded-md bg-nude focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
            aria-label={`${p.legende || "Photo"} du ${formatDate(p.creeLe)}`}
          >
            <img src={p.vignette} alt="" loading="lazy" className="h-full w-full object-cover transition-transform group-hover:scale-105" />
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div role="dialog" aria-modal="true" aria-label={titre} className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(42,26,36,0.45)] sm:items-center sm:p-6" onClick={(e) => e.target === e.currentTarget && onFermer()}>
      <div className="flex max-h-[88dvh] w-full max-w-[720px] flex-col rounded-t-lg bg-raised shadow-card sm:rounded-lg">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="font-display text-title-2 text-ink">{titre}</h2>
          <button ref={fermer} type="button" onClick={onFermer} className={cx(boutonSecondaire, "h-9 px-3 text-small")}>
            Fermer
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
          <div role="tablist" aria-label="Photos" className="inline-flex rounded-full bg-nude p-1">
            {(
              [
                ["clientes", "Par cliente"],
                ["toutes", "Toutes vos photos"],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={onglet === v}
                onClick={() => setOnglet(v)}
                className={cx("h-8 rounded-full px-3.5 text-small", onglet === v ? "bg-raised font-semibold text-ink shadow-card" : "text-ink-muted hover:text-ink")}
              >
                {l}
              </button>
            ))}
          </div>
          <button type="button" className={cx(boutonSecondaire, "h-10 text-small")} onClick={() => champ.current?.click()}>
            Depuis votre appareil
          </button>
          <input ref={champ} type="file" accept="image/*" className="sr-only" aria-label="Photo depuis votre appareil" onChange={(e) => depuisAppareil(e.target.files?.[0])} />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {onglet === "clientes" ? (
            <>
              {avecCliente.length > 0 && (
                <input
                  type="search"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder="Rechercher une cliente"
                  aria-label="Rechercher une cliente"
                  className="mb-4 h-11 w-full rounded-full border border-line bg-raised px-4 text-ink placeholder:text-ink-muted focus:border-prune focus:outline-none"
                />
              )}
              {groupes.length === 0 ? (
                <p className="rounded-md bg-surface p-4 text-small text-ink-muted">
                  {avecCliente.length === 0
                    ? "Aucune photo rattachée à une fiche cliente pour le moment. Ajoutez-les depuis la fiche de votre cliente (Fiche technique), ou choisissez une photo de l'appareil."
                    : "Aucune cliente ne correspond."}
                </p>
              ) : (
                <div className="grid gap-5">
                  {groupes.map((g) => (
                    <section key={g.id} aria-label={g.nom}>
                      <h3 className="mb-2 text-small font-semibold text-ink">{g.nom}</h3>
                      {grille(g.photos)}
                    </section>
                  ))}
                </div>
              )}
            </>
          ) : photos.length === 0 ? (
            <p className="rounded-md bg-surface p-4 text-small text-ink-muted">Aucune photo dans votre portfolio pour le moment. Choisissez une photo de l'appareil.</p>
          ) : (
            grille(photos)
          )}
        </div>
      </div>
    </div>
  );
}
