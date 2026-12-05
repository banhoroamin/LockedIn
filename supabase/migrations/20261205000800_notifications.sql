-- ═════════════════════════════════════════════════════════════════════════════
-- LockedIn — Étape 8 : notifications push (Web Push)
-- ═════════════════════════════════════════════════════════════════════════════
-- • push_subscriptions    : un « abonnement » par appareil (fourni par le navigateur).
-- • notification_settings : un interrupteur par type de notification + heure du rappel.
-- • notification_outbox   : file d'envoi. Chaque notification y est d'abord écrite
--                           (avec une heure d'envoi), puis envoyée par le serveur.
--                           `dedup_key` (unique) empêche d'envoyer deux fois la même chose.
-- Tout est écrit par le serveur (clé secrète) ; le navigateur lit seulement ses réglages.
-- ═════════════════════════════════════════════════════════════════════════════

create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text not null default '',
  created_at  timestamptz not null default now(),
  last_used_at timestamptz
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

create table public.notification_settings (
  user_id       uuid primary key references public.profiles (id) on delete cascade,
  timer         boolean not null default true,   -- fin de bloc Pomodoro / durée cible, « toujours là ? »
  reminder      boolean not null default true,   -- rappel quotidien si l'objectif n'est pas atteint
  reminder_time time not null default '20:00',
  streak        boolean not null default true,   -- série en danger
  friends       boolean not null default true,   -- demandes d'ami, encouragements
  leaderboard   boolean not null default true,   -- un ami t'a dépassé au classement
  challenges    boolean not null default true,   -- invitation, fin proche, résultat
  updated_at    timestamptz not null default now()
);

create type public.notification_kind as enum (
  'timer', 'still_there', 'reminder', 'streak', 'friend_request', 'friend_accepted',
  'encourage', 'overtaken', 'challenge_invite', 'challenge_ending', 'challenge_result', 'test'
);

create table public.notification_outbox (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        public.notification_kind not null,
  title       text not null,
  body        text not null default '',
  url         text not null default '/',
  -- lien vers une session (pour annuler les alertes de chrono à la pause / à la fin)
  session_id  uuid references public.sessions (id) on delete cascade,
  send_at     timestamptz not null default now(),
  sent_at     timestamptz,
  attempts    integer not null default 0,
  dedup_key   text unique,
  created_at  timestamptz not null default now()
);
create index notification_outbox_due_idx on public.notification_outbox (send_at) where sent_at is null;
create index notification_outbox_session_idx on public.notification_outbox (session_id) where sent_at is null;

-- ─── Droits ──────────────────────────────────────────────────────────────────
revoke all on public.push_subscriptions, public.notification_settings, public.notification_outbox
  from anon, authenticated;
grant select on public.notification_settings to authenticated;
grant all on public.push_subscriptions, public.notification_settings, public.notification_outbox
  to service_role;

alter table public.push_subscriptions enable row level security;
alter table public.notification_settings enable row level security;
alter table public.notification_outbox enable row level security;

create policy "notification_settings: lecture des siens"
  on public.notification_settings for select to authenticated
  using (user_id = auth.uid());
-- push_subscriptions et notification_outbox : aucune politique = invisibles pour le navigateur.

-- ─── Ménage : on garde 30 jours de notifications envoyées ────────────────────
create function public.purge_notification_outbox() returns void
language sql security definer set search_path = '' as $$
  delete from public.notification_outbox
  where sent_at is not null and sent_at < now() - interval '30 days';
$$;
revoke execute on function public.purge_notification_outbox() from anon, public, authenticated;
grant execute on function public.purge_notification_outbox() to service_role;
