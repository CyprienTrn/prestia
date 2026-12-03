import { NavLink, Outlet, useOutletContext } from "react-router";
import { AccountMenu } from "@/components/AccountMenu";
import { Logo } from "@/components/Logo";
import { AvatarPersonne } from "@/components/equipe/Avatar";
import { EtatCarte, cx } from "@/components/espace/EspaceUI";
import { PageLoader } from "@/components/ui/PageLoader";
import { useMonEquipe } from "@/hooks/useMonEquipe";
import type { MonEquipe } from "@/lib/equipeService";

/** Hook des pages de l'espace collaborateur : la personne connectée et son salon. */
export const useMoiEquipe = () => useOutletContext<MonEquipe>();

const onglet = ({ isActive }: { isActive: boolean }) =>
  cx(
    "inline-flex h-11 items-center rounded-full px-5 font-semibold no-underline transition-colors",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2",
    isActive ? "bg-prune text-on-prune" : "text-ink hover:bg-nude",
  );

/**
 * Espace d'un collaborateur (route /collaborateur) : son agenda et ses clients, en lecture.
 * Séparé de l'espace pro : un collaborateur n'a pas de salon à lui.
 */
export function EspaceCollaborateur() {
  const moi = useMonEquipe();

  if (moi.isLoading) return <PageLoader variant="global" />;
  if (moi.isError || !moi.data || !moi.data.enService) {
    return (
      <main className="flex min-h-dvh flex-col bg-surface px-4 py-6 sm:px-6">
        <div className="mx-auto flex w-full max-w-[960px] items-center justify-between">
          <Logo />
          <AccountMenu />
        </div>
        <div className="my-auto py-16">
          <EtatCarte titre={moi.data && !moi.data.enService ? "Votre accès est suspendu" : "Espace réservé aux équipes"}>
            {moi.isError
              ? "L'espace n'a pas pu se charger. Vérifiez votre connexion puis rechargez la page."
              : moi.data
                ? `Rapprochez-vous du titulaire de ${moi.data.atelier.nom} pour le réactiver.`
                : "Cet espace s'ouvre quand un salon vous invite dans son équipe. Utilisez le lien reçu par e-mail."}
          </EtatCarte>
        </div>
      </main>
    );
  }

  const m = moi.data;
  return (
    <div className="min-h-dvh bg-surface">
      <header className="border-b border-line bg-raised">
        <div className="mx-auto flex max-w-[960px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Logo />
            <span aria-hidden="true" className="hidden h-6 w-px bg-line sm:block" />
            <span className="hidden min-w-0 truncate text-small text-ink-muted sm:block">Équipe de {m.atelier.nom}</span>
          </div>
          <AccountMenu raccourciEspace={false} />
        </div>
      </header>
      <div className="mx-auto max-w-[960px] px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <AvatarPersonne prenom={m.prenom} couleur={m.couleur} taille={48} />
          <div className="min-w-0">
            <h1 className="font-display text-title-1 text-ink">Bonjour {m.prenom}</h1>
            <p className="text-small text-ink-muted sm:hidden">Équipe de {m.atelier.nom}</p>
          </div>
        </div>
        <nav aria-label="Espace équipe" className="mt-5 flex gap-2 rounded-full border border-line bg-raised p-1 sm:inline-flex">
          <NavLink to="/collaborateur" end className={onglet}>
            Mon agenda
          </NavLink>
          <NavLink to="/collaborateur/clients" className={onglet}>
            Mes clients
          </NavLink>
        </nav>
        <div className="mt-6">
          <Outlet context={m} />
        </div>
      </div>
    </div>
  );
}
