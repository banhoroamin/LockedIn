-- ═════════════════════════════════════════════════════════════════════════════
-- LockedIn — Étape 1 : profils, activités, avatars, sécurité de base
-- ═════════════════════════════════════════════════════════════════════════════
-- Principe de sécurité :
--   • RLS (Row Level Security) activée sur TOUTES les tables.
--   • Le client (navigateur) ne peut modifier que certaines colonnes de SON profil
--     et SES activités. Les colonnes sensibles (rôle, activation…) ne sont
--     modifiables que par le serveur (clé secrète) ou par des fonctions SQL.
-- ═════════════════════════════════════════════════════════════════════════════

create extension if not exists citext with schema extensions;

-- ─── Types énumérés ──────────────────────────────────────────────────────────
create type public.profile_visibility as enum ('friends', 'public');
create type public.user_role as enum ('user', 'admin');
-- Catégories communes à tous : elles permettent aux défis de filtrer les activités
-- (chacun crée ses propres activités, mais chaque activité appartient à une catégorie).
create type public.activity_category as enum (
  'study', 'work', 'reading', 'sport', 'code', 'creative', 'other'
);

-- ─── Profils ─────────────────────────────────────────────────────────────────
create table public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  -- @handle : minuscules, chiffres, « _ », 3 à 20 caractères. citext = unicité insensible à la casse.
  handle              extensions.citext not null unique
                      check (handle::text ~ '^[a-z0-9_]{3,20}$'),
  display_name        text not null default '' check (char_length(display_name) <= 40),
  avatar_url          text,
  avatar_color        text not null default '#7c3aed' check (avatar_color ~ '^#[0-9a-fA-F]{6}$'),
  bio                 text not null default '' check (char_length(bio) <= 160),
  timezone            text not null default 'Europe/Paris',
  daily_goal_minutes  integer not null default 120 check (daily_goal_minutes between 10 and 1440),
  visibility          public.profile_visibility not null default 'friends',
  pomodoro_defaults   jsonb not null default
    '{"focus": 25, "short_break": 5, "long_break": 15, "cycles": 4, "auto_continue": true}',
  -- Mode strict : pause automatique après X secondes hors de l'app (null = désactivé).
  strict_mode_seconds integer check (strict_mode_seconds is null or strict_mode_seconds between 5 and 600),
  equipped            jsonb not null default '{}',   -- cosmétiques portés (étape 6)
  locale              text not null default 'fr',
  -- Colonnes protégées (non modifiables par le client) :
  role                public.user_role not null default 'user',
  is_activated        boolean not null default false, -- passe à true après le code d'invitation
  is_demo             boolean not null default false, -- comptes de démo (seed)
  referred_by         uuid references public.profiles (id) on delete set null,
  onboarded_at        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

comment on table public.profiles is 'Un profil par utilisateur (créé automatiquement à l''inscription).';

-- ─── Activités ───────────────────────────────────────────────────────────────
create table public.activities (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name        text not null check (char_length(trim(name)) between 1 and 30),
  emoji       text not null default '⏱️' check (char_length(emoji) between 1 and 16),
  color       text not null default '#7c3aed' check (color ~ '^#[0-9a-fA-F]{6}$'),
  category    public.activity_category not null default 'other',
  sort_order  integer not null default 0,
  archived_at timestamptz,
  created_at  timestamptz not null default now()
);

create index activities_user_idx on public.activities (user_id, sort_order);
-- Pas deux activités actives avec le même nom pour un même utilisateur.
create unique index activities_user_name_uniq
  on public.activities (user_id, lower(name)) where archived_at is null;

-- ─── Fonctions utilitaires ───────────────────────────────────────────────────
-- « security definer » = la fonction s'exécute avec les droits de son créateur,
-- ce qui lui permet de lire `profiles` sans déclencher la RLS en boucle.

-- Mise à jour automatique de updated_at.
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- L'utilisateur courant a-t-il un compte activé (code d'invitation validé) ?
create function public.is_activated_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select p.is_activated from public.profiles p where p.id = auth.uid()),
    false
  );
$$;

-- L'utilisateur courant est-il admin ?
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select p.role = 'admin' from public.profiles p where p.id = auth.uid()),
    false
  );
$$;

-- L'utilisateur courant peut-il voir les données de `target` ?
-- Étape 1 : lui-même, l'admin, ou un profil public (activé, hors démo).
-- Étape 4 : on ajoutera « ou un ami accepté » (create or replace).
create function public.can_view_user(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select
    target = auth.uid()
    or public.is_admin()
    or (
      public.is_activated_user()
      and exists (
        select 1 from public.profiles p
        where p.id = target
          and p.is_activated
          and not p.is_demo
          and p.visibility = 'public'
      )
    );
$$;

-- Vérifie qu'un fuseau horaire existe (ex. « Europe/Paris »).
create function public.validate_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Fuseau horaire inconnu : %', new.timezone using errcode = '22023';
  end if;
  return new;
end $$;

create trigger profiles_validate before insert or update of timezone on public.profiles
  for each row execute function public.validate_profile();

-- ─── Création automatique du profil à l'inscription ──────────────────────────
-- Déclenché à chaque nouvel utilisateur dans auth.users (e-mail ou Google).
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  palette text[] := array['#7c3aed','#2563eb','#0891b2','#059669','#65a30d','#d97706','#dc2626','#db2777'];
  display text;
begin
  display := coalesce(
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'name', ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );

  insert into public.profiles (id, handle, display_name, avatar_url, avatar_color)
  values (
    new.id,
    -- pseudo provisoire, l'utilisateur choisit le sien pendant l'onboarding
    'user_' || substr(replace(new.id::text, '-', ''), 1, 8),
    left(coalesce(display, ''), 40),
    new.raw_user_meta_data ->> 'avatar_url',
    palette[1 + (abs(hashtext(new.id::text)) % array_length(palette, 1))]
  );

  -- Activités par défaut (modifiables / archivables ensuite).
  insert into public.activities (user_id, name, emoji, color, category, sort_order) values
    (new.id, 'Études',  '📚', '#7c3aed', 'study',   0),
    (new.id, 'Travail', '💼', '#2563eb', 'work',    1),
    (new.id, 'Lecture', '📖', '#059669', 'reading', 2),
    (new.id, 'Sport',   '🏋️', '#dc2626', 'sport',   3),
    (new.id, 'Code',    '💻', '#d97706', 'code',    4);

  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─── Droits au niveau des colonnes ───────────────────────────────────────────
-- Par défaut Supabase donne tous les droits aux rôles `anon` et `authenticated` ;
-- la RLS filtre les lignes, mais on restreint aussi les COLONNES modifiables.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (
  handle, display_name, avatar_url, avatar_color, bio, timezone,
  daily_goal_minutes, visibility, pomodoro_defaults, strict_mode_seconds, locale
) on public.profiles to authenticated;

revoke all on public.activities from anon, authenticated;
grant select, insert on public.activities to authenticated;
grant update (name, emoji, color, category, sort_order, archived_at)
  on public.activities to authenticated;
-- Pas de suppression d'activité : on archive (les sessions passées gardent leur activité).

-- ─── Row Level Security ──────────────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.activities enable row level security;

create policy "profiles: lecture si autorisé"
  on public.profiles for select to authenticated
  using (public.can_view_user(id));

create policy "profiles: modification de son propre profil"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "activities: lecture si autorisé"
  on public.activities for select to authenticated
  using (public.can_view_user(user_id));

create policy "activities: création pour soi (compte activé)"
  on public.activities for insert to authenticated
  with check (user_id = auth.uid() and public.is_activated_user());

create policy "activities: modification des siennes"
  on public.activities for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ─── Stockage des avatars ────────────────────────────────────────────────────
-- Bucket public en lecture (les images de profil s'affichent sans jeton),
-- chaque utilisateur n'écrit que dans son dossier « <son id>/… ».
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "avatars: envoi dans son dossier"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "avatars: lecture de ses fichiers"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "avatars: suppression de ses fichiers"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
