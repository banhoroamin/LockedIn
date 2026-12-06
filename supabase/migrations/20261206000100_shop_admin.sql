-- ═════════════════════════════════════════════════════════════════════════════
-- LockedIn — Boutique (phase 1) + tableau de bord admin
-- ═════════════════════════════════════════════════════════════════════════════
-- • user_items : objets achetés. Le catalogue (prix, limites) est dans le code :
--               src/lib/domain/shop.ts. Un joker de série utilisé reçoit `used_on`
--               (le jour local qu'il a protégé).
-- • profiles.accent : couleur d'accent choisie (« orange » = gratuite, par défaut).
-- • shop_buy : achat ATOMIQUE (verrou sur le profil, comme challenge_join) : vérifie la
--              limite et le solde, écrit la dépense dans coin_ledger (motif « shop ») et
--              ajoute l'objet. Appelée uniquement par le serveur (clé secrète).
-- • admin_daily_stats : chiffres par jour pour le tableau de bord admin (comptes de démo exclus).
-- ═════════════════════════════════════════════════════════════════════════════

alter type public.coin_reason add value if not exists 'shop';

-- ─── Objets achetés ──────────────────────────────────────────────────────────
create table public.user_items (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  item_id      text not null check (item_id ~ '^[a-z0-9_]{2,40}$'),
  price        integer not null check (price >= 0),
  acquired_at  timestamptz not null default now(),
  -- Joker de série : jour (local) qu'il a protégé. null = encore en réserve.
  used_on      date
);

comment on table public.user_items is 'Objets de la boutique (catalogue dans src/lib/domain/shop.ts).';
create index user_items_user_idx on public.user_items (user_id, item_id);
-- Un même jour ne peut être protégé qu'une fois (deux chargements de page simultanés
-- ne consomment pas deux jokers).
create unique index user_items_used_on_uniq on public.user_items (user_id, used_on) where used_on is not null;

-- ─── Couleur d'accent ────────────────────────────────────────────────────────
alter table public.profiles
  add column accent text not null default 'orange' check (accent ~ '^[a-z0-9_]{2,40}$');

-- ─── Achat atomique ──────────────────────────────────────────────────────────
-- Renvoie 'ok', 'max_owned' (limite atteinte) ou 'insufficient' (pas assez de pièces).
create function public.shop_buy(p_user uuid, p_item text, p_price integer, p_max_owned integer)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  owned   integer;
  balance bigint;
begin
  if p_price < 0 or p_max_owned < 1 then raise exception 'paramètres invalides'; end if;
  -- Même verrou que challenge_join : deux dépenses simultanées passent l'une après l'autre.
  perform 1 from public.profiles where id = p_user for update;
  if not found then raise exception 'profil introuvable'; end if;

  select count(*) into owned
  from public.user_items
  where user_id = p_user and item_id = p_item and used_on is null;
  if owned >= p_max_owned then return 'max_owned'; end if;

  select coalesce(sum(amount), 0) into balance from public.coin_ledger where user_id = p_user;
  if balance < p_price then return 'insufficient'; end if;

  if p_price > 0 then
    insert into public.coin_ledger (user_id, amount, reason, note)
    values (p_user, -p_price, 'shop', p_item);
  end if;
  insert into public.user_items (user_id, item_id, price) values (p_user, p_item, p_price);
  return 'ok';
end $$;

-- ─── Tableau de bord admin : chiffres par jour (fuseau de l'admin) ─────────────
create function public.admin_daily_stats(p_days integer, p_timezone text)
returns table (
  day            date,
  active_users   bigint,
  sessions       bigint,
  focus_seconds  bigint,
  new_users      bigint,
  coins_earned   bigint,
  coins_spent    bigint,
  notif_sent     bigint,
  notif_failed   bigint
)
language sql stable security definer set search_path = '' as $$
  with bounds as (
    select (now() at time zone p_timezone)::date - (p_days - 1) as first_day,
           (now() at time zone p_timezone)::date as last_day
  ),
  since as (
    -- minuit local du premier jour, en instant UTC
    select (b.first_day::timestamp at time zone p_timezone) as t from bounds b
  ),
  days as (
    select generate_series(b.first_day, b.last_day, interval '1 day')::date as day from bounds b
  ),
  real_users as (select id from public.profiles where not is_demo),
  s as (
    select (x.started_at at time zone p_timezone)::date as day,
           count(*) as n, count(distinct x.user_id) as u, sum(x.focus_seconds) as f
    from public.sessions x
    where x.status = 'finished' and x.started_at >= (select t from since)
      and x.user_id in (select id from real_users)
    group by 1
  ),
  nu as (
    select (p.created_at at time zone p_timezone)::date as day, count(*) as n
    from public.profiles p
    where not p.is_demo and p.created_at >= (select t from since)
    group by 1
  ),
  c as (
    select (l.created_at at time zone p_timezone)::date as day,
           coalesce(sum(l.amount) filter (where l.amount > 0), 0) as earned,
           coalesce(-sum(l.amount) filter (where l.reason::text = 'shop'), 0) as spent
    from public.coin_ledger l
    where l.created_at >= (select t from since) and l.user_id in (select id from real_users)
    group by 1
  ),
  n as (
    select (o.send_at at time zone p_timezone)::date as day,
           count(*) filter (where o.sent_at is not null) as sent,
           count(*) filter (where o.sent_at is null and o.attempts >= 3) as failed
    from public.notification_outbox o
    where o.send_at >= (select t from since) and o.send_at <= now()
    group by 1
  )
  select d.day,
         coalesce(s.u, 0)::bigint, coalesce(s.n, 0)::bigint, coalesce(s.f, 0)::bigint,
         coalesce(nu.n, 0)::bigint,
         coalesce(c.earned, 0)::bigint, coalesce(c.spent, 0)::bigint,
         coalesce(n.sent, 0)::bigint, coalesce(n.failed, 0)::bigint
  from days d
  left join s on s.day = d.day
  left join nu on nu.day = d.day
  left join c on c.day = d.day
  left join n on n.day = d.day
  order by d.day;
$$;

-- ─── Tableau de bord admin : totaux (comptes de démo exclus) ─────────────────
create function public.admin_overview()
returns table (
  members          bigint,  -- comptes activés
  active_7d        bigint,  -- membres avec au moins une session terminée sur 7 jours
  active_30d       bigint,
  focus_7d         bigint,  -- secondes de focus sur 7 jours
  coins_total      bigint,  -- pièces en circulation (somme des soldes)
  coins_spent_shop bigint,  -- pièces dépensées en boutique depuis le début
  jokers_stock     bigint,
  jokers_used      bigint
)
language sql stable security definer set search_path = '' as $$
  with real_users as (select id from public.profiles where not is_demo)
  select
    (select count(*) from public.profiles where not is_demo and is_activated),
    (select count(distinct user_id) from public.sessions
      where status = 'finished' and started_at >= now() - interval '7 days' and user_id in (select id from real_users)),
    (select count(distinct user_id) from public.sessions
      where status = 'finished' and started_at >= now() - interval '30 days' and user_id in (select id from real_users)),
    (select coalesce(sum(focus_seconds), 0) from public.sessions
      where status = 'finished' and started_at >= now() - interval '7 days' and user_id in (select id from real_users))::bigint,
    (select coalesce(sum(amount), 0) from public.coin_ledger where user_id in (select id from real_users))::bigint,
    (select coalesce(-sum(amount), 0) from public.coin_ledger where reason::text = 'shop' and user_id in (select id from real_users))::bigint,
    (select count(*) from public.user_items where item_id = 'streak_freeze' and used_on is null and user_id in (select id from real_users)),
    (select count(*) from public.user_items where item_id = 'streak_freeze' and used_on is not null and user_id in (select id from real_users));
$$;

-- ─── Droits ──────────────────────────────────────────────────────────────────
revoke all on public.user_items from anon, authenticated;
grant select on public.user_items to authenticated;
grant all on public.user_items to service_role;

revoke execute on function public.shop_buy(uuid, text, integer, integer) from anon, public, authenticated;
grant execute on function public.shop_buy(uuid, text, integer, integer) to service_role;
revoke execute on function public.admin_daily_stats(integer, text) from anon, public, authenticated;
grant execute on function public.admin_daily_stats(integer, text) to service_role;
revoke execute on function public.admin_overview() from anon, public, authenticated;
grant execute on function public.admin_overview() to service_role;

-- ─── Row Level Security ──────────────────────────────────────────────────────
alter table public.user_items enable row level security;

create policy "user_items: lecture de ses objets"
  on public.user_items for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
