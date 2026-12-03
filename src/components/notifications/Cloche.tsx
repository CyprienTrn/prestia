import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { IconeCroix, boutonIconeDiscret, cx } from "@/components/espace/EspaceUI";
import { IconeCategorie, IconeReglages } from "@/components/notifications/icones";
import { ReglagesNotifications } from "@/components/notifications/ReglagesNotifications";
import { useAuth } from "@/hooks/useAuth";
import { cleNotifications, useNotifications } from "@/hooks/useNotifications";
import {
  categorieDe,
  marquerLues,
  masquerNotification,
  quand,
  type Notification,
} from "@/lib/notificationsService";

type Filtre = "toutes" | "non-lues";

/**
 * Cloche de l'en-tête : la pastille ne compte que les notifications importantes non lues.
 * `alignement` : côté où s'ouvre le panneau (à droite dans l'en-tête, à gauche dans la navigation de l'espace).
 */
export function Cloche({ alignement = "droite" }: { alignement?: "droite" | "gauche" }) {
  const { user, profile } = useAuth();
  const estPro = profile?.role === "pro" || user?.user_metadata?.role === "pro";
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { notifications, importantes, nonLues, isLoading, isError, refetch } = useNotifications();
  const [ouvert, setOuvert] = useState(false);
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  const [reglagesOuverts, setReglagesOuverts] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // La cloche se balance quand une notification importante arrive.
  const precedent = useRef(importantes);
  const [secoue, setSecoue] = useState(false);
  useEffect(() => {
    const augmente = importantes > precedent.current;
    precedent.current = importantes;
    if (!augmente) return;
    setSecoue(true);
    const minuteur = setTimeout(() => setSecoue(false), 1000);
    return () => clearTimeout(minuteur);
  }, [importantes]);

  useEffect(() => {
    if (!ouvert) return;
    const dehors = (event: MouseEvent) => !ref.current?.contains(event.target as Node) && setOuvert(false);
    const echap = (event: KeyboardEvent) => event.key === "Escape" && setOuvert(false);
    document.addEventListener("mousedown", dehors);
    document.addEventListener("keydown", echap);
    return () => {
      document.removeEventListener("mousedown", dehors);
      document.removeEventListener("keydown", echap);
    };
  }, [ouvert]);
  useEffect(() => setOuvert(false), [location.pathname]);

  if (!user) return null;

  /* ---------------- Actions (mises à jour locales immédiates) ---------------- */

  const rafraichir = () => void queryClient.invalidateQueries({ queryKey: cleNotifications });
  const majLocale = (maj: (n: Notification) => Notification | null) =>
    queryClient.setQueryData<Notification[]>(cleNotifications, (liste) =>
      liste?.map(maj).filter((n): n is Notification => n !== null),
    );

  function ouvrir(n: Notification) {
    setOuvert(false);
    if (!n.lu) {
      majLocale((x) => (x.id === n.id ? { ...x, lu: true } : x));
      marquerLues([n.id]).catch(rafraichir);
    }
    if (n.lien) navigate(n.lien);
  }

  function toutLire() {
    majLocale((x) => ({ ...x, lu: true }));
    marquerLues().catch(rafraichir);
  }

  function masquer(n: Notification) {
    majLocale((x) => (x.id === n.id ? null : x));
    masquerNotification(n.id).catch(rafraichir);
  }

  const nouvelles = notifications.filter((n) => !n.lu);
  const anciennes = filtre === "toutes" ? notifications.filter((n) => n.lu) : [];
  const libelleBouton = importantes
    ? `Notifications, ${importantes} importante${importantes > 1 ? "s" : ""} non lue${importantes > 1 ? "s" : ""}`
    : "Notifications";

  return (
    <div ref={ref} className="relative">
      <style>{`
        @keyframes cloche-secoue { 0%,100% { transform: rotate(0) } 20% { transform: rotate(14deg) } 40% { transform: rotate(-12deg) } 60% { transform: rotate(8deg) } 80% { transform: rotate(-4deg) } }
        @media (prefers-reduced-motion: reduce) { .cloche-secoue { animation: none !important; } }
      `}</style>
      <button
        type="button"
        aria-label={libelleBouton}
        aria-haspopup="dialog"
        aria-expanded={ouvert}
        onClick={() => setOuvert((o) => !o)}
        className={cx(
          "relative flex size-11 items-center justify-center rounded-full border bg-raised text-ink shadow-card transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
          ouvert ? "border-prune/40 text-prune" : "border-line hover:border-prune/40",
        )}
      >
        <span className={cx("flex origin-top", secoue && "cloche-secoue")} style={secoue ? { animation: "cloche-secoue 0.9s ease-in-out" } : undefined}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
            <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
          </svg>
        </span>
        {importantes > 0 && (
          <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-raised bg-prune px-1 text-[10px] font-semibold leading-none text-on-prune">
            {importantes > 9 ? "9+" : importantes}
          </span>
        )}
      </button>

      {ouvert && (
        <div
          role="dialog"
          aria-label="Notifications"
          className={cx(
            "z-50 flex flex-col overflow-hidden rounded-lg border border-line bg-raised shadow-card",
            "fixed inset-x-3 top-[4.5rem] max-h-[75dvh]",
            "sm:absolute sm:inset-x-auto sm:top-[calc(100%+10px)] sm:max-h-[min(640px,75vh)] sm:w-[400px]",
            alignement === "droite" ? "sm:right-0" : "sm:left-0",
          )}
        >
          <div className="flex items-center justify-between gap-3 border-b border-line py-2.5 pl-4 pr-2">
            <h2 className="font-display text-title-2 text-ink">Notifications</h2>
            <div className="flex items-center gap-1">
              {nonLues > 0 && (
                <button
                  type="button"
                  onClick={toutLire}
                  className="h-9 rounded-full px-3 text-small font-semibold text-prune transition-colors hover:bg-prune-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
                >
                  <span className="sm:hidden">Tout lire</span>
                  <span className="hidden sm:inline">Tout marquer comme lu</span>
                </button>
              )}
              <button
                type="button"
                aria-label="Régler mes notifications"
                title="Régler mes notifications"
                onClick={() => {
                  setOuvert(false);
                  setReglagesOuverts(true);
                }}
                className={cx(boutonIconeDiscret, "h-9 w-9")}
              >
                <IconeReglages />
              </button>
            </div>
          </div>

          <div className="flex gap-2 px-4 pt-3" role="group" aria-label="Filtrer">
            {(
              [
                ["toutes", "Toutes"],
                ["non-lues", nonLues ? `Non lues · ${nonLues}` : "Non lues"],
              ] as const
            ).map(([valeur, libelle]) => (
              <button
                key={valeur}
                type="button"
                aria-pressed={filtre === valeur}
                onClick={() => setFiltre(valeur)}
                className={cx(
                  "h-8 rounded-full border px-3 text-small transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                  filtre === valeur ? "border-prune/40 bg-prune-soft font-semibold text-prune" : "border-line text-ink hover:border-ink-muted",
                )}
              >
                {libelle}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2 pt-1">
            {isLoading ? (
              <p className="px-3 py-8 text-center text-small text-ink-muted" role="status">
                Chargement…
              </p>
            ) : isError ? (
              <div className="px-3 py-8 text-center">
                <p className="text-small text-ink">Les notifications n'ont pas pu être chargées.</p>
                <button type="button" onClick={() => refetch()} className="mt-2 text-small font-semibold text-prune hover:underline">
                  Réessayer
                </button>
              </div>
            ) : nouvelles.length === 0 && anciennes.length === 0 ? (
              <AJour filtre={filtre} />
            ) : (
              <>
                {nouvelles.length > 0 && <Groupe titre="Nouvelles" notifications={nouvelles} onOuvrir={ouvrir} onMasquer={masquer} />}
                {anciennes.length > 0 && <Groupe titre="Déjà lues" notifications={anciennes} onOuvrir={ouvrir} onMasquer={masquer} />}
              </>
            )}
          </div>

          <p className="border-t border-line px-4 py-2.5 text-[12px] text-ink-muted">
            Seules les notifications importantes allument la pastille.{" "}
            <button
              type="button"
              className="font-semibold text-prune hover:underline"
              onClick={() => {
                setOuvert(false);
                setReglagesOuverts(true);
              }}
            >
              Choisir lesquelles
            </button>
          </p>
        </div>
      )}

      {reglagesOuverts && <ReglagesNotifications estPro={estPro} onFermer={() => setReglagesOuverts(false)} />}
    </div>
  );
}

function Groupe({
  titre,
  notifications,
  onOuvrir,
  onMasquer,
}: {
  titre: string;
  notifications: Notification[];
  onOuvrir: (n: Notification) => void;
  onMasquer: (n: Notification) => void;
}) {
  return (
    <section className="mt-2">
      <h3 className="px-3 pb-1 pt-2 text-label uppercase tracking-[0.12em] text-ink-muted">{titre}</h3>
      <ul>
        {notifications.map((n) => (
          <li key={n.id} className="group relative">
            <button
              type="button"
              onClick={() => onOuvrir(n)}
              className={cx(
                "flex w-full gap-3 rounded-md py-2.5 pl-2.5 pr-9 text-left transition-colors hover:bg-surface",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-prune",
              )}
            >
              <IconeCategorie categorie={categorieDe(n.type)} />
              <span className="min-w-0 flex-1">
                <span className={cx("block text-small leading-snug text-ink", !n.lu && "font-semibold")}>{n.titre}</span>
                {n.corps && <span className="mt-0.5 line-clamp-2 block text-small text-ink-muted">{n.corps}</span>}
                <span className="mt-1 block text-[12px] text-ink-muted">{quand(n.majAt)}</span>
              </span>
            </button>
            {!n.lu && (
              <span
                aria-label={n.niveau === "important" ? "Importante, non lue" : "Non lue"}
                className={cx("absolute right-3.5 top-4 size-2 rounded-full", n.niveau === "important" ? "bg-prune" : "bg-ink-muted/40")}
              />
            )}
            <button
              type="button"
              aria-label={`Masquer « ${n.titre} »`}
              onClick={() => onMasquer(n)}
              className="absolute bottom-2 right-1.5 hidden size-8 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-nude hover:text-ink focus-visible:flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune group-hover:flex [@media(hover:none)]:flex"
            >
              <IconeCroix taille={14} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AJour({ filtre }: { filtre: Filtre }) {
  return (
    <div className="px-6 py-10 text-center">
      <div aria-hidden="true" className="mx-auto flex h-12 items-end justify-center gap-1.5">
        {[24, 40, 32].map((h, i) => (
          <span key={i} className={cx("w-4 rounded-t-full", i === 1 ? "bg-prune" : "bg-prune-soft")} style={{ height: h }} />
        ))}
      </div>
      <p className="mt-4 font-display text-title-2 text-ink">Vous êtes à jour</p>
      <p className="mx-auto mt-1 max-w-[260px] text-small text-ink-muted">
        {filtre === "non-lues"
          ? "Aucune notification non lue."
          : "Réservations, rappels, messages et récompenses de fidélité s'afficheront ici."}
      </p>
    </div>
  );
}
