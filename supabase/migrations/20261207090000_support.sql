-- ==================================================================
-- Support client : « Aide et contact », tenu par Gloss.
--
-- 1. Réglages : adresse affichée, adresse de l'équipe qui reçoit les demandes, délai annoncé.
-- 2. Demandes et messages (fil d'échange entre la personne et l'équipe).
-- 3. E-mails : accusé de réception, alerte à l'équipe, réponse de l'équipe (file « emails » existante).
-- 4. Fonctions côté application : envoyer une demande, suivre ses demandes, relancer, clore.
-- 5. Fonction de l'équipe : répondre (SQL Editor, ou plus tard un écran d'administration).
-- Rejouable sans risque. Nécessite 20261201090000_emails.sql.
-- ==================================================================

-- ------------------------------------------------------------------
-- 1. Réglages (une seule ligne)
-- ------------------------------------------------------------------
create table if not exists public.support_reglages (
  id boolean primary key default true,
  -- Affichée dans « Aide et contact » (lien « Écrire un e-mail »).
  email_public text not null default 'support@prestia.fr',
  -- Reçoit une alerte à chaque nouvelle demande ; null : aucune alerte (les demandes restent en base).
  email_equipe text,
  -- Annoncé à la personne : « Gloss répond en général sous 2 jours ouvrés ».
  delai_reponse text not null default 'sous 2 jours ouvrés',
  maj_at timestamptz not null default now(),
  constraint support_reglages_unique check (id),
  constraint support_reglages_email_public check (email_public ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint support_reglages_email_equipe check (email_equipe is null or email_equipe ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);
insert into public.support_reglages (id) values (true) on conflict (id) do nothing;

-- ------------------------------------------------------------------
-- 2. Demandes et messages
-- ------------------------------------------------------------------
create sequence if not exists public.support_numeros start 1001;

create table if not exists public.demandes_support (
  id uuid primary key default gen_random_uuid(),
  -- Numéro communiqué à la personne (« demande n° 1042 »).
  numero bigint not null unique default nextval('public.support_numeros'),
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  nom text not null default '',
  profil text not null default 'visiteur',
  type text not null,
  theme text not null,
  sujet text not null,
  message text not null,
  -- Page de l'application concernée (signalement depuis Gloss).
  page text,
  navigateur text,
  statut text not null default 'nouvelle',
  derniere_reponse_at timestamptz,
  lu_demandeur_at timestamptz,
  created_at timestamptz not null default now(),
  maj_at timestamptz not null default now(),
  constraint demandes_support_profil check (profil in ('pro', 'client', 'visiteur')),
  constraint demandes_support_type check (type in ('question', 'probleme', 'idee')),
  constraint demandes_support_theme check (theme in ('demarrer', 'agenda', 'clients', 'page', 'abonnement', 'compte', 'reservation', 'autre')),
  constraint demandes_support_sujet check (char_length(sujet) between 3 and 120),
  constraint demandes_support_message check (char_length(message) between 10 and 4000),
  constraint demandes_support_page check (page is null or char_length(page) <= 200),
  constraint demandes_support_navigateur check (navigateur is null or char_length(navigateur) <= 300),
  constraint demandes_support_statut check (statut in ('nouvelle', 'en_cours', 'repondue', 'resolue'))
);
create index if not exists demandes_support_user_idx on public.demandes_support (user_id, created_at desc);
create index if not exists demandes_support_email_idx on public.demandes_support (lower(email), created_at desc);
create index if not exists demandes_support_ouvertes_idx on public.demandes_support (created_at) where statut in ('nouvelle', 'en_cours');

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  demande_id uuid not null references public.demandes_support(id) on delete cascade,
  auteur text not null,
  contenu text not null,
  created_at timestamptz not null default now(),
  constraint support_messages_auteur check (auteur in ('demandeur', 'equipe')),
  constraint support_messages_contenu check (char_length(contenu) between 1 and 4000)
);
create index if not exists support_messages_demande_idx on public.support_messages (demande_id, created_at);

alter table public.support_reglages enable row level security;
alter table public.demandes_support enable row level security;
alter table public.support_messages enable row level security;
revoke all on public.support_reglages, public.demandes_support, public.support_messages from anon, authenticated;

-- ------------------------------------------------------------------
-- 3. E-mails du support
--    Toujours envoyés : la personne a demandé de l'aide (les préférences d'e-mails ne les coupent pas).
-- ------------------------------------------------------------------
alter table public.emails drop constraint if exists emails_type;
alter table public.emails add constraint emails_type check (type in (
  'client_confirmation', 'client_rappel', 'client_changement', 'client_message',
  'pro_reservation', 'pro_annulation', 'pro_message', 'pro_demain',
  'support_accuse', 'support_equipe', 'support_reponse'
));

create or replace function public.email_autorise(p_email text, p_type text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p_type in ('support_accuse', 'support_equipe', 'support_reponse') then true
    else coalesce(
      (select case
                when ep.choix ->> 'tous' = 'false' and p_type <> 'client_saisie' then false
                else coalesce((ep.choix ->> p_type)::boolean, public.email_choix_defaut(p_type))
              end
       from public.emails_preferences ep where ep.email = lower(btrim(p_email))),
      public.email_choix_defaut(p_type)
    )
  end;
$$;

-- Ce que les e-mails montrent d'une demande.
create or replace function public.support_demande_json(d public.demandes_support)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', d.id,
    'numero', d.numero,
    'type', d.type,
    'theme', d.theme,
    'sujet', d.sujet,
    'message', d.message,
    'email', d.email,
    'nom', d.nom,
    'profil', d.profil,
    'page', d.page,
    'navigateur', d.navigateur,
    'compte', d.user_id is not null,
    'delai', (select r.delai_reponse from public.support_reglages r limit 1),
    'contact', (select r.email_public from public.support_reglages r limit 1),
    'created_at', d.created_at
  );
$$;

-- ------------------------------------------------------------------
-- 4. Côté application
-- ------------------------------------------------------------------

-- Coordonnées affichées dans « Aide et contact ».
create or replace function public.support_coordonnees()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('email', r.email_public, 'delai', r.delai_reponse)
  from public.support_reglages r
  limit 1;
$$;

-- Nouvelle demande, avec ou sans compte.
create or replace function public.support_envoyer(
  p_type text,
  p_theme text,
  p_sujet text,
  p_message text,
  p_email text default null,
  p_nom text default null,
  p_page text default null,
  p_navigateur text default null,
  p_piege text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_email text;
  v_nom text := left(btrim(coalesce(p_nom, '')), 80);
  v_profil text := 'visiteur';
  v_sujet text := btrim(regexp_replace(coalesce(p_sujet, ''), '\s+', ' ', 'g'));
  v_message text := btrim(coalesce(p_message, ''));
  d public.demandes_support;
  v_equipe text;
begin
  -- Champ invisible rempli : envoi automatique, on n'enregistre rien.
  if nullif(btrim(coalesce(p_piege, '')), '') is not null then
    raise exception 'demande_refusee' using errcode = 'P0001';
  end if;
  if p_type is null or p_type not in ('question', 'probleme', 'idee') then
    raise exception 'type_invalide' using errcode = 'P0001';
  end if;
  if p_theme is null or p_theme not in ('demarrer', 'agenda', 'clients', 'page', 'abonnement', 'compte', 'reservation', 'autre') then
    raise exception 'theme_invalide' using errcode = 'P0001';
  end if;
  if char_length(v_sujet) < 3 or char_length(v_sujet) > 120 then
    raise exception 'sujet_invalide' using errcode = 'P0001';
  end if;
  if char_length(v_message) < 10 then
    raise exception 'message_trop_court' using errcode = 'P0001';
  end if;
  if char_length(v_message) > 4000 then
    raise exception 'message_trop_long' using errcode = 'P0001';
  end if;

  if v_user is not null then
    -- Avec un compte : l'adresse du compte, jamais celle saisie.
    select u.email into v_email from auth.users u where u.id = v_user;
    select coalesce(nullif(v_nom, ''), nullif(btrim(coalesce(p.full_name, '')), ''), ''),
           case when p.role = 'pro' then 'pro' else 'client' end
      into v_nom, v_profil
      from public.profiles p where p.id = v_user;
    v_nom := coalesce(v_nom, '');
    if v_profil is null then v_profil := 'client'; end if;
  else
    v_email := lower(btrim(coalesce(p_email, '')));
    if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 200 then
      raise exception 'email_invalide' using errcode = 'P0001';
    end if;
    -- Sans compte : au plus 30 demandes par heure en tout, pour décourager les abus.
    if (select count(*) from public.demandes_support where user_id is null and created_at > now() - interval '1 hour') >= 30 then
      raise exception 'trop_de_demandes' using errcode = 'P0001';
    end if;
  end if;

  if v_email is null or v_email = '' then
    raise exception 'email_invalide' using errcode = 'P0001';
  end if;

  -- Au plus 5 demandes par heure et par adresse.
  if (select count(*) from public.demandes_support where lower(email) = lower(v_email) and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'trop_de_demandes' using errcode = 'P0001';
  end if;

  insert into public.demandes_support (user_id, email, nom, profil, type, theme, sujet, message, page, navigateur)
  values (
    v_user, v_email, v_nom, v_profil, p_type, p_theme, v_sujet, v_message,
    nullif(left(btrim(coalesce(p_page, '')), 200), ''),
    nullif(left(btrim(coalesce(p_navigateur, '')), 300), '')
  )
  returning * into d;

  -- Accusé de réception. Sans compte, il ne recopie pas le texte saisi (pas de relais d'e-mails indésirables).
  insert into public.emails (type, destinataire, donnees, cle_unique)
  values ('support_accuse', d.email,
          jsonb_build_object('demande', public.support_demande_json(d), 'copie', v_user is not null),
          'support_accuse:' || d.id);

  select r.email_equipe into v_equipe from public.support_reglages r limit 1;
  if v_equipe is not null then
    insert into public.emails (type, destinataire, donnees, cle_unique)
    values ('support_equipe', v_equipe, jsonb_build_object('demande', public.support_demande_json(d)), 'support_equipe:' || d.id);
  end if;

  return jsonb_build_object('id', d.id, 'numero', d.numero, 'email', d.email);
end;
$$;

-- Demandes de la personne connectée, la plus récente d'abord.
create or replace function public.mes_demandes_support()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id,
    'numero', d.numero,
    'type', d.type,
    'theme', d.theme,
    'sujet', d.sujet,
    'statut', d.statut,
    'created_at', d.created_at,
    'maj_at', d.maj_at,
    'reponses', (select count(*) from public.support_messages m where m.demande_id = d.id and m.auteur = 'equipe'),
    'non_lue', d.derniere_reponse_at is not null and (d.lu_demandeur_at is null or d.derniere_reponse_at > d.lu_demandeur_at)
  ) order by d.created_at desc), '[]'::jsonb)
  from public.demandes_support d
  where d.user_id = auth.uid() and auth.uid() is not null;
$$;

-- Une demande et son fil ; l'ouvrir marque les réponses comme lues.
create or replace function public.demande_support(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  d public.demandes_support;
begin
  select * into d from public.demandes_support where id = p_id and user_id = auth.uid() and auth.uid() is not null;
  if d.id is null then return null; end if;
  update public.demandes_support set lu_demandeur_at = now() where id = d.id;
  return public.support_demande_json(d) || jsonb_build_object(
    'statut', d.statut,
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('auteur', m.auteur, 'contenu', m.contenu, 'le', m.created_at) order by m.created_at)
      from public.support_messages m where m.demande_id = d.id
    ), '[]'::jsonb)
  );
end;
$$;

-- La personne ajoute un message (précision, relance) : l'équipe est prévenue.
create or replace function public.support_relancer(p_id uuid, p_message text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d public.demandes_support;
  v_message text := btrim(coalesce(p_message, ''));
  v_equipe text;
begin
  select * into d from public.demandes_support where id = p_id and user_id = auth.uid() and auth.uid() is not null for update;
  if d.id is null then raise exception 'demande_introuvable' using errcode = 'P0001'; end if;
  if char_length(v_message) < 2 then raise exception 'message_trop_court' using errcode = 'P0001'; end if;
  if char_length(v_message) > 4000 then raise exception 'message_trop_long' using errcode = 'P0001'; end if;
  if (select count(*) from public.support_messages m where m.demande_id = d.id and m.auteur = 'demandeur' and m.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'trop_de_demandes' using errcode = 'P0001';
  end if;

  insert into public.support_messages (demande_id, auteur, contenu) values (d.id, 'demandeur', v_message);
  update public.demandes_support set statut = 'en_cours', maj_at = now() where id = d.id;

  select r.email_equipe into v_equipe from public.support_reglages r limit 1;
  if v_equipe is not null then
    insert into public.emails (type, destinataire, donnees)
    values ('support_equipe', v_equipe, jsonb_build_object('demande', public.support_demande_json(d), 'relance', v_message));
  end if;
end;
$$;

-- La personne indique que c'est réglé.
create or replace function public.support_resoudre(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.demandes_support set statut = 'resolue', maj_at = now()
  where id = p_id and user_id = auth.uid() and auth.uid() is not null;
  if not found then raise exception 'demande_introuvable' using errcode = 'P0001'; end if;
end;
$$;

-- ------------------------------------------------------------------
-- 5. Réponse de l'équipe (SQL Editor : select support_repondre_equipe(1042, 'Bonjour…');)
-- ------------------------------------------------------------------
create or replace function public.support_repondre_equipe(p_numero bigint, p_message text, p_statut text default 'repondue')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  d public.demandes_support;
  v_message text := btrim(coalesce(p_message, ''));
begin
  select * into d from public.demandes_support where numero = p_numero for update;
  if d.id is null then raise exception 'demande_introuvable' using errcode = 'P0001'; end if;
  if char_length(v_message) < 2 then raise exception 'message_trop_court' using errcode = 'P0001'; end if;
  if p_statut not in ('en_cours', 'repondue', 'resolue') then raise exception 'statut_invalide' using errcode = 'P0001'; end if;

  insert into public.support_messages (demande_id, auteur, contenu) values (d.id, 'equipe', left(v_message, 4000));
  update public.demandes_support
  set statut = p_statut, derniere_reponse_at = now(), maj_at = now()
  where id = d.id
  returning * into d;

  insert into public.emails (type, destinataire, donnees)
  values ('support_reponse', d.email, jsonb_build_object('demande', public.support_demande_json(d), 'reponse', left(v_message, 4000)));

  return jsonb_build_object('numero', d.numero, 'statut', d.statut, 'email', d.email);
end;
$$;

-- ------------------------------------------------------------------
-- Droits
-- ------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array['public.support_demande_json(public.demandes_support)', 'public.support_repondre_equipe(bigint, text, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.support_repondre_equipe(bigint, text, text) to service_role;
  end if;

  foreach f in array array['public.support_coordonnees()', 'public.support_envoyer(text, text, text, text, text, text, text, text, text)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;

  foreach f in array array['public.mes_demandes_support()', 'public.demande_support(uuid)', 'public.support_relancer(uuid, text)', 'public.support_resoudre(uuid)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
