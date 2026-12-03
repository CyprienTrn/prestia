-- ==================================================================
-- Widget de réservation : la réservation de Prestia sur le site du professionnel.
--
-- • widgets_reservation : un widget par professionnel, repéré par une clé publique (celle du code
--   collé sur son site : elle ne change pas quand l'adresse de la page publique change).
--   Réglages d'affichage libres (jsonb, validés à la lecture par l'application), sites autorisés.
-- • widget_public(clé) : ce que le widget lit, sans connexion.
-- • widget_reserver(clé, …) : réserve par reserver_en_ligne (mêmes vérifications, même prix)
--   et marque le rendez-vous « widget », avec le site d'où il vient.
-- • mon_widget() / widget_enregistrer() / widget_nouvelle_cle() : l'onglet Widget de l'espace pro.
-- Rejouable sans risque.
-- ==================================================================

-- ------------------------------------------------------------------
-- 1. Table
-- ------------------------------------------------------------------
create table if not exists public.widgets_reservation (
  pro_id uuid primary key references public.pros(id) on delete cascade,
  cle text not null unique default left(replace(gen_random_uuid()::text, '-', ''), 16),
  actif boolean not null default true,
  reglages jsonb not null default '{}'::jsonb,
  -- Vide : le widget s'affiche partout. Sinon : seulement sur ces sites (et leurs sous-domaines).
  domaines text[] not null default '{}',
  created_at timestamptz not null default now(),
  maj_at timestamptz not null default now(),
  constraint widgets_cle check (cle ~ '^[a-z0-9]{12,32}$'),
  constraint widgets_reglages check (jsonb_typeof(reglages) = 'object' and pg_column_size(reglages) <= 20000),
  constraint widgets_domaines check (cardinality(domaines) <= 20)
);

alter table public.widgets_reservation enable row level security;
drop policy if exists "widget : le mien" on public.widgets_reservation;
create policy "widget : le mien" on public.widgets_reservation
  for select to authenticated
  using (pro_id in (select id from public.pros where user_id = auth.uid()));
-- Écritures par les fonctions ci-dessous uniquement.
revoke insert, update, delete on public.widgets_reservation from anon, authenticated;
revoke all on public.widgets_reservation from anon;

-- ------------------------------------------------------------------
-- 2. Provenance des rendez-vous
-- ------------------------------------------------------------------
alter table public.rendez_vous add column if not exists origine text;
alter table public.rendez_vous add column if not exists origine_site text;
-- Moment de la réservation par le widget (pour le suivi des 30 derniers jours).
alter table public.rendez_vous add column if not exists origine_le timestamptz;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'rendez_vous_origine') then
    alter table public.rendez_vous add constraint rendez_vous_origine check (origine is null or origine = 'widget');
  end if;
end $$;
create index if not exists rendez_vous_origine_idx on public.rendez_vous (pro_id, origine_le) where origine = 'widget';

-- Posée par widget_reserver le temps de la transaction : aucune mise à jour après coup,
-- donc aucun déclencheur de modification (e-mails, notifications) ne se déclenche en plus.
create or replace function public.rendez_vous_noter_origine()
returns trigger
language plpgsql
as $$
begin
  if new.origine is null and coalesce(current_setting('prestia.origine', true), '') = 'widget' then
    new.origine := 'widget';
    new.origine_site := nullif(left(coalesce(current_setting('prestia.origine_site', true), ''), 120), '');
    new.origine_le := now();
  end if;
  return new;
end;
$$;

drop trigger if exists rendez_vous_origine on public.rendez_vous;
create trigger rendez_vous_origine
  before insert on public.rendez_vous
  for each row execute function public.rendez_vous_noter_origine();

-- ------------------------------------------------------------------
-- 3. Lecture publique
-- ------------------------------------------------------------------
-- Site d'accueil réduit à son nom d'hôte : « https://www.Atelier-Lea.fr/contact » → « atelier-lea.fr ».
create or replace function public.widget_hote(p_site text)
returns text
language sql
immutable
set search_path = public
as $$
  select nullif(
    regexp_replace(
      regexp_replace(lower(btrim(coalesce(p_site, ''))), '^[a-z][a-z0-9+.-]*://', ''),
      '^www\.|[:/?#].*$', '', 'g'
    ),
    ''
  );
$$;

create or replace function public.widget_public(p_cle text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'slug', pp.slug,
    'actif', w.actif,
    'reglages', w.reglages,
    'domaines', to_jsonb(w.domaines),
    'signature', public.formule_active(w.pro_id) = 'signature'
  )
  from public.widgets_reservation w
  join public.pages_publiques pp on pp.pro_id = w.pro_id
  where w.cle = lower(btrim(coalesce(p_cle, '')))
  limit 1;
$$;

-- ------------------------------------------------------------------
-- 4. Réservation par le widget
-- ------------------------------------------------------------------
create or replace function public.widget_reserver(
  p_cle text,
  p_site text,
  p_prestation_id uuid,
  p_debut timestamptz,
  p_prenom text,
  p_nom text,
  p_email text,
  p_telephone text,
  p_note text default '',
  p_options jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_slug text;
  v_actif boolean;
  v_resultat jsonb;
begin
  select pp.slug, w.actif into v_slug, v_actif
  from public.widgets_reservation w
  join public.pages_publiques pp on pp.pro_id = w.pro_id
  where w.cle = lower(btrim(coalesce(p_cle, '')))
  limit 1;
  if v_slug is null then
    raise exception 'pro_introuvable' using errcode = 'P0001';
  end if;
  if not v_actif then
    raise exception 'widget_inactif' using errcode = 'P0001';
  end if;

  perform set_config('prestia.origine', 'widget', true);
  perform set_config('prestia.origine_site', coalesce(public.widget_hote(p_site), ''), true);
  v_resultat := public.reserver_en_ligne(v_slug, p_prestation_id, p_debut, p_prenom, p_nom, p_email, p_telephone, p_note, p_options);
  perform set_config('prestia.origine', '', true);
  perform set_config('prestia.origine_site', '', true);
  return v_resultat;
end;
$$;

-- ------------------------------------------------------------------
-- 5. Espace pro
-- ------------------------------------------------------------------
-- Widget du pro connecté (créé à la première ouverture), avec le suivi des réservations.
create or replace function public.mon_widget()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_pro uuid;
  w public.widgets_reservation;
begin
  select id into v_pro from public.pros where user_id = auth.uid() limit 1;
  if v_pro is null then
    raise exception 'pro_introuvable' using errcode = 'P0001';
  end if;
  insert into public.widgets_reservation (pro_id) values (v_pro) on conflict (pro_id) do nothing;
  select * into w from public.widgets_reservation where pro_id = v_pro;

  return jsonb_build_object(
    'cle', w.cle,
    'actif', w.actif,
    'reglages', w.reglages,
    'domaines', to_jsonb(w.domaines),
    'maj_at', w.maj_at,
    'suivi', (
      select jsonb_build_object(
        'jours30', count(*) filter (where r.origine_le > now() - interval '30 days'),
        'total', count(*),
        'montant30', coalesce(sum(r.prix_centimes) filter (where r.origine_le > now() - interval '30 days'), 0),
        'derniere', max(r.origine_le),
        'sites', coalesce((
          select jsonb_agg(jsonb_build_object('site', s.site, 'reservations', s.n) order by s.n desc, s.site)
          from (
            select r2.origine_site as site, count(*) as n
            from public.rendez_vous r2
            where r2.pro_id = v_pro and r2.origine = 'widget' and r2.origine_site is not null
            group by r2.origine_site
            order by count(*) desc
            limit 5
          ) s
        ), '[]'::jsonb)
      )
      from public.rendez_vous r
      where r.pro_id = v_pro and r.origine = 'widget' and coalesce(to_jsonb(r) ->> 'statut', '') <> 'annule'
    )
  );
end;
$$;

create or replace function public.widget_enregistrer(p_reglages jsonb, p_domaines text[], p_actif boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_pro uuid;
  v_domaines text[];
  v_brut text;
  v_hote text;
begin
  select id into v_pro from public.pros where user_id = auth.uid() limit 1;
  if v_pro is null then
    raise exception 'pro_introuvable' using errcode = 'P0001';
  end if;
  if p_reglages is null or jsonb_typeof(p_reglages) <> 'object' or pg_column_size(p_reglages) > 20000 then
    raise exception 'reglages_invalides' using errcode = 'P0001';
  end if;

  -- Sites : noms d'hôte nettoyés, sans doublon.
  v_domaines := '{}';
  foreach v_brut in array coalesce(p_domaines, '{}') loop
    v_hote := public.widget_hote(v_brut);
    if v_hote is null then continue; end if;
    if v_hote !~ '^(localhost|[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+)$' or char_length(v_hote) > 120 then
      raise exception 'domaine_invalide' using errcode = 'P0001', detail = v_brut;
    end if;
    if not v_hote = any (v_domaines) then
      v_domaines := v_domaines || v_hote;
    end if;
  end loop;
  if cardinality(v_domaines) > 20 then
    raise exception 'trop_de_domaines' using errcode = 'P0001';
  end if;

  insert into public.widgets_reservation (pro_id, reglages, domaines, actif, maj_at)
  values (v_pro, p_reglages, v_domaines, coalesce(p_actif, true), now())
  on conflict (pro_id) do update
    set reglages = excluded.reglages, domaines = excluded.domaines, actif = excluded.actif, maj_at = now();

  return jsonb_build_object('domaines', to_jsonb(v_domaines), 'maj_at', now());
end;
$$;

-- Nouvelle clé : l'ancien code cesse de fonctionner (copie indésirable de votre widget).
create or replace function public.widget_nouvelle_cle()
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_pro uuid;
  v_cle text;
begin
  select id into v_pro from public.pros where user_id = auth.uid() limit 1;
  if v_pro is null then
    raise exception 'pro_introuvable' using errcode = 'P0001';
  end if;
  update public.widgets_reservation
  set cle = left(replace(gen_random_uuid()::text, '-', ''), 16), maj_at = now()
  where pro_id = v_pro
  returning cle into v_cle;
  if v_cle is null then
    raise exception 'widget_introuvable' using errcode = 'P0001';
  end if;
  return v_cle;
end;
$$;

-- ------------------------------------------------------------------
-- 6. Droits
-- ------------------------------------------------------------------
revoke all on function public.rendez_vous_noter_origine() from public, anon, authenticated;
revoke all on function public.widget_public(text) from public;
grant execute on function public.widget_public(text) to anon, authenticated;
revoke all on function public.widget_reserver(text, text, uuid, timestamptz, text, text, text, text, text, jsonb) from public;
grant execute on function public.widget_reserver(text, text, uuid, timestamptz, text, text, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.widget_hote(text) to anon, authenticated;
do $$
declare
  f text;
begin
  foreach f in array array['public.mon_widget()', 'public.widget_enregistrer(jsonb, text[], boolean)', 'public.widget_nouvelle_cle()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
