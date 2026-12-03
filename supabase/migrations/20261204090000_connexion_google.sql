-- ==================================================================
-- Connexion avec Google (et, plus tard, d'autres fournisseurs).
--
-- À l'inscription par e-mail, le rôle (pro ou client) part dans user_metadata.role.
-- Google ne transmet rien de tel : le compte est créé en « client ». La personne choisit donc
-- son profil au retour de Google, une seule fois, avant d'utiliser l'application.
--
-- 1. profiles.role_choisi_le : date du choix, qui ne peut plus être refait ensuite.
-- 2. mon_inscription()       : le rôle actuel, et s'il reste à choisir.
-- 3. choisir_mon_role(role)  : enregistre le choix (profil et user_metadata), une seule fois.
--
-- Un compte déjà inscrit par e-mail qui se connecte avec Google (même adresse) est relié
-- automatiquement par Supabase : il garde son rôle, rien n'est demandé.
-- Rejouable sans risque.
-- ==================================================================

alter table public.profiles add column if not exists role_choisi_le timestamptz;

comment on column public.profiles.role_choisi_le is
  'Date à laquelle une personne inscrite via Google (ou un autre fournisseur) a choisi pro ou client. Ne change plus ensuite.';

-- ------------------------------------------------------------------
-- Le choix reste-t-il à faire ?
--   - compte créé par un fournisseur externe (pas par e-mail) ;
--   - aucun rôle donné à l'inscription ;
--   - pas encore de fiche pro, et pas de choix déjà enregistré.
-- Les colonnes d'auth.users sont lues dynamiquement : la fonction reste valide
-- sur une base où raw_app_meta_data n'existe pas (tests).
-- ------------------------------------------------------------------
create or replace function public.inscription_a_choisir(p_user uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_fournisseur text;
  v_role_inscription text;
  v_choisi timestamptz;
begin
  if p_user is null then
    return false;
  end if;

  select role_choisi_le into v_choisi from public.profiles where id = p_user;
  if v_choisi is not null then
    return false;
  end if;

  if exists (select 1 from public.pros where user_id = p_user) then
    return false;
  end if;

  begin
    execute 'select raw_app_meta_data ->> ''provider'', raw_user_meta_data ->> ''role'' from auth.users where id = $1'
      into v_fournisseur, v_role_inscription
      using p_user;
  exception when undefined_column then
    return false; -- base sans métadonnées d'application : comportement d'avant (pas de choix)
  end;

  return coalesce(v_fournisseur, 'email') <> 'email' and v_role_inscription is null;
end;
$$;

revoke all on function public.inscription_a_choisir(uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------
-- Pour la personne connectée : { role, a_choisir }
-- ------------------------------------------------------------------
create or replace function public.mon_inscription()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_role text;
begin
  if v_user is null then
    raise exception 'non_connecte' using errcode = 'P0001';
  end if;
  select role into v_role from public.profiles where id = v_user;
  return jsonb_build_object(
    'role', coalesce(v_role, 'client'),
    'a_choisir', public.inscription_a_choisir(v_user)
  );
end;
$$;

revoke all on function public.mon_inscription() from public, anon;
grant execute on function public.mon_inscription() to authenticated;

-- ------------------------------------------------------------------
-- Enregistre le choix : profil (créé au besoin) et user_metadata.role,
-- pour que l'application lise la même chose partout.
-- ------------------------------------------------------------------
create or replace function public.choisir_mon_role(p_role text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_nom text;
begin
  if v_user is null then
    raise exception 'non_connecte' using errcode = 'P0001';
  end if;
  if p_role is null or p_role not in ('pro', 'client') then
    raise exception 'role_invalide' using errcode = 'P0001';
  end if;
  if not public.inscription_a_choisir(v_user) then
    raise exception 'deja_choisi' using errcode = 'P0001';
  end if;

  select nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name')), '')
    into v_nom
    from auth.users u
    where u.id = v_user;

  -- Exécuté par le propriétaire de la fonction : le déclencheur profils_proteger_role laisse passer le rôle choisi.
  insert into public.profiles (id, role, full_name, role_choisi_le)
  values (v_user, p_role, v_nom, now())
  on conflict (id) do update
    set role = excluded.role,
        role_choisi_le = excluded.role_choisi_le,
        full_name = coalesce(nullif(trim(public.profiles.full_name), ''), excluded.full_name);

  -- Recopié dans user_metadata avec les valeurs de l'inscription par e-mail (« pro » ou « cliente »).
  -- Le profil reste la référence :
  -- si la base refuse cette écriture, le choix est tout de même enregistré.
  begin
    update auth.users
      set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('role', case when p_role = 'pro' then 'pro' else 'cliente' end)
      where id = v_user;
  exception when insufficient_privilege then
    null;
  end;

  return jsonb_build_object('role', p_role, 'a_choisir', false);
end;
$$;

revoke all on function public.choisir_mon_role(text) from public, anon;
grant execute on function public.choisir_mon_role(text) to authenticated;

-- ------------------------------------------------------------------
-- La date du choix ne se modifie pas depuis l'application.
-- ------------------------------------------------------------------
create or replace function public.profils_proteger_choix_role()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'UPDATE' then
      new.role_choisi_le := old.role_choisi_le;
    else
      new.role_choisi_le := null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profils_proteger_choix_role on public.profiles;
create trigger profils_proteger_choix_role
  before insert or update on public.profiles
  for each row execute function public.profils_proteger_choix_role();
