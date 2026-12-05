-- ═════════════════════════════════════════════════════════════════════════════
-- LockedIn — Étape 6 : pièces, séries, badges, niveaux
-- ═════════════════════════════════════════════════════════════════════════════
-- • coin_ledger : registre de TOUS les mouvements de pièces (gains de session, badges ;
--                 plus tard mises et gains des défis). Le solde = la somme du registre.
--                 Les lignes « session » sont tenues À JOUR AUTOMATIQUEMENT par un trigger
--                 sur `sessions` (fin de session, passage en « manuelle », suppression).
-- • user_badges : badges obtenus (la liste des badges est dans le code : domain/progression.ts).
-- • sessions.streak_days : série en cours au moment de la fin de session (bonus de pièces).
-- • Fonctions de lecture : focus_days (temps par jour local, pour la série),
--   badge_stats (chiffres utiles aux badges), coin_balance (solde).
--   « auth.uid() is null » = appel par le serveur avec la clé secrète (anon n'a pas le droit
--   d'exécuter ces fonctions) ; sinon on vérifie que l'appelant peut voir ce profil.
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── Série enregistrée sur la session (pour expliquer le bonus dans le récap) ──
alter table public.sessions
  add column streak_days integer not null default 0 check (streak_days >= 0);

-- ─── Registre des pièces ─────────────────────────────────────────────────────
create type public.coin_reason as enum ('session', 'badge', 'challenge_stake', 'challenge_win', 'adjustment');

create table public.coin_ledger (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  amount      integer not null check (amount <> 0),
  reason      public.coin_reason not null,
  -- Session à l'origine du gain (supprimer la session supprime aussi ses pièces).
  session_id  uuid unique references public.sessions (id) on delete cascade,
  badge_id    text,
  note        text not null default '',
  created_at  timestamptz not null default now(),
  constraint coin_ledger_session_reason check ((reason = 'session') = (session_id is not null)),
  constraint coin_ledger_badge_reason check ((reason = 'badge') = (badge_id is not null))
);

comment on table public.coin_ledger is 'Mouvements de pièces (monnaie fictive). Solde = somme des montants.';
create index coin_ledger_user_idx on public.coin_ledger (user_id, created_at desc);
-- Un badge ne rapporte qu'une fois.
create unique index coin_ledger_badge_uniq on public.coin_ledger (user_id, badge_id) where reason = 'badge';

-- Trigger : la ligne « session » du registre suit toujours `sessions.coins_earned`.
create function public.sync_session_coins() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'finished' and new.coins_earned > 0 then
    insert into public.coin_ledger (user_id, amount, reason, session_id, created_at)
    values (new.user_id, new.coins_earned, 'session', new.id, coalesce(new.ended_at, now()))
    on conflict (session_id) do update set amount = excluded.amount;
  else
    -- 0 pièce (session manuelle, modifiée, ou pas encore finie) : pas de ligne.
    delete from public.coin_ledger where session_id = new.id;
  end if;
  return new;
end $$;

create trigger sessions_sync_coins
  after insert or update of status, coins_earned on public.sessions
  for each row execute function public.sync_session_coins();

-- Reprise de l'existant : les sessions déjà terminées avec des pièces.
insert into public.coin_ledger (user_id, amount, reason, session_id, created_at)
select s.user_id, s.coins_earned, 'session', s.id, coalesce(s.ended_at, s.created_at)
from public.sessions s
where s.status = 'finished' and s.coins_earned > 0
on conflict (session_id) do nothing;

-- ─── Badges obtenus ──────────────────────────────────────────────────────────
create table public.user_badges (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  badge_id    text not null check (badge_id ~ '^[a-z0-9_]{2,40}$'),
  -- Session qui a débloqué le badge (pour l'afficher dans le récapitulatif).
  session_id  uuid references public.sessions (id) on delete set null,
  awarded_at  timestamptz not null default now(),
  primary key (user_id, badge_id)
);

comment on table public.user_badges is 'Badges obtenus (définitions dans src/lib/domain/progression.ts).';

-- ─── Fonctions de lecture ────────────────────────────────────────────────────

-- Temps de focus par jour LOCAL (fuseau du profil) depuis `p_from`, sessions terminées
-- (manuelles comprises : elles comptent pour la série).
create function public.focus_days(p_user uuid, p_from date)
returns table (day date, focus_seconds bigint)
language sql stable security definer set search_path = '' as $$
  select (s.started_at at time zone p.timezone)::date as day, sum(s.focus_seconds)::bigint
  from public.sessions s
  join public.profiles p on p.id = s.user_id
  where s.user_id = p_user
    and (auth.uid() is null or public.can_view_user(p_user))
    and s.status = 'finished'
    -- minuit local du jour `p_from`, converti en instant UTC
    and s.started_at >= (p_from::timestamp at time zone p.timezone)
  group by 1
  order by 1;
$$;

-- Chiffres utiles pour attribuer les badges (sessions chronométrées uniquement).
create function public.badge_stats(p_user uuid)
returns table (
  timed_sessions      bigint,
  total_timed_seconds bigint,
  max_session_seconds integer,
  max_clean_seconds   integer,  -- plus longue session SANS pause manuelle / stricte
  pomodoro_sessions   bigint,
  early_sessions      bigint,   -- commencées avant 7 h (heure locale)
  late_sessions       bigint    -- commencées à 23 h ou après (heure locale)
)
language sql stable security definer set search_path = '' as $$
  select
    count(*),
    coalesce(sum(s.focus_seconds), 0)::bigint,
    coalesce(max(s.focus_seconds), 0),
    coalesce(max(s.focus_seconds) filter (
      where not exists (
        select 1 from jsonb_array_elements(s.pauses) x
        where x ->> 'reason' in ('manual', 'strict')
      )
    ), 0),
    count(*) filter (where s.mode = 'pomodoro'),
    count(*) filter (where extract(hour from s.started_at at time zone p.timezone) < 7),
    count(*) filter (where extract(hour from s.started_at at time zone p.timezone) >= 23)
  from public.sessions s
  join public.profiles p on p.id = s.user_id
  where s.user_id = p_user
    and (auth.uid() is null or public.can_view_user(p_user))
    and s.status = 'finished'
    and not s.is_manual
    and s.focus_seconds > 0;
$$;

-- Solde de pièces : visible par soi-même (et l'admin) seulement.
create function public.coin_balance(p_user uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(amount), 0)::bigint
  from public.coin_ledger
  where user_id = p_user and (p_user = auth.uid() or public.is_admin() or auth.uid() is null);
$$;

-- ─── Droits ──────────────────────────────────────────────────────────────────
revoke all on public.coin_ledger from anon, authenticated;
grant select on public.coin_ledger to authenticated;
grant all on public.coin_ledger to service_role;

revoke all on public.user_badges from anon, authenticated;
grant select on public.user_badges to authenticated;
grant all on public.user_badges to service_role;

revoke execute on function public.focus_days(uuid, date) from anon, public;
revoke execute on function public.badge_stats(uuid) from anon, public;
revoke execute on function public.coin_balance(uuid) from anon, public;
revoke execute on function public.sync_session_coins() from anon, public, authenticated;
grant execute on function public.focus_days(uuid, date) to authenticated, service_role;
grant execute on function public.badge_stats(uuid) to authenticated, service_role;
grant execute on function public.coin_balance(uuid) to authenticated, service_role;

-- ─── Row Level Security ──────────────────────────────────────────────────────
alter table public.coin_ledger enable row level security;
alter table public.user_badges enable row level security;

create policy "coin_ledger: lecture de son registre"
  on public.coin_ledger for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "user_badges: lecture si profil visible"
  on public.user_badges for select to authenticated
  using (public.can_view_user(user_id));
