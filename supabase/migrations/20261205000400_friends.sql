-- ═════════════════════════════════════════════════════════════════════════════
-- LockedIn — Étape 4 : amis, statut en direct, fil d'activité, réactions
-- ═════════════════════════════════════════════════════════════════════════════
-- • friendships : une ligne par couple d'utilisateurs (demande en attente ou amitié).
--                 Refuser, annuler ou retirer un ami = supprimer la ligne.
-- • reactions   : un emoji (parmi une liste fixe) posé par un ami sur une session.
-- • Le fil d'activité n'a pas de table : ce sont les sessions terminées des amis.
-- • Le statut en direct : les sessions en cours des amis, diffusées par Supabase Realtime.
-- Écritures uniquement par le serveur (clé secrète) ; le navigateur ne fait que LIRE.
-- ═════════════════════════════════════════════════════════════════════════════

create type public.friendship_status as enum ('pending', 'accepted');

create table public.friendships (
  id            uuid primary key default gen_random_uuid(),
  requester_id  uuid not null references public.profiles (id) on delete cascade,
  addressee_id  uuid not null references public.profiles (id) on delete cascade,
  status        public.friendship_status not null default 'pending',
  created_at    timestamptz not null default now(),
  accepted_at   timestamptz,
  constraint friendships_not_self check (requester_id <> addressee_id),
  constraint friendships_accepted_has_date check ((status = 'accepted') = (accepted_at is not null))
);

comment on table public.friendships is 'Demandes d''ami (pending) et amitiés (accepted).';

-- Une seule ligne par paire, quel que soit le sens de la demande.
create unique index friendships_pair_uniq on public.friendships (
  least(requester_id, addressee_id), greatest(requester_id, addressee_id)
);
create index friendships_addressee_idx on public.friendships (addressee_id, status);
create index friendships_requester_idx on public.friendships (requester_id, status);

create table public.reactions (
  session_id  uuid not null references public.sessions (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  emoji       text not null check (emoji in ('🔥', '💪', '👏', '🎉', '🧠')),
  created_at  timestamptz not null default now(),
  primary key (session_id, user_id, emoji)
);

comment on table public.reactions is 'Réactions (emoji) des amis sur les sessions terminées.';
create index reactions_user_idx on public.reactions (user_id);

-- ─── Fonctions ───────────────────────────────────────────────────────────────

-- `a` et `b` sont-ils amis (demande acceptée) ?
create function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and least(f.requester_id, f.addressee_id) = least(a, b)
      and greatest(f.requester_id, f.addressee_id) = greatest(a, b)
  );
$$;

-- Nouvelle version : on ajoute « ou un ami accepté ».
create or replace function public.can_view_user(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select
    target = auth.uid()
    or public.is_admin()
    or (
      public.is_activated_user()
      and (
        public.are_friends(auth.uid(), target)
        or exists (
          select 1 from public.profiles p
          where p.id = target
            and p.is_activated
            and not p.is_demo
            and p.visibility = 'public'
        )
      )
    );
$$;

-- L'utilisateur courant peut-il voir la session `sid` (donc ses réactions) ?
create function public.can_view_session(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.sessions s
    where s.id = sid and public.can_view_user(s.user_id)
  );
$$;

-- ─── Droits ──────────────────────────────────────────────────────────────────
revoke all on public.friendships from anon, authenticated;
grant select on public.friendships to authenticated;
grant all on public.friendships to service_role;

revoke all on public.reactions from anon, authenticated;
grant select on public.reactions to authenticated;
grant all on public.reactions to service_role;

revoke execute on function public.are_friends(uuid, uuid) from anon, public;
revoke execute on function public.can_view_session(uuid) from anon, public;
grant execute on function public.are_friends(uuid, uuid) to authenticated, service_role;
grant execute on function public.can_view_session(uuid) to authenticated, service_role;

-- ─── Row Level Security ──────────────────────────────────────────────────────
alter table public.friendships enable row level security;
alter table public.reactions enable row level security;

create policy "friendships: lecture de celles qui me concernent"
  on public.friendships for select to authenticated
  using (auth.uid() in (requester_id, addressee_id) or public.is_admin());

create policy "reactions: lecture si la session est visible"
  on public.reactions for select to authenticated
  using (public.can_view_session(session_id));

-- ─── Temps réel ──────────────────────────────────────────────────────────────
-- Supabase Realtime envoie au navigateur les changements de ces tables
-- (en respectant la RLS : chacun ne reçoit que ce qu'il a le droit de lire).
alter publication supabase_realtime add table public.sessions;
alter publication supabase_realtime add table public.friendships;
alter publication supabase_realtime add table public.reactions;
