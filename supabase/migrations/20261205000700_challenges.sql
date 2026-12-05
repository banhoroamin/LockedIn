-- ═════════════════════════════════════════════════════════════════════════════
-- LockedIn — Étape 7 : défis
-- ═════════════════════════════════════════════════════════════════════════════
-- 4 types :
--   solo_goal : chacun doit atteindre `target_seconds` sur la période ;
--   race      : le premier à atteindre `target_seconds` gagne (le défi se clôt aussitôt) ;
--   team_goal : les participants cumulent leurs heures pour atteindre `target_seconds` ;
--   streak    : tenir `daily_target_seconds` chaque jour de la période, éliminé au 1er jour raté.
-- Tables :
--   challenges              le défi (statut et résultat écrits uniquement par le serveur) ;
--   challenge_participants  invités / inscrits, rang et gain final ;
--   challenge_sessions      sessions comptées pour un défi (choix modifiable dans le récap) ;
--   challenge_messages      chat du défi.
-- Pièces : mise, gain et remboursement passent par coin_ledger, via des fonctions SQL
-- « atomiques » (tout ou rien) pour qu'on ne puisse jamais miser plus que son solde.
-- ═════════════════════════════════════════════════════════════════════════════

create type public.challenge_type as enum ('solo_goal', 'race', 'team_goal', 'streak');
create type public.challenge_status as enum ('active', 'finished', 'cancelled');
create type public.participant_status as enum ('invited', 'joined', 'declined');

create table public.challenges (
  id                    uuid primary key default gen_random_uuid(),
  creator_id            uuid not null references public.profiles (id) on delete cascade,
  name                  text not null check (char_length(name) between 2 and 60),
  description           text not null default '' check (char_length(description) <= 280),
  type                  public.challenge_type not null,
  -- objectif total (solo, course, équipe) ou objectif quotidien (série)
  target_seconds        integer not null check (target_seconds between 60 and 1000 * 3600),
  starts_at             timestamptz not null,
  ends_at               timestamptz not null,
  -- fuseau du créateur : sert à découper les jours d'un défi « série »
  timezone              text not null,
  -- catégories d'activités qui comptent (null = toutes)
  categories            public.activity_category[],
  is_public             boolean not null default false,
  join_code             text not null unique default substr(md5(gen_random_uuid()::text), 1, 10),
  stake                 integer not null default 0 check (stake between 0 and 10000),
  status                public.challenge_status not null default 'active',
  resolved_at           timestamptz,
  created_at            timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '366 days')
);

comment on table public.challenges is 'Défis entre amis (4 types). Statut/résultat écrits par le serveur.';
create index challenges_due_idx on public.challenges (ends_at) where status = 'active';

create table public.challenge_participants (
  challenge_id  uuid not null references public.challenges (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  status        public.participant_status not null default 'invited',
  invited_by    uuid references public.profiles (id) on delete set null,
  joined_at     timestamptz,
  stake_paid    integer not null default 0,
  -- résultat (rempli à la clôture)
  rank          integer,
  payout        integer not null default 0,
  is_winner     boolean not null default false,
  created_at    timestamptz not null default now(),
  primary key (challenge_id, user_id)
);
create index challenge_participants_user_idx on public.challenge_participants (user_id, status);

create table public.challenge_sessions (
  challenge_id  uuid not null references public.challenges (id) on delete cascade,
  session_id    uuid not null references public.sessions (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (challenge_id, session_id)
);
create index challenge_sessions_session_idx on public.challenge_sessions (session_id);

create table public.challenge_messages (
  id            uuid primary key default gen_random_uuid(),
  challenge_id  uuid not null references public.challenges (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  body          text not null check (char_length(body) between 1 and 500),
  deleted_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index challenge_messages_idx on public.challenge_messages (challenge_id, created_at);

-- ─── Registre des pièces : lien vers le défi ─────────────────────────────────
alter type public.coin_reason add value if not exists 'challenge_refund';
alter table public.coin_ledger
  add column challenge_id uuid references public.challenges (id) on delete set null;
-- Un seul mouvement de chaque sorte par défi et par personne (pas de double paiement).
create unique index coin_ledger_challenge_uniq
  on public.coin_ledger (user_id, challenge_id, reason) where challenge_id is not null;

-- ─── Visibilité ──────────────────────────────────────────────────────────────
-- Je vois un défi si : j'y participe (ou suis invité), je l'ai créé, il est public et je peux
-- voir son créateur (ami ou profil public), ou je suis admin.
create function public.can_view_challenge(p_challenge uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.challenges c
    where c.id = p_challenge
      and (
        c.creator_id = auth.uid()
        or public.is_admin()
        or exists (select 1 from public.challenge_participants p
                   where p.challenge_id = c.id and p.user_id = auth.uid())
        or (c.is_public and public.can_view_user(c.creator_id))
      )
  );
$$;

create function public.is_challenge_member(p_challenge uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.challenge_participants p
                 where p.challenge_id = p_challenge and p.user_id = auth.uid() and p.status = 'joined');
$$;

-- ─── Mise : rejoindre un défi (atomique) ─────────────────────────────────────
-- Vérifie le solde, passe le participant à « joined » et débite la mise.
-- Renvoie 'ok', 'closed', 'insufficient' ou 'already'.
create function public.challenge_join(p_challenge uuid, p_user uuid, p_invited_by uuid default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  c public.challenges;
  current_status public.participant_status;
  balance bigint;
begin
  -- verrou sur le profil : deux mises simultanées ne peuvent pas dépasser le solde
  perform 1 from public.profiles where id = p_user for update;
  select * into c from public.challenges where id = p_challenge for update;
  if not found or c.status <> 'active' or c.ends_at <= now() then return 'closed'; end if;

  select status into current_status from public.challenge_participants
  where challenge_id = p_challenge and user_id = p_user;
  if current_status = 'joined' then return 'already'; end if;

  if c.stake > 0 then
    select coalesce(sum(amount), 0) into balance from public.coin_ledger where user_id = p_user;
    if balance < c.stake then return 'insufficient'; end if;
    insert into public.coin_ledger (user_id, amount, reason, challenge_id, note)
    values (p_user, -c.stake, 'challenge_stake', p_challenge, c.name);
  end if;

  insert into public.challenge_participants (challenge_id, user_id, status, invited_by, joined_at, stake_paid)
  values (p_challenge, p_user, 'joined', p_invited_by, now(), c.stake)
  on conflict (challenge_id, user_id) do update
    set status = 'joined', joined_at = now(), stake_paid = c.stake;
  return 'ok';
end $$;

-- ─── Quitter un défi (avant la fin) : la mise est rendue ─────────────────────
create function public.challenge_leave(p_challenge uuid, p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  paid integer;
begin
  perform 1 from public.challenges where id = p_challenge and status = 'active' for update;
  if not found then return 'closed'; end if;
  delete from public.challenge_participants
  where challenge_id = p_challenge and user_id = p_user and status = 'joined'
  returning stake_paid into paid;
  if not found then return 'not_member'; end if;
  -- on annule le mouvement de mise (et on supprime ses sessions comptées)
  delete from public.coin_ledger
  where user_id = p_user and challenge_id = p_challenge and reason = 'challenge_stake';
  delete from public.challenge_sessions where challenge_id = p_challenge and user_id = p_user;
  return 'ok';
end $$;

-- ─── Clôture (atomique) ──────────────────────────────────────────────────────
-- Le calcul des gagnants est fait en TypeScript (src/lib/domain/challenges.ts, testé) ;
-- cette fonction écrit le résultat d'un coup, une seule fois (statut 'active' exigé).
-- p_results : [{ "user_id": "...", "rank": 1, "payout": 30, "is_winner": true }, ...]
-- p_status : 'finished' ou 'cancelled' (annulé : chacun récupère sa mise).
create function public.challenge_settle(p_challenge uuid, p_status public.challenge_status, p_results jsonb)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  c public.challenges;
  r jsonb;
begin
  update public.challenges set status = p_status, resolved_at = now()
  where id = p_challenge and status = 'active'
  returning * into c;
  if not found then return false; end if;  -- déjà clôturé par un autre appel

  for r in select * from jsonb_array_elements(p_results) loop
    update public.challenge_participants
    set rank = nullif(r ->> 'rank', '')::integer,
        payout = coalesce((r ->> 'payout')::integer, 0),
        is_winner = coalesce((r ->> 'is_winner')::boolean, false)
    where challenge_id = p_challenge and user_id = (r ->> 'user_id')::uuid and status = 'joined';

    if coalesce((r ->> 'payout')::integer, 0) > 0 then
      insert into public.coin_ledger (user_id, amount, reason, challenge_id, note)
      values ((r ->> 'user_id')::uuid, (r ->> 'payout')::integer,
              case when p_status = 'cancelled' then 'challenge_refund' else 'challenge_win' end::public.coin_reason,
              p_challenge, c.name)
      on conflict do nothing;
    end if;
  end loop;
  return true;
end $$;

-- ─── Droits ──────────────────────────────────────────────────────────────────
revoke all on public.challenges, public.challenge_participants, public.challenge_sessions,
  public.challenge_messages from anon, authenticated;
grant select on public.challenges, public.challenge_participants, public.challenge_sessions,
  public.challenge_messages to authenticated;
grant all on public.challenges, public.challenge_participants, public.challenge_sessions,
  public.challenge_messages to service_role;

revoke execute on function public.can_view_challenge(uuid) from anon, public;
revoke execute on function public.is_challenge_member(uuid) from anon, public;
grant execute on function public.can_view_challenge(uuid) to authenticated, service_role;
grant execute on function public.is_challenge_member(uuid) to authenticated, service_role;
-- Les fonctions qui touchent aux pièces : serveur uniquement (clé secrète).
revoke execute on function public.challenge_join(uuid, uuid, uuid) from anon, public, authenticated;
revoke execute on function public.challenge_leave(uuid, uuid) from anon, public, authenticated;
revoke execute on function public.challenge_settle(uuid, public.challenge_status, jsonb) from anon, public, authenticated;
grant execute on function public.challenge_join(uuid, uuid, uuid) to service_role;
grant execute on function public.challenge_leave(uuid, uuid) to service_role;
grant execute on function public.challenge_settle(uuid, public.challenge_status, jsonb) to service_role;

-- ─── Row Level Security (lecture seule pour le navigateur) ───────────────────
alter table public.challenges enable row level security;
alter table public.challenge_participants enable row level security;
alter table public.challenge_sessions enable row level security;
alter table public.challenge_messages enable row level security;

create policy "challenges: lecture si visible"
  on public.challenges for select to authenticated
  using (public.can_view_challenge(id));

create policy "challenge_participants: lecture si défi visible"
  on public.challenge_participants for select to authenticated
  using (public.can_view_challenge(challenge_id));

create policy "challenge_sessions: lecture si défi visible"
  on public.challenge_sessions for select to authenticated
  using (public.can_view_challenge(challenge_id));

-- Le chat est réservé aux participants (et à l'admin pour la modération).
create policy "challenge_messages: lecture par les participants"
  on public.challenge_messages for select to authenticated
  using (public.is_challenge_member(challenge_id) or public.is_admin()
         or exists (select 1 from public.challenges c where c.id = challenge_id and c.creator_id = auth.uid()));

-- ─── Temps réel ──────────────────────────────────────────────────────────────
alter publication supabase_realtime add table
  public.challenges, public.challenge_participants, public.challenge_sessions, public.challenge_messages;
