import { useEffect } from "react";
import { useNavigate } from "react-router";
import { supabase } from "@/lib/supabase";

/**
 * Page de callback appelée par Supabase après :
 * - confirmation d'e-mail (inscription)
 * - réinitialisation de mot de passe
 * - magique lien (si activé)
 *
 * Redirige l'utilisateur vers la page appropriée après traitement du token.
 */
export function CallbackPage() {
  const navigate = useNavigate();

  useEffect(() => {
    const handleCallback = async () => {
      // Avec PKCE et detectSessionInUrl, Supabase gère déjà le callback automatiquement.
      // Cette page sert de page d'atterrissage après redirection.
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session) {
        navigate("/login", { replace: true });
      } else {
        navigate("/espace", { replace: true });
      }
    };

    handleCallback();
  }, [navigate]);

  return null;
}