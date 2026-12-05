-- ═════════════════════════════════════════════════════════════════════════════
-- LockedIn — Étape 5 : classements
-- ═════════════════════════════════════════════════════════════════════════════
-- Une seule fonction, calculée dans la base (pas besoin d'envoyer toutes les sessions
-- au serveur Next.js) :
--   leaderboard('friends', début, fin) → moi + mes amis
--   leaderboard('global',  début, fin) → tous les profils PUBLICS (hors comptes de démo)
-- Règles :
--   • seul le temps de focus des sessions TERMINÉES et CHRONOMÉTRÉES compte
--     (les sessions ajoutées à la main sont exclues des classements) ;
--   • une session compte pour la période où elle a COMMENCÉ ;
--   • un profil « amis seulement » n'apparaît jamais dans le classement global,
--     même pour lui-même.
-- « security definer » : la fonction lit les sessions de tout le monde, mais ne renvoie
-- que des totaux, et uniquement pour les personnes que l'appelant a le droit de voir.
-- ═════════════════════════════════════════════════════════════════════════════

create function public.leaderboard(p_scope text, p_from timestamptz, p_to timestamptz)
returns table (
  user_id       uuid,
  handle        text,
  display_name  text,
  avatar_url    text,
  avatar_color  text,
  focus_seconds bigint,
  sessions      bigint
)
language sql stable security definer set search_path = '' as $$
  with members as (
    select p.id
    from public.profiles p
    where public.is_activated_user()
      and p_scope in ('friends', 'global')
      and p.is_activated
      and (
        (p_scope = 'friends' and (p.id = auth.uid() or public.are_friends(auth.uid(), p.id)))
        or (p_scope = 'global' and p.visibility = 'public' and not p.is_demo)
      )
  )
  select
    p.id,
    p.handle::text,
    p.display_name,
    p.avatar_url,
    p.avatar_color,
    coalesce(sum(s.focus_seconds), 0)::bigint,
    count(s.id)::bigint
  from members m
  join public.profiles p on p.id = m.id
  left join public.sessions s
    on s.user_id = p.id
   and s.status = 'finished'
   and not s.is_manual
   and s.started_at >= p_from
   and s.started_at < p_to
  group by p.id
  order by 6 desc, p.handle
  limit 100;
$$;

comment on function public.leaderboard(text, timestamptz, timestamptz) is
  'Classement par temps de focus chronométré (amis ou global) sur une période.';

revoke execute on function public.leaderboard(text, timestamptz, timestamptz) from anon, public;
grant execute on function public.leaderboard(text, timestamptz, timestamptz) to authenticated, service_role;

-- Accélère le calcul : sessions terminées d'un utilisateur, par date de début.
create index sessions_finished_user_started_idx
  on public.sessions (user_id, started_at)
  where status = 'finished' and not is_manual;
