// Fonction Supabase « paiement-stripe » : ouvre la page de paiement Stripe d'une commande,
// ou l'espace de gestion de l'abonnement (carte, factures, arrêt).
// Appelée depuis l'application par un pro connecté (jeton vérifié).
// Variables : STRIPE_SECRET_KEY, SITE_URL, STRIPE_HORLOGES_TEST (facultatif, « 1 » en test).
import { createClient } from "npm:@supabase/supabase-js@2";
import { adaptateurBase, clientStripe, repondrePaiement } from "../_shared/stripe.ts";

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

Deno.serve((req) => {
  const cle = Deno.env.get("STRIPE_SECRET_KEY");
  return repondrePaiement(req, {
    utilisateur: async (jeton) => (await supabase.auth.getUser(jeton)).data.user?.id ?? null,
    deps: cle
      ? {
          base: adaptateurBase(supabase),
          stripe: clientStripe(cle),
          config: {
            site: Deno.env.get("SITE_URL") ?? "http://localhost:5173",
            cleTest: /^(sk|rk)_test_/.test(cle),
            horlogesTest: Deno.env.get("STRIPE_HORLOGES_TEST") === "1",
          },
        }
      : null,
  });
});
