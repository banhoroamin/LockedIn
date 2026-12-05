-- ═════════════════════════════════════════════════════════════════════════════
-- LockedIn — Étape 8 : administration légère
-- ═════════════════════════════════════════════════════════════════════════════
-- Totaux par utilisateur pour la page /admin (appelée par le serveur avec la clé secrète,
-- après vérification que l'utilisateur connecté est admin).
create function public.admin_user_stats()
returns table (
  user_id        uuid,
  focus_seconds  bigint,
  sessions       bigint,
  last_session   timestamptz,
  devices        bigint
)
language sql stable security definer set search_path = '' as $$
  select
    p.id,
    coalesce(sum(s.focus_seconds) filter (where s.status = 'finished'), 0)::bigint,
    count(s.id) filter (where s.status = 'finished'),
    max(s.started_at),
    (select count(*) from public.push_subscriptions ps where ps.user_id = p.id)
  from public.profiles p
  left join public.sessions s on s.user_id = p.id
  group by p.id;
$$;

revoke execute on function public.admin_user_stats() from anon, public, authenticated;
grant execute on function public.admin_user_stats() to service_role;
