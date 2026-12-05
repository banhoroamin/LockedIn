-- ═════════════════════════════════════════════════════════════════════════════
-- LockedIn — Étape 2 : sessions de concentration
-- ═════════════════════════════════════════════════════════════════════════════
-- Une session = une ligne. Son déroulé est stocké dans deux colonnes JSON :
--   • segments : périodes où le chrono tourne, de type « focus » ou « break »
--                (pause prévue d'un Pomodoro) : [{kind, start, end, phase}]
--   • pauses   : interruptions : [{reason, start, end}]
--                reason = manual (bouton Pause), strict (mode strict), phase_end
--                (fin de bloc Pomodoro sans enchaînement automatique, non pénalisée)
-- Seul le temps des segments « focus » compte comme temps de concentration.
-- Toutes les écritures passent par le serveur (clé secrète) : le navigateur ne peut
-- que LIRE les sessions, ce qui empêche de s'ajouter du temps ou des pièces.
-- ═════════════════════════════════════════════════════════════════════════════

create type public.session_mode as enum ('stopwatch', 'pomodoro');
create type public.session_status as enum ('running', 'paused', 'finished');

create table public.sessions (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.profiles (id) on delete cascade,
  activity_id         uuid not null references public.activities (id) on delete restrict,
  note                text not null default '' check (char_length(note) <= 280),
  mode                public.session_mode not null default 'stopwatch',
  status              public.session_status not null default 'running',
  started_at          timestamptz not null default now(),
  ended_at            timestamptz,
  -- Chrono libre : durée cible facultative (alarme quand elle est atteinte).
  target_seconds      integer check (target_seconds is null or target_seconds between 60 and 43200),
  -- Pomodoro : réglages figés au démarrage + phase en cours.
  pomodoro_config     jsonb,
  pomodoro_phase      text check (pomodoro_phase in ('focus', 'short_break', 'long_break')),
  phase_seq           integer not null default 0,  -- numéro de la phase en cours (0, 1, 2…)
  focus_blocks_done   integer not null default 0,  -- blocs de focus terminés
  segments            jsonb not null default '[]',
  pauses              jsonb not null default '[]',
  -- Totaux calculés à la fin de la session (en secondes).
  focus_seconds       integer not null default 0 check (focus_seconds >= 0),
  break_seconds       integer not null default 0 check (break_seconds >= 0),
  is_manual           boolean not null default false, -- ajoutée ou modifiée à la main
  tab_exits           integer not null default 0 check (tab_exits >= 0),
  away_seconds        integer not null default 0 check (away_seconds >= 0),
  last_interaction_at timestamptz not null default now(),
  coins_earned        integer not null default 0 check (coins_earned >= 0),
  -- Compteur de versions : évite que deux appareils s'écrasent mutuellement.
  version             integer not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  constraint sessions_max_12h check (focus_seconds + break_seconds <= 43200),
  constraint sessions_end_after_start check (ended_at is null or ended_at >= started_at),
  constraint sessions_finished_has_end check ((status = 'finished') = (ended_at is not null))
);

comment on table public.sessions is 'Sessions de concentration (chrono libre, Pomodoro ou ajout manuel).';

-- Une seule session en cours (running ou paused) par utilisateur.
create unique index sessions_one_active_per_user
  on public.sessions (user_id) where status <> 'finished';
create index sessions_user_started_idx on public.sessions (user_id, started_at desc);
create index sessions_activity_idx on public.sessions (activity_id);

create trigger sessions_updated_at before update on public.sessions
  for each row execute function public.set_updated_at();

-- ─── Droits ──────────────────────────────────────────────────────────────────
revoke all on public.sessions from anon, authenticated;
grant select on public.sessions to authenticated;   -- lecture seule pour le navigateur
grant all on public.sessions to service_role;       -- écritures par le serveur

alter table public.sessions enable row level security;

create policy "sessions: lecture si autorisé"
  on public.sessions for select to authenticated
  using (public.can_view_user(user_id));
