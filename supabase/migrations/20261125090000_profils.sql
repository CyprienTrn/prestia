-- ==================================================================
-- Profils : chacun lit, crée et modifie sa propre ligne (nom, photo, page d'arrivée).
--
-- Corrige la photo de compte qui partait dans le stockage sans être enregistrée :
-- sans règle de modification, Supabase ne renvoie aucune erreur et ne modifie aucune ligne.
-- Rejouable sans risque. Les règles existantes sont conservées (celles-ci s'y ajoutent).
-- ==================================================================

-- ------------------------------------------------------------------
-- 1. Règles d'accès sur sa propre ligne
--    (sans effet tant que la sécurité par ligne n'est pas activée sur la table)
-- ------------------------------------------------------------------
drop policy if exists "profils : lire le sien" on public.profiles;
create policy "profils : lire le sien" on public.profiles
  for select to authenticated using (id = auth.uid());

drop policy if exists "profils : créer le sien" on public.profiles;
create policy "profils : créer le sien" on public.profiles
  for insert to authenticated with check (id = auth.uid());

drop policy if exists "profils : modifier le sien" on public.profiles;
create policy "profils : modifier le sien" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

grant select, insert, update on public.profiles to authenticated;

-- ------------------------------------------------------------------
-- 2. Le rôle ne se change pas depuis l'application
--    Une personne connectée ne peut pas se déclarer pro en modifiant son profil.
--    À la création, le rôle vient de l'inscription (user_metadata.role), client par défaut.
--    Les fonctions du serveur et le tableau de bord Supabase ne sont pas concernés.
-- ------------------------------------------------------------------
create or replace function public.profils_proteger_role()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_inscription text;
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    new.role := old.role;
  else
    v_inscription := nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'user_metadata' ->> 'role';
    new.role := case when v_inscription = 'pro' then 'pro' else 'client' end;
  end if;
  return new;
end;
$$;

drop trigger if exists profils_proteger_role on public.profiles;
create trigger profils_proteger_role
  before insert or update on public.profiles
  for each row execute function public.profils_proteger_role();

-- ------------------------------------------------------------------
-- 3. Profils manquants : créés à partir des informations d'inscription
-- ------------------------------------------------------------------
do $$
declare
  v_avec_email boolean := exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'email'
  );
begin
  execute format(
    'insert into public.profiles (id, role, full_name%s)
     select u.id,
            case when u.raw_user_meta_data ->> ''role'' = ''pro'' then ''pro'' else ''client'' end,
            nullif(btrim(u.raw_user_meta_data ->> ''full_name''), '''')%s
     from auth.users u
     where not exists (select 1 from public.profiles p where p.id = u.id)',
    case when v_avec_email then ', email' else '' end,
    case when v_avec_email then ', u.email' else '' end
  );
end $$;
