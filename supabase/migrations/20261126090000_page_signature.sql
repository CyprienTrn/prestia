-- ==================================================================
-- Formules Essentiel / Signature et page publique personnalisée.
--
-- • abonnements : formule de chaque pro. Réglée par l'administration (tableau de bord Supabase),
--   jamais depuis l'application. Le paiement viendra plus tard écrire dans cette même table.
-- • pages_signature : brouillon (modifiable par le pro, quelle que soit sa formule : il peut tout essayer)
--   et version publiée (écrite uniquement par publier_page_signature, réservée à la formule Signature).
-- • La page publique n'utilise la version publiée que tant que la formule Signature est active :
--   en cas d'arrêt, retour au mode simple, réglages conservés.
-- Rejouable sans risque.
-- ==================================================================

-- ------------------------------------------------------------------
-- 1. Formules
-- ------------------------------------------------------------------
create table if not exists public.abonnements (
  pro_id uuid primary key references public.pros(id) on delete cascade,
  formule text not null default 'essentiel',
  -- null : sans échéance ; sinon la formule cesse à cette date (fin de période payée, essai…).
  jusqua timestamptz,
  maj_at timestamptz not null default now(),
  constraint abonnements_formule check (formule in ('essentiel', 'signature'))
);

alter table public.abonnements enable row level security;
drop policy if exists "abonnements : le mien" on public.abonnements;
create policy "abonnements : le mien" on public.abonnements
  for select to authenticated
  using (pro_id in (select id from public.pros where user_id = auth.uid()));
revoke insert, update, delete on public.abonnements from anon, authenticated;
revoke all on public.abonnements from anon;

-- Formule en vigueur d'un pro (essentiel par défaut, ou après l'échéance).
create or replace function public.formule_active(p_pro_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select a.formule from public.abonnements a
     where a.pro_id = p_pro_id and (a.jusqua is null or a.jusqua > now())),
    'essentiel'
  );
$$;

-- Formule du pro connecté, avec son échéance.
create or replace function public.ma_formule()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'formule', public.formule_active(p.id),
    'jusqua', (select a.jusqua from public.abonnements a where a.pro_id = p.id)
  )
  from public.pros p
  where p.user_id = auth.uid()
  limit 1;
$$;

-- ------------------------------------------------------------------
-- 2. Page Signature : brouillon et version publiée
-- ------------------------------------------------------------------
create table if not exists public.pages_signature (
  pro_id uuid primary key references public.pros(id) on delete cascade,
  brouillon jsonb not null default '{}'::jsonb,
  publie jsonb,
  publie_at timestamptz,
  maj_at timestamptz not null default now(),
  constraint pages_signature_brouillon_objet check (jsonb_typeof(brouillon) = 'object'),
  -- Garde-fou de taille : une page reste un texte de quelques dizaines de Ko.
  constraint pages_signature_brouillon_taille check (pg_column_size(brouillon) < 200000)
);

alter table public.pages_signature enable row level security;
drop policy if exists "pages signature : la mienne" on public.pages_signature;
create policy "pages signature : la mienne" on public.pages_signature
  for all to authenticated
  using (pro_id in (select id from public.pros where user_id = auth.uid()))
  with check (pro_id in (select id from public.pros where user_id = auth.uid()));

-- Le pro n'écrit que son brouillon : la version publiée passe par publier_page_signature.
revoke all on public.pages_signature from anon, authenticated;
grant select on public.pages_signature to authenticated;
grant insert (pro_id, brouillon, maj_at) on public.pages_signature to authenticated;
grant update (brouillon, maj_at) on public.pages_signature to authenticated;

-- Publie le brouillon : formule Signature obligatoire.
create or replace function public.publier_page_signature()
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pro uuid;
  v_quand timestamptz := now();
begin
  select id into v_pro from public.pros where user_id = auth.uid() limit 1;
  if v_pro is null then
    raise exception 'pro_introuvable' using errcode = 'P0001';
  end if;
  if public.formule_active(v_pro) <> 'signature' then
    raise exception 'formule_signature_requise' using errcode = 'P0001';
  end if;

  update public.pages_signature
  set publie = brouillon, publie_at = v_quand
  where pro_id = v_pro;
  if not found then
    raise exception 'brouillon_introuvable' using errcode = 'P0001';
  end if;
  return v_quand;
end;
$$;

-- Retire la version publiée : la page repasse en mode simple. Toujours possible, quelle que soit la formule.
create or replace function public.retirer_page_signature()
returns void
language sql
security definer
set search_path = public
as $$
  update public.pages_signature
  set publie = null, publie_at = null
  where pro_id in (select id from public.pros where user_id = auth.uid());
$$;

-- Version publiée affichée aux visiteurs, seulement tant que la formule Signature est active.
create or replace function public.page_signature_publique(p_pro_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select s.publie
  from public.pages_signature s
  where s.pro_id = p_pro_id
    and s.publie is not null
    and public.formule_active(p_pro_id) = 'signature';
$$;

-- ------------------------------------------------------------------
-- 3. Demandes d'activation (en attendant le paiement en ligne)
-- ------------------------------------------------------------------
create table if not exists public.demandes_formule (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros(id) on delete cascade,
  formule text not null,
  message text not null default '',
  traitee boolean not null default false,
  created_at timestamptz not null default now(),
  constraint demandes_formule_formule check (formule in ('signature')),
  constraint demandes_formule_message check (char_length(message) <= 500)
);

alter table public.demandes_formule enable row level security;
drop policy if exists "demandes formule : les miennes" on public.demandes_formule;
create policy "demandes formule : les miennes" on public.demandes_formule
  for select to authenticated
  using (pro_id in (select id from public.pros where user_id = auth.uid()));
revoke insert, update, delete on public.demandes_formule from anon, authenticated;
revoke all on public.demandes_formule from anon;

-- Une demande par jour au plus ; renvoie la date de la demande (nouvelle ou déjà faite aujourd'hui).
create or replace function public.demander_formule(p_formule text, p_message text default '')
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pro uuid;
  v_existante timestamptz;
  v_quand timestamptz;
begin
  select id into v_pro from public.pros where user_id = auth.uid() limit 1;
  if v_pro is null then
    raise exception 'pro_introuvable' using errcode = 'P0001';
  end if;
  if public.formule_active(v_pro) = p_formule then
    raise exception 'formule_deja_active' using errcode = 'P0001';
  end if;

  select max(created_at) into v_existante
  from public.demandes_formule
  where pro_id = v_pro and formule = p_formule and created_at > now() - interval '1 day';
  if v_existante is not null then
    return v_existante;
  end if;

  insert into public.demandes_formule (pro_id, formule, message)
  values (v_pro, p_formule, left(coalesce(btrim(p_message), ''), 500))
  returning created_at into v_quand;
  return v_quand;
end;
$$;

-- ------------------------------------------------------------------
-- 4. Droits d'exécution
-- ------------------------------------------------------------------
do $$
declare
  f text;
begin
  execute 'revoke all on function public.formule_active(uuid) from public, anon, authenticated';

  foreach f in array array[
    'public.ma_formule()',
    'public.publier_page_signature()',
    'public.retirer_page_signature()',
    'public.demander_formule(text, text)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;

  execute 'revoke all on function public.page_signature_publique(uuid) from public';
  execute 'grant execute on function public.page_signature_publique(uuid) to anon, authenticated';
end $$;
