import { useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { cheminSuite } from "@/lib/compte";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/cn";
import { AuthAlert, AuthLayout } from "@/components/auth/AuthLayout";
import { ConnexionSociale } from "@/components/auth/ConnexionSociale";
import {
  AgendaPreview,
  AsideIntro,
  NoticePreview,
  ProfilePreview,
  type AsideFeature,
} from "@/components/auth/AuthAside";

type Role = "cliente" | "pro";

/* ------------------------------------------------------------------ */
/*  Contenu du panneau, qui change selon le rôle choisi                */
/* ------------------------------------------------------------------ */

const ASIDE: Record<
  Role,
  {
    eyebrow: string;
    title: ReactNode;
    text: string;
    preview: ReactNode;
    previewSecondary: ReactNode;
    features: AsideFeature[];
  }
> = {
  cliente: {
    eyebrow: "Côté clients",
    title: (
      <>
        Trouvez votre prothésiste,{" "}
        <span className="italic text-on-prune/75">réservez en un instant.</span>
      </>
    ),
    text: "Parcourez les professionnels près de chez vous, leurs réalisations et leurs disponibilités.",
    preview: <ProfilePreview />,
    previewSecondary: (
      <NoticePreview
        title="Rendez-vous confirmé"
        lines={["Atelier Lou · jeu. 10:00", "Rappel envoyé la veille"]}
      />
    ),
    features: [
      { title: "Annuaire", text: "Recherche par ville ou zone géographique." },
      { title: "Disponibilités", text: "Les créneaux libres, sans appel ni message." },
      { title: "Historique", text: "Tous vos rendez-vous au même endroit." },
    ],
  },
  pro: {
    eyebrow: "Côté professionnels",
    title: (
      <>
        Gérez votre activité,{" "}
        <span className="italic text-on-prune/75">développez votre clientèle.</span>
      </>
    ),
    text: "Agenda, page publique, fiches clients : l'essentiel pour travailler sereinement au quotidien.",
    preview: <AgendaPreview />,
    previewSecondary: (
      <NoticePreview
        title="Nouvelle réservation"
        lines={["Remplissage gel · ven. 14:30", "Ajoutée à votre agenda"]}
      />
    ),
    features: [
      { title: "Agenda", text: "Horaires, congés et exceptions au planning." },
      { title: "Page publique", text: "Prestations, tarifs et portfolio en avant." },
      { title: "Fiches clients", text: "Coordonnées et historique des rendez-vous." },
    ],
  },
};

/* ------------------------------------------------------------------ */
/*  Choix du rôle                                                      */
/* ------------------------------------------------------------------ */

const ROLES: { value: Role; label: string; description: string; icon: ReactNode }[] = [
  {
    value: "cliente",
    label: "Client",
    description: "Je réserve auprès de prothésistes près de chez moi.",
    icon: <SparkleIcon />,
  },
  {
    value: "pro",
    label: "Prothésiste",
    description: "Je gère mes rendez-vous et ma page publique.",
    icon: <CalendarIcon />,
  },
];

export function SignupPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  // « Créer ma page » (marketplace, pied de page) arrive avec ?role=pro : le choix « pro » est déjà fait.
  const [params] = useSearchParams();
  const [role, setRole] = useState<Role>(() => (params.get("role") === "pro" ? "pro" : "cliente"));
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { signUp } = useAuth();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    if (password !== confirmPassword) {
      setLoading(false);
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }

    const { error: err } = await signUp(email, password, {
      full_name: fullName || undefined,
      role,
    });
    setLoading(false);

    if (err) {
      setError(
        err.message ||
          "Une erreur est survenue lors de l'inscription. Réessayez plus tard.",
      );
    } else {
      const suite = cheminSuite(`?${params.toString()}`);
      navigate(suite ? `/login?suite=${encodeURIComponent(suite)}` : "/login", {
        replace: true,
        state: { justSignedUp: true },
      });
    }
  }

  const aside = ASIDE[role];

  return (
    <AuthLayout
      intro={
        <AsideIntro
          key={role}
          eyebrow={aside.eyebrow}
          title={aside.title}
          text={aside.text}
        />
      }
      preview={aside.preview}
      previewSecondary={aside.previewSecondary}
      features={aside.features}
      switchPrompt="Déjà un compte ?"
      switchLabel="Se connecter"
      switchTo="/login"
    >
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-prune">
        Bienvenue
      </p>
      <h1 className="mt-3 font-display text-title-2 text-ink">
        Créer un compte
      </h1>
      <p className="mt-2 text-small text-ink-muted">
        Rejoignez Prestia en tant que client ou professionnel.
      </p>

      <div className="mt-8">
        {error && <AuthAlert>{error}</AuthAlert>}

        <form onSubmit={handleSubmit} className="space-y-6">
          <fieldset>
            <legend className="mb-2 block text-small font-semibold text-ink">
              Je m'inscris en tant que
            </legend>
            <div className="grid grid-cols-2 gap-3">
              {ROLES.map((r) => {
                const checked = role === r.value;
                return (
                  <label
                    key={r.value}
                    className={cn(
                      "relative flex cursor-pointer flex-col gap-2.5 rounded-[18px] border p-3.5 pr-8 transition-colors sm:flex-row sm:gap-3 sm:rounded-lg sm:p-4 sm:pr-9",
                      "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-prune has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-surface",
                      checked
                        ? "border-prune bg-prune/5"
                        : "border-line bg-raised hover:border-ink-muted",
                    )}
                  >
                    <input
                      type="radio"
                      name="role"
                      value={r.value}
                      checked={checked}
                      onChange={() => setRole(r.value)}
                      className="sr-only"
                    />
                    <span
                      className={cn(
                        "grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors",
                        checked
                          ? "bg-prune text-on-prune"
                          : "bg-surface text-ink-muted",
                      )}
                    >
                      {r.icon}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink">
                        {r.label}
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-ink-muted">
                        {r.description}
                      </span>
                    </span>
                    {/* Pastille radio visuelle */}
                    <span
                      aria-hidden
                      className={cn(
                        "absolute right-3 top-3 grid h-4 w-4 place-items-center rounded-full border-2 transition-colors",
                        checked ? "border-prune bg-prune" : "border-line",
                      )}
                    >
                      {checked && (
                        <span className="h-1.5 w-1.5 rounded-full bg-on-prune" />
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Google, Apple : le profil choisi juste au-dessus est appliqué au retour, sans redemander.
              Le nom saisi plus bas sert si le fournisseur ne le donne pas (Apple). */}
          <ConnexionSociale role={role} nom={fullName} />

          <div className="space-y-5">
            <Field
              label={role === "pro" ? "Nom ou nom commercial" : "Nom complet"}
              type="text"
              autoComplete="name"
              placeholder={role === "pro" ? "Ex : Atelier Lou" : "Ex : Léa Martin"}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
            <Field
              label="E-mail"
              type="email"
              autoComplete="email"
              placeholder="vous@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Field
              label="Mot de passe"
              type="password"
              autoComplete="new-password"
              minLength={6}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <Field
              label="Confirmer le mot de passe"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>

          <Button
            type="submit"
            size="lg"
            variant="primary"
            disabled={loading}
            className="w-full"
          >
            {loading
              ? "Création du compte…"
              : role === "pro"
                ? "Créer mon espace pro"
                : "Créer mon compte"}
          </Button>
        </form>
      </div>
    </AuthLayout>
  );
}

/* ------------------------------------------------------------------ */
/*  Icônes                                                             */
/* ------------------------------------------------------------------ */

function SparkleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden>
      <path
        d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9L12 3.5zM18.5 16l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden>
      <rect
        x="3.5"
        y="5"
        width="17"
        height="15"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M3.5 9.5h17M8 3v4M16 3v4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="12" cy="14.5" r="1.5" fill="currentColor" />
    </svg>
  );
}
