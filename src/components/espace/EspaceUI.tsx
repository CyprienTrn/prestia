import type { ReactNode } from "react";

/** Concatène des classes en ignorant les valeurs vides. */
export function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

/* ------------------------------------------------------------------ */
/* Styles de boutons secondaires (le bouton principal reste <Button>). */
/* ------------------------------------------------------------------ */

const focusAnneau = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2";

/** Bouton secondaire bordé : « Bloquer un créneau », « Exporter »… */
export const boutonSecondaire = cx(
  "inline-flex h-11 items-center justify-center gap-2 rounded-md border border-line bg-raised px-4 font-medium text-ink",
  "transition-colors hover:bg-nude disabled:cursor-not-allowed disabled:opacity-50",
  focusAnneau,
);

/** Bouton texte pour une action destructrice. */
export const boutonAlerte = cx(
  "inline-flex h-11 items-center justify-center gap-2 rounded-md px-3 font-medium text-alerte",
  "transition-colors hover:bg-nude disabled:opacity-50",
  focusAnneau,
);

/** Confirmation d'une action destructrice (aplat alerte). */
export const boutonAlertePlein = cx(
  "inline-flex h-11 items-center justify-center gap-2 rounded-md bg-alerte px-4 font-semibold text-on-prune",
  "transition-opacity hover:opacity-90 disabled:opacity-50",
  focusAnneau,
);

/** Bouton rond à icône (navigation, fermeture). */
export const boutonIcone = cx(
  "inline-flex h-11 w-11 flex-none items-center justify-center rounded-full border border-line bg-raised text-ink",
  "transition-colors hover:bg-nude disabled:cursor-not-allowed disabled:opacity-40",
  focusAnneau,
);

/** Petit bouton à icône sans bordure (réordonner, retirer une ligne). */
export const boutonIconeDiscret = cx(
  "inline-flex h-9 w-9 flex-none items-center justify-center rounded-full text-ink-muted",
  "transition-colors hover:bg-nude hover:text-ink disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent",
  focusAnneau,
);

/* ------------------------------------------------------------------ */

type PageHeaderProps = {
  titre: string;
  description?: ReactNode;
  actions?: ReactNode;
};

/** En-tête commun aux écrans de l'espace pro : titre Fraunces, chapô ink-muted, actions à droite. */
export function PageHeader({ titre, description, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-title-1 text-ink">{titre}</h1>
        {description && <p className="mt-2 max-w-prose text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

const CAPSULES = [
  "h-[84px] bg-prune",
  "h-[112px] bg-corail",
  "h-[100px] bg-prune",
  "h-[72px] bg-prune-soft",
];

/** Motif signature (silhouettes d'ongles). Décoratif, à utiliser avec parcimonie. */
export function Capsules({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cx("flex items-end gap-2.5", className)}>
      {CAPSULES.map((classes) => (
        <span key={classes} className={cx("w-[26px] rounded-t-full", classes)} />
      ))}
    </div>
  );
}

type EtatCarteProps = {
  titre: string;
  children?: ReactNode;
  action?: ReactNode;
  ton?: "neutre" | "alerte";
};

/** Carte d'état (erreur, vide) centrée dans la page. */
export function EtatCarte({ titre, children, action, ton = "neutre" }: EtatCarteProps) {
  return (
    <div
      role={ton === "alerte" ? "alert" : "status"}
      className="mx-auto max-w-md rounded-lg border border-line bg-raised p-6 text-center"
    >
      {ton === "alerte" && (
        <span className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-nude text-alerte">
          <IconeAlerte />
        </span>
      )}
      <p className="font-display text-title-2 text-ink">{titre}</p>
      {children && <div className="mt-2 text-ink-muted">{children}</div>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

/** Pastille d'information (badge) en casse normale. */
export function Badge({
  children,
  ton = "nude",
}: {
  children: ReactNode;
  ton?: "nude" | "prune" | "corail" | "sauge" | "alerte" | "contour";
}) {
  const tons = {
    nude: "bg-nude text-ink",
    prune: "bg-prune-soft text-prune",
    corail: "bg-corail text-ink",
    sauge: "bg-raised text-sauge border border-line",
    alerte: "bg-raised text-alerte border border-line",
    contour: "bg-raised text-ink-muted border border-line",
  };
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-label", tons[ton])}>
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Icônes au trait (Lucide), 1.75px, currentColor.                     */
/* ------------------------------------------------------------------ */

export function Icone({ children, taille = 20 }: { children: ReactNode; taille?: number }) {
  return (
    <svg
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

type IconeProps = { taille?: number };

export const IconeAlerte = ({ taille }: IconeProps) => (
  <Icone taille={taille}>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 8v4" />
    <path d="M12 16h.01" />
  </Icone>
);

export const IconeCoche = ({ taille }: IconeProps) => (
  <Icone taille={taille}>
    <path d="M20 6 9 17l-5-5" />
  </Icone>
);

export const IconeChevronBas = ({ taille = 18 }: IconeProps) => (
  <Icone taille={taille}>
    <path d="m6 9 6 6 6-6" />
  </Icone>
);

export const IconeChevronHaut = ({ taille = 18 }: IconeProps) => (
  <Icone taille={taille}>
    <path d="m18 15-6-6-6 6" />
  </Icone>
);

export const IconeChevronGauche = ({ taille }: IconeProps) => (
  <Icone taille={taille}>
    <path d="M15 18l-6-6 6-6" />
  </Icone>
);

export const IconePlus = ({ taille }: IconeProps) => (
  <Icone taille={taille}>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </Icone>
);

export const IconeCroix = ({ taille }: IconeProps) => (
  <Icone taille={taille}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </Icone>
);

export const IconeRecherche = ({ taille }: IconeProps) => (
  <Icone taille={taille}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </Icone>
);

export const IconeTelephone = ({ taille }: IconeProps) => (
  <Icone taille={taille}>
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
  </Icone>
);

export const IconeMail = ({ taille }: IconeProps) => (
  <Icone taille={taille}>
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <path d="m22 7-10 6L2 7" />
  </Icone>
);

export const IconeCrayon = ({ taille }: IconeProps) => (
  <Icone taille={taille}>
    <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
  </Icone>
);

export const IconeCadenas = ({ taille }: IconeProps) => (
  <Icone taille={taille}>
    <rect x="3" y="11" width="18" height="11" rx="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </Icone>
);

export const IconeTelechargement = ({ taille }: IconeProps) => (
  <Icone taille={taille}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <path d="m7 10 5 5 5-5" />
    <path d="M12 15V3" />
  </Icone>
);

export const IconeCorbeille = ({ taille }: IconeProps) => (
  <Icone taille={taille}>
    <path d="M3 6h18" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </Icone>
);
