-- ==================================================================
-- E-mails aux clients et aux pros
-- ------------------------------------------------------------------
-- Seulement ce qui compte vraiment, jamais de publicité :
--   Client : confirmation de réservation, rappel la veille, rendez-vous annulé ou déplacé
--            par le pro, message du pro resté non lu.
--   Pro    : réservations en ligne, annulations et changements faits par un client,
--            message d'un client resté non lu, programme du lendemain (sur demande).
-- Règles anti-spam :
--   * pas de rappel si la réservation date de moins de 36 h (la confirmation vient de partir) ;
--   * les réservations et annulations reçues par le pro sont regroupées (fenêtre de 5 minutes) ;
--   * un message ne déclenche un e-mail que s'il est encore non lu 30 minutes après,
--     au plus un e-mail par conversation toutes les 12 heures ;
--   * un rendez-vous déplacé plusieurs fois de suite ne donne qu'un e-mail (le dernier) ;
--   * chaque type se coupe d'un clic (lien en bas de chaque e-mail, ou réglages du compte) ;
--   * tout est revérifié au moment d'envoyer (rendez-vous annulé entre-temps, message lu…).
-- Les e-mails naissent dans la base (déclencheurs) et partent par la fonction envoyer-emails,
-- appelée toutes les 5 minutes. Une erreur d'e-mail ne bloque jamais l'action d'origine.
-- Migration rejouable sans risque.
-- ==================================================================

-- ------------------------------------------------------------------
-- 1. Préférences, par adresse e-mail (comptes et clients sans compte)
-- ------------------------------------------------------------------
create table if not exists public.emails_preferences (
  email text primary key,
  -- { "client_rappel": false, "pro_demain": true, "tous": false, … } ; absent : réglage par défaut.
  choix jsonb not null default '{}'::jsonb,
  -- Jeton du lien « Gérer mes e-mails » : permet de régler sans se connecter.
  jeton uuid not null unique default gen_random_uuid(),
  maj_at timestamptz not null default now(),
  constraint emails_preferences_email check (email = lower(btrim(email)) and email like '_%@_%'),
  constraint emails_preferences_choix check (jsonb_typeof(choix) = 'object')
);

-- ------------------------------------------------------------------
-- 2. File d'attente
-- ------------------------------------------------------------------
create table if not exists public.emails (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  destinataire text not null,
  pro_id uuid references public.pros(id) on delete cascade,
  rendez_vous_id uuid,
  conversation_id uuid,
  donnees jsonb not null default '{}'::jsonb,
  programme_pour timestamptz not null default now(),
  cle_unique text unique,
  -- Envois regroupés en un seul e-mail (réservations reçues par un pro…).
  cle_groupe text,
  statut text not null default 'en_attente',
  tentatives integer not null default 0,
  erreur text,
  envoye_at timestamptz,
  created_at timestamptz not null default now(),
  maj_at timestamptz not null default now(),
  constraint emails_statut check (statut in ('en_attente', 'en_cours', 'envoye', 'annule', 'ignore', 'echec')),
  constraint emails_type check (type in (
    'client_confirmation', 'client_rappel', 'client_changement', 'client_message',
    'pro_reservation', 'pro_annulation', 'pro_message', 'pro_demain'
  ))
);
create index if not exists emails_a_envoyer_idx on public.emails (programme_pour) where statut = 'en_attente';
create index if not exists emails_rendez_vous_idx on public.emails (rendez_vous_id) where rendez_vous_id is not null;
create index if not exists emails_groupe_idx on public.emails (cle_groupe) where statut = 'en_attente';

-- Personne ne lit ces tables directement : tout passe par les fonctions ci-dessous.
alter table public.emails enable row level security;
alter table public.emails_preferences enable row level security;
revoke all on public.emails, public.emails_preferences from anon, authenticated;

-- ------------------------------------------------------------------
-- 3. Préférences : valeurs par défaut et contrôle
-- ------------------------------------------------------------------

-- Choix réglables. client_saisie (réglage du pro) : confirmer par e-mail les rendez-vous qu'il saisit lui-même.
create or replace function public.email_choix_valides()
returns text[]
language sql
immutable
as $$
  select array[
    'client_confirmation', 'client_rappel', 'client_changement', 'client_message',
    'pro_reservation', 'pro_annulation', 'pro_message', 'pro_demain', 'client_saisie', 'tous'
  ];
$$;

-- Tout est actif par défaut, sauf le programme du lendemain (à demander).
create or replace function public.email_choix_defaut(p_type text)
returns boolean
language sql
immutable
as $$
  select p_type <> 'pro_demain';
$$;

create or replace function public.email_autorise(p_email text, p_type text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select case
              when ep.choix ->> 'tous' = 'false' and p_type <> 'client_saisie' then false
              else coalesce((ep.choix ->> p_type)::boolean, public.email_choix_defaut(p_type))
            end
     from public.emails_preferences ep where ep.email = lower(btrim(p_email))),
    public.email_choix_defaut(p_type)
  );
$$;

-- Ne garde que les choix connus, en booléens.
create or replace function public.email_nettoyer_choix(p_choix jsonb)
returns jsonb
language sql
immutable
as $$
  select coalesce(jsonb_object_agg(cle, valeur), '{}'::jsonb)
  from jsonb_each(case when jsonb_typeof(p_choix) = 'object' then p_choix else '{}'::jsonb end) as e(cle, valeur)
  where cle = any(public.email_choix_valides()) and jsonb_typeof(valeur) = 'boolean';
$$;

-- Ligne de préférences d'une adresse (créée au besoin), pour son jeton.
create or replace function public.email_preferences_de(p_email text)
returns public.emails_preferences
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.emails_preferences;
begin
  insert into public.emails_preferences (email) values (lower(btrim(p_email)))
  on conflict (email) do nothing;
  select * into v from public.emails_preferences where email = lower(btrim(p_email));
  return v;
end;
$$;

-- « l•••@exemple.fr »
create or replace function public.email_masque(p_email text)
returns text
language sql
immutable
as $$
  select left(split_part(p_email, '@', 1), 1) || '•••@' || split_part(p_email, '@', 2);
$$;

-- ------------------------------------------------------------------
-- 4. Mettre en file
-- ------------------------------------------------------------------
create or replace function public.email_programmer(
  p_type text,
  p_destinataire text,
  p_quand timestamptz,
  p_cle_unique text,
  p_cle_groupe text default null,
  p_pro uuid default null,
  p_rendez_vous uuid default null,
  p_conversation uuid default null,
  p_donnees jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(p_destinataire, '')));
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return; end if;
  insert into public.emails (type, destinataire, programme_pour, cle_unique, cle_groupe, pro_id, rendez_vous_id, conversation_id, donnees)
  values (p_type, v_email, coalesce(p_quand, now()), p_cle_unique, p_cle_groupe, p_pro, p_rendez_vous, p_conversation, coalesce(p_donnees, '{}'::jsonb))
  on conflict (cle_unique) do nothing;
end;
$$;

-- Annule ce qui n'est pas encore parti pour un rendez-vous.
create or replace function public.email_annuler_rendez_vous(p_rendez_vous uuid, p_types text[])
returns integer
language sql
security definer
set search_path = public
as $$
  with maj as (
    update public.emails set statut = 'annule', maj_at = now()
    where rendez_vous_id = p_rendez_vous and statut = 'en_attente' and type = any(p_types)
    returning 1
  )
  select count(*)::int from maj;
$$;

-- Rappel 24 h avant ; aucun si ce moment arrive dans moins de 12 h (réservation de dernière minute).
create or replace function public.email_moment_rappel(p_debut timestamptz)
returns timestamptz
language sql
stable
as $$
  select case when p_debut - interval '24 hours' >= now() + interval '12 hours' then p_debut - interval '24 hours' end;
$$;

-- ------------------------------------------------------------------
-- 5. Rendez-vous : confirmation, rappel, annulation, déplacement
-- ------------------------------------------------------------------
create or replace function public.emails_rendez_vous()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  rv jsonb := to_jsonb(coalesce(new, old));
  ancien jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
  v_id uuid := (rv ->> 'id')::uuid;
  v_pro record;
  v_client text;
  v_auteur uuid := auth.uid();
  v_par_pro boolean;
  v_debut timestamptz := (rv ->> 'debut')::timestamptz;
  v_ancien_debut timestamptz := coalesce((ancien ->> 'debut')::timestamptz, v_debut);
  v_rappel timestamptz;
  v_annule boolean;
  v_jamais_confirme boolean;
  v_origine timestamptz;
begin
  begin
    select p.id, p.user_id, lower(u.email) as email
      into v_pro
    from public.pros p left join auth.users u on u.id = p.user_id
    where p.id = (rv ->> 'pro_id')::uuid;
    if v_pro.id is null then return null; end if;

    v_client := nullif(lower(btrim(coalesce(rv ->> 'cliente_email', ''))), '');
    if v_client = v_pro.email then v_client := null; end if;
    v_par_pro := v_auteur is null or v_auteur = v_pro.user_id;

    if tg_op = 'INSERT' then
      if v_debut <= now() then return null; end if;

      if coalesce((rv ->> 'en_ligne')::boolean, false) then
        perform public.email_programmer('pro_reservation', v_pro.email, now() + interval '5 minutes',
          'resa:' || v_id, 'resa:' || v_pro.id, v_pro.id, v_id);
      end if;

      if v_client is not null
         and (coalesce((rv ->> 'en_ligne')::boolean, false) or public.email_autorise(v_pro.email, 'client_saisie')) then
        perform public.email_programmer('client_confirmation', v_client, now(),
          'confirmation:' || v_id, null, v_pro.id, v_id);
        v_rappel := public.email_moment_rappel(v_debut);
        if v_rappel is not null then
          perform public.email_programmer('client_rappel', v_client, v_rappel,
            'rappel:' || v_id || ':' || extract(epoch from v_debut)::bigint, null, v_pro.id, v_id,
            null, jsonb_build_object('debut', v_debut));
        end if;
      end if;
      return null;
    end if;

    -- Modification ou suppression : rien pour un rendez-vous déjà passé.
    if v_ancien_debut <= now() then return null; end if;

    v_annule := tg_op = 'DELETE'
      or (lower(coalesce(rv ->> 'statut', '')) like 'annul%' and lower(coalesce(ancien ->> 'statut', '')) not like 'annul%');

    if v_annule then
      -- Confirmation pas encore partie : le client n'a rien su, il n'y a rien à lui annoncer.
      v_jamais_confirme := public.email_annuler_rendez_vous(v_id, array['client_confirmation']) > 0;
      perform public.email_annuler_rendez_vous(v_id, array['client_rappel', 'client_changement', 'pro_reservation']);
      if v_par_pro then
        if v_client is not null and not v_jamais_confirme
           and exists (select 1 from public.emails where rendez_vous_id = v_id and type = 'client_confirmation' and statut = 'envoye') then
          perform public.email_programmer('client_changement', v_client, now(),
            'annulation:' || v_id, null, v_pro.id, null, null,
            jsonb_build_object('nature', 'annule', 'rendez_vous', rv, 'debut', v_ancien_debut));
        end if;
      else
        perform public.email_programmer('pro_annulation', v_pro.email, now() + interval '5 minutes',
          'annulation-pro:' || v_id, 'annul:' || v_pro.id, v_pro.id, null, null,
          jsonb_build_object('nature', 'annule', 'rendez_vous', rv, 'debut', v_ancien_debut));
      end if;

    elsif tg_op = 'UPDATE' and (ancien ->> 'debut') is distinct from (rv ->> 'debut') then
      -- Nouveau rappel pour le nouvel horaire.
      perform public.email_annuler_rendez_vous(v_id, array['client_rappel']);
      v_rappel := public.email_moment_rappel(v_debut);
      if v_client is not null and v_rappel is not null
         and exists (select 1 from public.emails where rendez_vous_id = v_id and type = 'client_confirmation' and statut in ('envoye', 'en_attente', 'en_cours')) then
        perform public.email_programmer('client_rappel', v_client, v_rappel,
          'rappel:' || v_id || ':' || extract(epoch from v_debut)::bigint, null, v_pro.id, v_id,
          null, jsonb_build_object('debut', v_debut));
      end if;

      if v_par_pro then
        if v_client is not null
           and exists (select 1 from public.emails where rendez_vous_id = v_id and type = 'client_confirmation' and statut = 'envoye') then
          -- Déplacé plusieurs fois de suite : un seul e-mail, avec l'horaire d'origine et le dernier.
          v_origine := coalesce(
            (select (e.donnees ->> 'ancien_debut')::timestamptz from public.emails e
             where e.rendez_vous_id = v_id and e.type = 'client_changement' and e.statut = 'en_attente'
             order by e.created_at limit 1),
            v_ancien_debut);
          update public.emails set statut = 'annule', maj_at = now()
          where rendez_vous_id = v_id and type = 'client_changement' and statut = 'en_attente';
          -- Revenu à l'horaire d'origine avant l'envoi : rien à annoncer.
          if v_origine is distinct from v_debut then
            perform public.email_programmer('client_changement', v_client, now() + interval '5 minutes',
              'deplacement:' || v_id || ':' || extract(epoch from clock_timestamp()), null, v_pro.id, v_id, null,
              jsonb_build_object('nature', 'deplace', 'ancien_debut', v_origine));
          end if;
        end if;
      else
        perform public.email_programmer('pro_annulation', v_pro.email, now() + interval '5 minutes',
          'deplacement-pro:' || v_id || ':' || extract(epoch from clock_timestamp()), 'annul:' || v_pro.id, v_pro.id, v_id, null,
          jsonb_build_object('nature', 'deplace', 'ancien_debut', v_ancien_debut));
      end if;
    end if;
  exception when others then
    -- Un e-mail ne doit jamais empêcher un rendez-vous d'être enregistré.
    raise warning 'emails_rendez_vous : %', sqlerrm;
  end;
  return null;
end;
$$;

do $$
begin
  if to_regclass('public.rendez_vous') is not null then
    drop trigger if exists emails_rendez_vous on public.rendez_vous;
    create trigger emails_rendez_vous
      after insert or update or delete on public.rendez_vous
      for each row execute function public.emails_rendez_vous();
  end if;
end $$;

-- ------------------------------------------------------------------
-- 6. Messages : seulement s'ils restent non lus
-- ------------------------------------------------------------------
create or replace function public.emails_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  c record;
  v_type text;
  v_dest text;
begin
  begin
    select cv.id, cv.client_id, p.id as pro_id, p.user_id as pro_user,
           lower(up.email) as pro_email, lower(uc.email) as client_email
      into c
    from public.conversations cv
    join public.pros p on p.id = cv.pro_id
    left join auth.users up on up.id = p.user_id
    left join auth.users uc on uc.id = cv.client_id
    where cv.id = new.conversation_id;
    if c.id is null then return null; end if;

    if new.auteur_id = c.client_id then
      v_type := 'pro_message';
      v_dest := c.pro_email;
    else
      v_type := 'client_message';
      v_dest := c.client_email;
    end if;

    -- Au plus un e-mail par conversation et par destinataire toutes les 12 heures.
    perform public.email_programmer(v_type, v_dest, now() + interval '30 minutes',
      'message:' || c.id || ':' || v_type || ':' || floor(extract(epoch from now()) / 43200)::bigint,
      null, c.pro_id, null, c.id);
  exception when others then
    raise warning 'emails_message : %', sqlerrm;
  end;
  return null;
end;
$$;

do $$
begin
  if to_regclass('public.messages') is not null then
    drop trigger if exists emails_message on public.messages;
    create trigger emails_message after insert on public.messages
      for each row execute function public.emails_message();
  end if;
end $$;

-- ------------------------------------------------------------------
-- 7. Préparation de l'envoi (appelée par la fonction envoyer-emails)
-- ------------------------------------------------------------------

-- Rendez-vous sous la forme utilisée par les modèles d'e-mails.
create or replace function public.email_rendez_vous_json(p_rv jsonb)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', p_rv ->> 'id',
    'debut', p_rv ->> 'debut',
    'fin', p_rv ->> 'fin',
    'prestation', coalesce(nullif(p_rv ->> 'prestation_nom', ''), 'Rendez-vous'),
    'prix_centimes', (p_rv ->> 'prix_centimes')::int,
    'client', coalesce(nullif(btrim(p_rv ->> 'cliente_nom'), ''), 'Un client'),
    'email', p_rv ->> 'cliente_email',
    'telephone', p_rv ->> 'cliente_telephone',
    'note', nullif(btrim(coalesce(p_rv ->> 'note', '')), ''),
    'options', coalesce(p_rv -> 'options_choisies', '[]'::jsonb),
    'en_ligne', coalesce((p_rv ->> 'en_ligne')::boolean, false)
  );
$$;

-- Atelier : nom, adresse, contact et conditions d'annulation (page publique).
create or replace function public.email_atelier_json(p_pro uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v jsonb;
begin
  if to_regclass('public.pages_publiques') is not null then
    execute $q$
      select jsonb_build_object(
        'nom', coalesce(nullif(btrim(pp.nom_atelier), ''), nullif(btrim(p.nom), ''), 'Votre professionnel'),
        'slug', coalesce(pp.slug, p.slug),
        'type_lieu', pp.type_lieu,
        'adresse', pp.adresse, 'code_postal', pp.code_postal, 'ville', coalesce(pp.ville, p.ville),
        'telephone', pp.telephone,
        'annulation_delai_heures', pp.annulation_delai_heures)
      from public.pros p left join public.pages_publiques pp on pp.pro_id = p.id
      where p.id = $1
    $q$ into v using p_pro;
  end if;
  return coalesce(v, (select jsonb_build_object('nom', coalesce(nullif(btrim(nom), ''), 'Votre professionnel'), 'slug', slug, 'ville', ville)
                      from public.pros where id = p_pro));
end;
$$;

-- Programme du lendemain : préparé une fois par jour à partir de 18 h (heure de Paris), pour les pros qui l'ont demandé.
create or replace function public.emails_preparer_programmes(p_maintenant timestamptz default now())
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_local timestamp := p_maintenant at time zone 'Europe/Paris';
  v_demain date := (v_local)::date + 1;
  r record;
begin
  if extract(hour from v_local) < 18 or to_regclass('public.rendez_vous') is null then return; end if;
  for r in
    select p.id as pro_id, lower(u.email) as email
    from public.emails_preferences ep
    join auth.users u on lower(u.email) = ep.email
    join public.pros p on p.user_id = u.id
    where ep.choix ->> 'pro_demain' = 'true' and coalesce(ep.choix ->> 'tous', 'true') <> 'false'
  loop
    if exists (
      select 1 from public.rendez_vous x
      where x.pro_id = r.pro_id and (x.debut at time zone 'Europe/Paris')::date = v_demain
        and lower(coalesce(to_jsonb(x) ->> 'statut', '')) not like 'annul%'
    ) then
      perform public.email_programmer('pro_demain', r.email, p_maintenant, 'demain:' || r.pro_id || ':' || v_demain,
        null, r.pro_id, null, null, jsonb_build_object('jour', v_demain));
    end if;
  end loop;
end;
$$;

-- Réserve jusqu'à p_limite e-mails dus, revérifie chacun, et renvoie ce qu'il faut pour les écrire.
-- Ceux d'un même groupe partent ensemble (en un seul e-mail).
create or replace function public.emails_a_envoyer(p_limite integer default 40)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.emails;
  v_sortie jsonb := '[]'::jsonb;
  v_rv jsonb;
  v_statut_rv text;
  v_valide boolean;
  v_contexte jsonb;
  v_prefs public.emails_preferences;
  v_lu timestamptz;
  v_auteur_attendu uuid;
  v_conv record;
begin
  perform public.emails_preparer_programmes();

  -- Envois bloqués (fonction interrompue) : remis en file.
  update public.emails set statut = 'en_attente', maj_at = now()
  where statut = 'en_cours' and maj_at < now() - interval '15 minutes';

  -- Ménage : historique gardé 90 jours.
  delete from public.emails where statut in ('envoye', 'annule', 'ignore', 'echec') and maj_at < now() - interval '90 days';

  for e in
    select * from public.emails x
    where x.statut = 'en_attente'
      and (x.programme_pour <= now()
           -- Un membre du groupe est dû : tout le groupe part ensemble.
           or (x.cle_groupe is not null and exists (
                 select 1 from public.emails y
                 where y.cle_groupe = x.cle_groupe and y.statut = 'en_attente' and y.programme_pour <= now())))
    order by x.programme_pour
    limit greatest(1, least(p_limite, 200))
    for update skip locked
  loop
    v_valide := public.email_autorise(e.destinataire, e.type);
    v_contexte := jsonb_build_object('atelier', public.email_atelier_json(e.pro_id));

    if v_valide and e.rendez_vous_id is not null and to_regclass('public.rendez_vous') is not null then
      select to_jsonb(x) into v_rv from public.rendez_vous x where x.id = e.rendez_vous_id;
      v_statut_rv := lower(coalesce(v_rv ->> 'statut', ''));
      if v_rv is null or v_statut_rv like 'annul%' or (v_rv ->> 'debut')::timestamptz <= now() then
        v_valide := false;
      elsif e.type = 'client_rappel' and (e.donnees ->> 'debut')::timestamptz is distinct from (v_rv ->> 'debut')::timestamptz then
        v_valide := false;
      else
        v_contexte := v_contexte || jsonb_build_object('rendez_vous', public.email_rendez_vous_json(v_rv));
      end if;
    elsif v_valide and e.donnees ? 'rendez_vous' then
      v_contexte := v_contexte || jsonb_build_object('rendez_vous', public.email_rendez_vous_json(e.donnees -> 'rendez_vous'));
    end if;

    -- Message : seulement s'il reste des messages non lus de l'autre personne.
    if v_valide and e.conversation_id is not null then
      select cv.id, cv.client_id, cv.lu_client_at, cv.lu_pro_at, p.user_id as pro_user,
             coalesce(nullif(btrim(pr.full_name), ''), 'Un client') as client_nom
        into v_conv
      from public.conversations cv
      join public.pros p on p.id = cv.pro_id
      left join public.profiles pr on pr.id = cv.client_id
      where cv.id = e.conversation_id;
      if v_conv.id is null then
        v_valide := false;
      else
        v_lu := case when e.type = 'pro_message' then v_conv.lu_pro_at else v_conv.lu_client_at end;
        v_auteur_attendu := case when e.type = 'pro_message' then v_conv.client_id else v_conv.pro_user end;
        v_contexte := v_contexte || jsonb_build_object(
          'conversation_id', v_conv.id,
          'auteur', case when e.type = 'pro_message' then v_conv.client_nom else v_contexte #>> '{atelier,nom}' end,
          'messages', coalesce((
            select jsonb_agg(jsonb_build_object('contenu', left(m.contenu, 400), 'le', m.created_at) order by m.created_at)
            from (
              select * from public.messages m
              where m.conversation_id = v_conv.id and m.auteur_id = v_auteur_attendu and m.supprime_at is null
                and (v_lu is null or m.created_at > v_lu)
              order by m.created_at desc limit 3
            ) m), '[]'::jsonb));
        if jsonb_array_length(v_contexte -> 'messages') = 0 then v_valide := false; end if;
      end if;
    end if;

    -- Programme du lendemain : la liste du jour, à jour au moment d'envoyer.
    if v_valide and e.type = 'pro_demain' then
      v_contexte := v_contexte || jsonb_build_object('jour', e.donnees ->> 'jour', 'rendez_vous', coalesce((
        select jsonb_agg(public.email_rendez_vous_json(to_jsonb(x)) order by x.debut)
        from public.rendez_vous x
        where x.pro_id = e.pro_id and (x.debut at time zone 'Europe/Paris')::date = (e.donnees ->> 'jour')::date
          and lower(coalesce(to_jsonb(x) ->> 'statut', '')) not like 'annul%'), '[]'::jsonb));
      if jsonb_array_length(v_contexte -> 'rendez_vous') = 0 then v_valide := false; end if;
    end if;

    if not v_valide then
      update public.emails
      set statut = case when public.email_autorise(e.destinataire, e.type) then 'annule' else 'ignore' end, maj_at = now()
      where id = e.id;
      continue;
    end if;

    update public.emails set statut = 'en_cours', tentatives = tentatives + 1, maj_at = now() where id = e.id;
    v_prefs := public.email_preferences_de(e.destinataire);
    v_sortie := v_sortie || jsonb_build_array(jsonb_build_object(
      'id', e.id,
      'type', e.type,
      'destinataire', e.destinataire,
      'cle_groupe', e.cle_groupe,
      'jeton', v_prefs.jeton,
      'donnees', e.donnees || v_contexte
    ));
  end loop;

  return v_sortie;
end;
$$;

-- Résultat de l'envoi : envoyé, ou nouvel essai plus tard (3 essais au plus).
create or replace function public.emails_marquer(p_ids uuid[], p_envoye boolean, p_erreur text default null)
returns void
language sql
security definer
set search_path = public
as $$
  update public.emails
  set statut = case when p_envoye then 'envoye' when tentatives >= 3 then 'echec' else 'en_attente' end,
      envoye_at = case when p_envoye then now() end,
      programme_pour = case when p_envoye then programme_pour else now() + make_interval(mins => 10 * tentatives) end,
      erreur = case when p_envoye then null else left(p_erreur, 500) end,
      maj_at = now()
  where id = any(p_ids) and statut = 'en_cours';
$$;

-- ------------------------------------------------------------------
-- 8. Préférences : par compte, ou par le lien « Gérer mes e-mails »
-- ------------------------------------------------------------------
create or replace function public.emails_mes_preferences()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v public.emails_preferences;
begin
  select lower(email) into v_email from auth.users where id = auth.uid();
  if v_email is null then raise exception 'non_connecte'; end if;
  select * into v from public.emails_preferences where email = v_email;
  return jsonb_build_object('email', v_email, 'choix', coalesce(v.choix, '{}'::jsonb));
end;
$$;

create or replace function public.emails_regler_mes_preferences(p_choix jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  select lower(email) into v_email from auth.users where id = auth.uid();
  if v_email is null then raise exception 'non_connecte'; end if;
  insert into public.emails_preferences (email, choix) values (v_email, public.email_nettoyer_choix(p_choix))
  on conflict (email) do update set choix = public.email_nettoyer_choix(p_choix), maj_at = now();
  return public.emails_mes_preferences();
end;
$$;

create or replace function public.emails_preferences_par_jeton(p_jeton uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'email', public.email_masque(ep.email),
    'choix', ep.choix,
    'pro', exists (select 1 from auth.users u join public.pros p on p.user_id = u.id where lower(u.email) = ep.email)
  )
  from public.emails_preferences ep where ep.jeton = p_jeton;
$$;

create or replace function public.emails_regler_par_jeton(p_jeton uuid, p_choix jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.emails_preferences set choix = public.email_nettoyer_choix(p_choix), maj_at = now() where jeton = p_jeton;
  if not found then raise exception 'jeton_inconnu'; end if;
  return public.emails_preferences_par_jeton(p_jeton);
end;
$$;

-- ------------------------------------------------------------------
-- 9. Droits
-- ------------------------------------------------------------------
do $$
declare
  f text;
begin
  -- Réservé à la base et à la fonction d'envoi (clé de service).
  foreach f in array array[
    'public.email_autorise(text, text)',
    'public.email_preferences_de(text)',
    'public.email_programmer(text, text, timestamptz, text, text, uuid, uuid, uuid, jsonb)',
    'public.email_annuler_rendez_vous(uuid, text[])',
    'public.emails_rendez_vous()',
    'public.emails_message()',
    'public.email_atelier_json(uuid)',
    'public.emails_preparer_programmes(timestamptz)',
    'public.emails_a_envoyer(integer)',
    'public.emails_marquer(uuid[], boolean, text)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['public.emails_a_envoyer(integer)', 'public.emails_marquer(uuid[], boolean, text)'] loop
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function %s to service_role', f);
    end if;
  end loop;

  foreach f in array array['public.emails_mes_preferences()', 'public.emails_regler_mes_preferences(jsonb)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array['public.emails_preferences_par_jeton(uuid)', 'public.emails_regler_par_jeton(uuid, jsonb)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
end $$;

-- ------------------------------------------------------------------
-- 10. Envoi toutes les 5 minutes (Supabase : pg_cron + pg_net)
--     L'adresse de la fonction et son secret sont lus dans le coffre (Vault) :
--     voir supabase/functions/envoyer-emails/README.md. Sans eux, la tâche ne fait rien.
-- ------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_cron;
    create extension if not exists pg_net;
    if exists (select 1 from cron.job where jobname = 'prestia-emails') then
      perform cron.unschedule('prestia-emails');
    end if;
    perform cron.schedule('prestia-emails', '*/5 * * * *', $job$
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'emails_url'),
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'emails_secret')),
        body := '{}'::jsonb,
        timeout_milliseconds := 55000)
      where exists (select 1 from vault.decrypted_secrets where name = 'emails_url')
        and exists (select 1 from vault.decrypted_secrets where name = 'emails_secret');
    $job$);
  end if;
exception when others then
  raise warning 'Planification des e-mails non installée : %', sqlerrm;
end $$;
