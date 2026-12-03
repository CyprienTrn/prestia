// Fonction Supabase : envoie les e-mails dus (appelée toutes les 5 minutes par pg_cron).
// Variables : EMAILS_SECRET, SITE_URL, EXPEDITEUR_EMAIL, EXPEDITEUR_NOM, BREVO_API_KEY
// (ou EMAILS_MODE=journal en développement : les e-mails sont écrits dans les journaux, rien ne part).
import { createClient } from "npm:@supabase/supabase-js@2";
import { envoyeurBrevo, traiterFile, type LigneEmail, type Message } from "../_shared/emails.ts";

Deno.serve(async (req) => {
  const secret = Deno.env.get("EMAILS_SECRET");
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Accès refusé", { status: 401 });
  }

  const cleBrevo = Deno.env.get("BREVO_API_KEY");
  const journal = Deno.env.get("EMAILS_MODE") === "journal";
  if (!cleBrevo && !journal) {
    // Sans fournisseur, on n'enlève rien de la file : les e-mails partiront une fois la clé ajoutée.
    return Response.json({ erreur: "BREVO_API_KEY manquante (ou EMAILS_MODE=journal en développement)" }, { status: 500 });
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  const envoyer = cleBrevo
    ? envoyeurBrevo(cleBrevo, {
        email: Deno.env.get("EXPEDITEUR_EMAIL") ?? "bonjour@prestia.fr",
        nom: Deno.env.get("EXPEDITEUR_NOM") ?? "Prestia",
      })
    : async (m: Message) => {
        console.log(`[e-mail ${m.type}] à ${m.destinataire} : ${m.sujet}\n${m.texte}`);
      };

  try {
    const bilan = await traiterFile({
      config: { site: (Deno.env.get("SITE_URL") ?? "http://localhost:5173").replace(/\/$/, "") },
      recuperer: async () => {
        const { data, error } = await supabase.rpc("emails_a_envoyer", { p_limite: 40 });
        if (error) throw new Error(error.message);
        return (data ?? []) as LigneEmail[];
      },
      envoyer,
      marquer: async (ids, envoye, erreur) => {
        const { error } = await supabase.rpc("emails_marquer", { p_ids: ids, p_envoye: envoye, p_erreur: erreur ?? null });
        if (error) console.error("emails_marquer :", error.message);
      },
    });
    return Response.json(bilan);
  } catch (e) {
    console.error(e);
    return Response.json({ erreur: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
});
