// Fonction Supabase « stripe-webhook » : reçoit les événements de Stripe (paiements, renouvellements, arrêts).
// Déployée sans vérification de jeton (--no-verify-jwt) : c'est la signature Stripe qui est vérifiée.
// Variables : STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET.
import { createClient } from "npm:@supabase/supabase-js@2";
import { adaptateurBase, clientStripe, repondreWebhook } from "../_shared/stripe.ts";

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

Deno.serve((req) => {
  const cle = Deno.env.get("STRIPE_SECRET_KEY");
  return repondreWebhook(req, {
    secret: Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "",
    deps: cle ? { base: adaptateurBase(supabase), stripe: clientStripe(cle) } : null,
  });
});
