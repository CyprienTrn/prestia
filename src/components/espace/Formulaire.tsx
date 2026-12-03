import {
  useId,
  useLayoutEffect,
  useRef,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { IconeChevronBas, IconeCroix, boutonIconeDiscret, cx } from "@/components/espace/EspaceUI";

/* Champs alignés sur la maquette « Vos coordonnées » : libellé 13px semi-gras, champ 48px, radius-sm. */

export const classeChamp = cx(
  "w-full rounded-sm border border-line bg-raised px-3 text-ink placeholder:text-ink-muted",
  "transition-colors hover:border-ink-muted focus:border-prune focus:outline-none focus:ring-2 focus:ring-prune-soft",
  "aria-[invalid=true]:border-alerte disabled:cursor-not-allowed disabled:bg-nude",
);

type Enveloppe = {
  libelle: string;
  aide?: ReactNode;
  erreur?: string;
  facultatif?: boolean;
  masquerLibelle?: boolean;
};

function Libelle({ htmlFor, libelle, facultatif, masquer }: { htmlFor: string; libelle: string; facultatif?: boolean; masquer?: boolean }) {
  return (
    <label htmlFor={htmlFor} className={masquer ? "sr-only" : "text-small font-semibold text-ink"}>
      {libelle}
      {facultatif && <span className="font-normal text-ink-muted"> (facultatif)</span>}
    </label>
  );
}

function Aide({ id, aide, erreur }: { id: string; aide?: ReactNode; erreur?: string }) {
  if (!aide && !erreur) return null;
  return (
    <p id={id} className={cx("text-small", erreur ? "text-alerte" : "text-ink-muted")}>
      {erreur ?? aide}
    </p>
  );
}

type ChampProps = Enveloppe & InputHTMLAttributes<HTMLInputElement> & { suffixe?: string };

export function Champ({ libelle, aide, erreur, facultatif, masquerLibelle, suffixe, className, id, ...props }: ChampProps) {
  const auto = useId();
  const champId = id ?? auto;
  const aideId = `${champId}-aide`;
  return (
    <div className={cx("flex flex-col gap-1", className)}>
      <Libelle htmlFor={champId} libelle={libelle} facultatif={facultatif} masquer={masquerLibelle} />
      <div className="relative">
        <input
          id={champId}
          aria-invalid={erreur ? true : undefined}
          aria-describedby={aide || erreur ? aideId : undefined}
          className={cx(classeChamp, "h-12", suffixe && "pr-10")}
          {...props}
        />
        {suffixe && (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-ink-muted">{suffixe}</span>
        )}
      </div>
      <Aide id={aideId} aide={aide} erreur={erreur} />
    </div>
  );
}

type ZoneTexteProps = Enveloppe & TextareaHTMLAttributes<HTMLTextAreaElement>;

export function ZoneTexte({ libelle, aide, erreur, facultatif, masquerLibelle, className, id, maxLength, value, ...props }: ZoneTexteProps) {
  const auto = useId();
  const champId = id ?? auto;
  const aideId = `${champId}-aide`;
  const longueur = typeof value === "string" ? value.length : 0;
  return (
    <div className={cx("flex flex-col gap-1", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <Libelle htmlFor={champId} libelle={libelle} facultatif={facultatif} masquer={masquerLibelle} />
        {maxLength && (
          <span className="text-small text-ink-muted tabular-nums" aria-hidden="true">
            {longueur}/{maxLength}
          </span>
        )}
      </div>
      <textarea
        id={champId}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={aide || erreur ? aideId : undefined}
        maxLength={maxLength}
        value={value}
        className={cx(classeChamp, "min-h-[96px] resize-y py-3")}
        {...props}
      />
      <Aide id={aideId} aide={aide} erreur={erreur} />
    </div>
  );
}

type ChampSelectProps = Enveloppe &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, "children"> & {
    options: ReadonlyArray<{ valeur: string | number; libelle: string }>;
  };

export function ChampSelect({ libelle, aide, erreur, facultatif, masquerLibelle, options, className, id, ...props }: ChampSelectProps) {
  const auto = useId();
  const champId = id ?? auto;
  const aideId = `${champId}-aide`;
  return (
    <div className={cx("flex flex-col gap-1", className)}>
      <Libelle htmlFor={champId} libelle={libelle} facultatif={facultatif} masquer={masquerLibelle} />
      <div className="relative">
        <select
          id={champId}
          aria-invalid={erreur ? true : undefined}
          aria-describedby={aide || erreur ? aideId : undefined}
          className={cx(classeChamp, "h-12 appearance-none pr-10 tabular-nums")}
          {...props}
        >
          {options.map((option) => (
            <option key={option.valeur} value={option.valeur}>
              {option.libelle}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-ink-muted">
          <IconeChevronBas />
        </span>
      </div>
      <Aide id={aideId} aide={aide} erreur={erreur} />
    </div>
  );
}

type InterrupteurProps = {
  actif: boolean;
  onChange: (actif: boolean) => void;
  libelle: string;
  description?: ReactNode;
  compact?: boolean;
  disabled?: boolean;
};

/** Interrupteur on/off (role="switch"). Activé = aplat prune, comme une sélection. */
export function Interrupteur({ actif, onChange, libelle, description, compact, disabled }: InterrupteurProps) {
  const id = useId();
  return (
    <div className={cx("flex justify-between gap-4", compact ? "items-center" : "items-start")}>
      <span className="min-w-0">
        <span id={id} className={cx("block text-ink", compact ? "text-small" : "font-semibold")}>
          {libelle}
        </span>
        {description && <span className="mt-0.5 block text-small text-ink-muted">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={actif}
        aria-labelledby={id}
        disabled={disabled}
        onClick={() => onChange(!actif)}
        className={cx(
          "relative inline-flex h-7 w-12 flex-none items-center rounded-full transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2 disabled:opacity-50",
          actif ? "bg-prune" : "bg-line",
        )}
      >
        <span
          className={cx(
            "inline-block h-5 w-5 rounded-full bg-raised shadow-card transition-transform",
            actif ? "translate-x-6" : "translate-x-1",
          )}
        />
      </button>
    </div>
  );
}

/* Pastilles de choix (filtre actif = prune-soft, comme dans la charte). */

function Pastille({ actif, onClick, children }: { actif: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      onClick={onClick}
      className={cx(
        "inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-small transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2",
        actif ? "border-prune bg-prune-soft font-semibold text-ink" : "border-line bg-raised text-ink hover:bg-nude",
      )}
    >
      {children}
    </button>
  );
}

type ChoixUniqueProps = {
  libelle: string;
  options: readonly string[];
  valeur: string | null;
  onChange: (valeur: string | null) => void;
  visuels?: "formes-ongles";
};

const FORMES_ONGLES = new Set(["Carrée", "Carrée arrondie", "Ovale", "Amande", "Ballerine", "Stiletto"]);

function SilhouetteOngle({ forme }: { forme: string }) {
  const chemins: Record<string, string> = {
    Carrée: "M8 36V13C8 8 11 5 16 5s8 3 8 8v23H8Z",
    "Carrée arrondie": "M8 36V14c0-6 3-9 8-9s8 3 8 9v22H8Z",
    Ovale: "M8 36V16c0-7 3-11 8-11s8 4 8 11v20H8Z",
    Amande: "M8 36c0-9 3-18 8-25 5 7 8 16 8 25H8Z",
    Ballerine: "M8 36 10 15l3-7h6l3 7 2 21H8Z",
    Stiletto: "M8 36c0-10 3-19 8-31 5 12 8 21 8 31H8Z",
  };

  if (!FORMES_ONGLES.has(forme)) return null;

  return (
    <svg aria-hidden="true" viewBox="0 0 32 44" className="h-9 w-7 shrink-0">
      <path d={chemins[forme]} fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 36h16" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
    </svg>
  );
}

/** Un seul choix possible ; retoucher la pastille active la désélectionne. */
export function ChoixUnique({ libelle, options, valeur, onChange, visuels }: ChoixUniqueProps) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-2">
      <span id={id} className="text-small font-semibold text-ink">
        {libelle}
      </span>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={valeur === option}
            onClick={() => onChange(valeur === option ? null : option)}
            className={cx(
              "inline-flex min-h-16 items-center gap-2 rounded-xl border px-3 py-2 text-small transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2",
              valeur === option
                ? "border-prune bg-prune-soft font-semibold text-prune"
                : "border-line bg-raised text-ink hover:bg-nude",
            )}
          >
            {visuels === "formes-ongles" && <SilhouetteOngle forme={option} />}
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

type ChoixMultipleProps = {
  libelle: string;
  options: readonly string[];
  valeur: string[];
  onChange: (valeur: string[]) => void;
};

export function ChoixMultiple({ libelle, options, valeur, onChange }: ChoixMultipleProps) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-2">
      <span id={id} className="text-small font-semibold text-ink">
        {libelle}
      </span>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const actif = valeur.includes(option);
          return (
            <Pastille
              key={option}
              actif={actif}
              onClick={() => onChange(actif ? valeur.filter((v) => v !== option) : [...valeur, option])}
            >
              {option}
            </Pastille>
          );
        })}
      </div>
    </div>
  );
}

type PanneauProps = {
  titre: string;
  sousTitre?: ReactNode;
  onFermer: () => void;
  /** Si fourni, le contenu et le pied forment un seul <form>. */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  pied?: ReactNode;
  children: ReactNode;
};

/**
 * Feuille modale : glisse du bas sur mobile (radius-lg en haut), panneau latéral droit sur desktop.
 * S'ouvre au montage ; la démonter suffit à la fermer. Échap et clic sur le voile appellent onFermer.
 */
export function Panneau({ titre, sousTitre, onFermer, onSubmit, pied, children }: PanneauProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titreId = useId();

  useLayoutEffect(() => {
    const dialogue = ref.current;
    if (dialogue && !dialogue.open) dialogue.showModal();
  }, []);

  const contenu = (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">{children}</div>
      {pied && (
        <div className="border-t border-line bg-raised px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 sm:px-6">
          {pied}
        </div>
      )}
    </>
  );

  return (
    <dialog
      ref={ref}
      aria-labelledby={titreId}
      onClose={onFermer}
      onClick={(event) => {
        if (event.target === ref.current) ref.current.close();
      }}
      className={cx(
        "m-0 mt-auto max-h-[92dvh] w-full max-w-full flex-col overflow-hidden rounded-t-lg border-0 bg-raised p-0 text-ink shadow-card open:flex",
        "backdrop:bg-[rgba(42,26,36,0.45)]",
        "lg:mx-auto lg:mt-8 lg:max-h-[calc(100dvh-4rem)] lg:w-[min(760px,calc(100vw-4rem))] lg:rounded-lg",
      )}
    >
      <div className="flex items-start justify-between gap-4 border-b border-line px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id={titreId} className="font-display text-title-2 text-ink">
            {titre}
          </h2>
          {sousTitre && <p className="mt-0.5 text-small text-ink-muted">{sousTitre}</p>}
        </div>
        <button type="button" aria-label="Fermer" onClick={() => ref.current?.close()} className={cx(boutonIconeDiscret, "h-11 w-11")}>
          <IconeCroix />
        </button>
      </div>
      {onSubmit ? (
        <form noValidate onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          {contenu}
        </form>
      ) : (
        contenu
      )}
    </dialog>
  );
}

/** Intertitre de section dans un panneau ou une fiche. */
export function Intertitre({ children, description }: { children: ReactNode; description?: ReactNode }) {
  return (
    <div className="mb-3">
      <h3 className="text-label text-ink-muted">{children}</h3>
      {description && <p className="mt-1 text-small text-ink-muted">{description}</p>}
    </div>
  );
}
