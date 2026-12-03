import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useAuth } from "@/hooks/useAuth";
import { cheminSuite } from "@/lib/compte";
import { AuthAlert, AuthLayout } from "@/components/auth/AuthLayout";
import { ConnexionSociale } from "@/components/auth/ConnexionSociale";
import {
  AgendaPreview,
  AsideIntro,
  NoticePreview,
} from "@/components/auth/AuthAside";

const FEATURES = [
  { title: "Agenda", text: "Rendez-vous, disponibilités et congés au même endroit." },
  { title: "Page publique", text: "Prestations, tarifs et portfolio, prêts à réserver." },
  { title: "Rappels", text: "Confirmations et rappels envoyés par e-mail." },
];

export function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn } = useAuth();
  // Retour après connexion (invitation d'équipe…) : chemin interne seulement.
  const suite = cheminSuite(location.search);

  // Posé par SignupPage après une inscription réussie
  const justSignedUp = Boolean(
    (location.state as { justSignedUp?: boolean } | null)?.justSignedUp,
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const { error: err, role, landingPage } = await signIn(email, password);
    setLoading(false);

    if (err) {
      setError(
        err.message ||
          "E-mail ou mot de passe incorrect. Vérifiez vos identifiants.",
      );
    } else {
      navigate(suite ?? (role === "cliente" ? "/" : landingPage), { replace: true });
    }
  }

  return (
    <AuthLayout
      intro={
        <AsideIntro
          eyebrow="Prestia Booking"
          title={
            <>
              Votre agenda, votre vitrine,{" "}
              <span className="italic text-on-prune/75">vos clients.</span>
            </>
          }
          text="Un seul espace pour organiser vos journées et accueillir de nouvelles réservations."
        />
      }
      preview={<AgendaPreview />}
      previewSecondary={
        <NoticePreview
          title="Nouvelle réservation"
          lines={["Pose complète · jeu. 10:00", "Confirmation envoyée par e-mail"]}
        />
      }
      features={FEATURES}
      switchPrompt="Pas encore de compte ?"
      switchLabel="Créer un compte"
      switchTo="/register"
    >
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-prune">
        Bon retour
      </p>
      <h1 className="mt-3 font-display text-title-2 text-ink">Connexion</h1>
      <p className="mt-2 text-small text-ink-muted">
        Retrouvez vos rendez-vous, que vous soyez client ou professionnel.
      </p>

      <div className="mt-8">
        {justSignedUp && !error && (
          <AuthAlert tone="success">
            Votre compte est créé. Si un e-mail de confirmation vous a été
            envoyé, validez-le puis connectez-vous.
          </AuthAlert>
        )}
        {error && <AuthAlert>{error}</AuthAlert>}

        {/* Google, Apple : un nouveau compte choisit son profil au retour, une page demandée avant la connexion est rouverte */}
        <ConnexionSociale className="mb-6" />

        <form onSubmit={handleSubmit} className="space-y-5">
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
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <Button
            type="submit"
            size="lg"
            variant="primary"
            disabled={loading}
            className="w-full"
          >
            {loading ? "Connexion en cours…" : "Se connecter"}
          </Button>
        </form>

        <div className="mt-10 flex items-center gap-4 text-xs text-ink-muted">
          <span className="h-px flex-1 bg-line" />
          <span>Vos données restent privées</span>
          <span className="h-px flex-1 bg-line" />
        </div>
        <p className="mt-4 text-center text-xs leading-relaxed text-ink-muted">
          Seules les informations que vous choisissez d'afficher sur votre
          page publique sont visibles. Vos fiches clients restent dans votre
          espace.
        </p>
        <p className="mt-6 text-center text-small text-ink-muted">
          Un souci pour vous connecter ?{" "}
          <Link to="/aide?type=probleme&page=/login" className="font-semibold text-prune underline-offset-2 hover:underline">
            Gloss vous aide
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
