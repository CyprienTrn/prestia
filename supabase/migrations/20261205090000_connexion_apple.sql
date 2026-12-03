-- ==================================================================
-- Connexion avec Apple.
--
-- Apple ne transmet pas le nom de la personne dans le parcours web : le compte arrive sans nom.
-- Le nom est donc saisi au retour, avec le choix du profil (ou repris de la page d'inscription).
--
-- choisir_mon_role(role)        : inchangé pour Google, qui donne le nom ;
-- choisir_mon_role(role, nom)   : enregistre aussi le nom saisi, dans le profil et user_metadata.
--
-- Nécessite 20261204090000_connexion_google.sql. Rejouable sans risque.
-- ==================================================================

-- L'ancienne version à un seul paramètre est remplacée : deux versions rendraient l'appel ambigu.
drop function if exists public.choisir_mon_role(text);

create or replace function public.choisir_mon_role(p_role text, p_nom text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_nom_saisi text := nullif(trim(regexp_replace(coalesce(p_nom, ''), '\s+', ' ', 'g')), '');
  v_nom_fournisseur text;
begin
  if v_user is null then
    raise exception 'non_connecte' using errcode = 'P0001';
  end if;
  if p_role is null or p_role not in ('pro', 'client') then
    raise exception 'role_invalide' using errcode = 'P0001';
  end if;
  if v_nom_saisi is not null and char_length(v_nom_saisi) > 80 then
    raise exception 'nom_invalide' using errcode = 'P0001';
  end if;
  if not public.inscription_a_choisir(v_user) then
    raise exception 'deja_choisi' using errcode = 'P0001';
  end if;

  select nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name')), '')
    into v_nom_fournisseur
    from auth.users u
    where u.id = v_user;

  -- Exécuté par le propriétaire de la fonction : le déclencheur profils_proteger_role laisse passer le rôle choisi.
  -- Un nom déjà présent dans le profil n'est jamais écrasé.
  insert into public.profiles (id, role, full_name, role_choisi_le)
  values (v_user, p_role, coalesce(v_nom_saisi, v_nom_fournisseur), now())
  on conflict (id) do update
    set role = excluded.role,
        role_choisi_le = excluded.role_choisi_le,
        full_name = coalesce(nullif(trim(public.profiles.full_name), ''), excluded.full_name);

  -- Recopié dans user_metadata avec les valeurs de l'inscription par e-mail (« pro » ou « cliente »),
  -- ainsi que le nom saisi quand le fournisseur n'en a pas donné.
  -- Le profil reste la référence : si la base refuse cette écriture, le choix est tout de même enregistré.
  begin
    update auth.users
      set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
        || jsonb_build_object('role', case when p_role = 'pro' then 'pro' else 'cliente' end)
        || case
             when v_nom_saisi is not null and v_nom_fournisseur is null then jsonb_build_object('full_name', v_nom_saisi)
             else '{}'::jsonb
           end
      where id = v_user;
  exception when insufficient_privilege then
    null;
  end;

  return jsonb_build_object('role', p_role, 'a_choisir', false);
end;
$$;

revoke all on function public.choisir_mon_role(text, text) from public, anon;
grant execute on function public.choisir_mon_role(text, text) to authenticated;
