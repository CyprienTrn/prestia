import { useCallback } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useTitle } from "@/hooks/useTitle";
import { instantDe, optionsDepuisTexte, optionsVersTexte } from "@/lib/reservation";
import { ModuleReservation, type EtatReservation } from "@/components/reservation/ModuleReservation";
import { chargerReservation, cleReservation } from "@/lib/reservationService";

/**
 * Page de réservation : /pros/:slug/reserver?prestation=…&creneau=…&options=…&avec=…
 * L'adresse suit le parcours (lien partageable, retour arrière, rechargement sans perdre son choix).
 */
export function ReserverPage() {
  const { slug = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  // Même cache que le module : aucune requête en plus.
  const { data: page } = useQuery({ queryKey: cleReservation(slug), queryFn: () => chargerReservation(slug), staleTime: 30_000 });
  useTitle(page ? `Réserver chez ${page.nomAtelier}` : "Réserver");

  // Coordonnées d'un client connecté, pour lui éviter de les retaper.
  const nomComplet = profile?.full_name?.trim() ?? "";
  const client = user
    ? {
        prenom: nomComplet.split(" ")[0] ?? "",
        nom: nomComplet.split(" ").slice(1).join(" "),
        email: user.email ?? "",
      }
    : undefined;

  const suivre = useCallback(
    (etat: EtatReservation) => {
      const suivants = new URLSearchParams();
      if (etat.prestationId) suivants.set("prestation", etat.prestationId);
      if (etat.creneau) suivants.set("creneau", instantDe(etat.creneau).toISOString());
      if (etat.options.length > 0) suivants.set("options", optionsVersTexte(etat.options));
      if (etat.collaborateur) suivants.set("avec", etat.collaborateur);
      if (etat.etape === "confirme") return;
      if (suivants.toString() !== params.toString()) setParams(suivants, { replace: true });
    },
    [params, setParams],
  );

  return (
    <main>
      <ModuleReservation
        slug={slug}
        prestationId={params.get("prestation")}
        creneau={params.get("creneau")}
        options={optionsDepuisTexte(params.get("options"))}
        collaborateur={params.get("avec")}
        client={client}
        onRetour={() => navigate(`/pros/${slug}`)}
        onChange={suivre}
      />
    </main>
  );
}
