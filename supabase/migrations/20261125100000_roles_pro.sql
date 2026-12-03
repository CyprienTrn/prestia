-- ==================================================================
-- Rôle des comptes pro dans profiles.
--
-- Constat : certains profils ont été créés avec le rôle par défaut (« client ») alors que la personne
-- s'était inscrite comme pro. L'en-tête affichait alors « Mon espace » puis le retirait, et l'espace refusait l'accès.
--
-- 1. À la création d'un profil côté serveur (inscription), le rôle vient de l'inscription.
-- 2. Les profils existants des comptes pro sont corrigés.
-- Rejouable sans risque.
-- ==================================================================

-- ------------------------------------------------------------------
-- 1. Rôle à la création : celui de l'inscription, quel que soit le chemin
-- ------------------------------------------------------------------
create or replace function public.profils_proteger_role()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_inscription text;
begin
  -- Création par le serveur (déclencheur d'inscription, tableau de bord) : si aucun rôle « pro » n'est donné,
  -- on reprend celui choisi à l'inscription. Une modification par le serveur reste libre.
  if current_user <> 'authenticated' then
    if tg_op = 'INSERT' and coalesce(new.role, 'client') = 'client' then
      begin
        select u.raw_user_meta_data ->> 'role' into v_inscription from auth.users u where u.id = new.id;
        if v_inscription = 'pro' then
          new.role := 'pro';
        end if;
      exception when others then
        null; -- lecture d'auth.users impossible pour ce rôle : on garde la valeur reçue
      end;
    end if;
    return new;
  end if;

  -- Depuis l'application : le rôle ne se change jamais, et à la création il vient de l'inscription.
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
-- 2. Correction des profils existants
--    Est pro un compte qui a une fiche dans pros, ou qui s'est inscrit comme pro.
-- ------------------------------------------------------------------
create or replace function public.profils_corriger_roles()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nombre integer;
begin
  update public.profiles p
  set role = 'pro'
  where p.role is distinct from 'pro'
    and (
      exists (select 1 from public.pros where pros.user_id = p.id)
      or exists (select 1 from auth.users u where u.id = p.id and u.raw_user_meta_data ->> 'role' = 'pro')
    );
  get diagnostics v_nombre = row_count;
  return v_nombre;
end;
$$;

revoke all on function public.profils_corriger_roles() from public, anon, authenticated;

do $$
declare
  v_nombre integer := public.profils_corriger_roles();
begin
  raise notice 'Profils passés en pro : %', v_nombre;
end $$;
