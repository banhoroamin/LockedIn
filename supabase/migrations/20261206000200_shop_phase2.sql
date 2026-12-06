-- ═════════════════════════════════════════════════════════════════════════════
-- LockedIn — Boutique, phase 2 : personnaliser son profil
-- ═════════════════════════════════════════════════════════════════════════════
-- Objets « équipés » sur le profil (id d'objet de src/lib/domain/shop.ts, null = rien) :
-- • title         : titre affiché sous le nom (profil, classement, fil, défis) ;
-- • avatar_frame  : cadre autour de la photo ;
-- • recap_effect  : animation de l'écran de fin de session (visible par soi seulement) ;
-- • share_theme   : thème de l'image partagée.
-- Ces colonnes ne sont PAS modifiables par l'utilisateur directement (pas de « grant update ») :
-- le serveur vérifie d'abord que l'objet a été acheté.
-- Le classement renvoie aussi le titre et le cadre.
-- ═════════════════════════════════════════════════════════════════════════════

alter table public.profiles
  add column title        text check (title ~ '^[a-z0-9_]{2,40}$'),
  add column avatar_frame text check (avatar_frame ~ '^[a-z0-9_]{2,40}$'),
  add column recap_effect text check (recap_effect ~ '^[a-z0-9_]{2,40}$'),
  add column share_theme  text check (share_theme ~ '^[a-z0-9_]{2,40}$');

-- ─── Classement : + titre et cadre (le type de retour change → on recrée) ──────
drop function public.leaderboard(text, timestamptz, timestamptz);

create function public.leaderboard(p_scope text, p_from timestamptz, p_to timestamptz)
returns table (
  user_id       uuid,
  handle        text,
  display_name  text,
  avatar_url    text,
  avatar_color  text,
  title         text,
  avatar_frame  text,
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
    p.title,
    p.avatar_frame,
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
  order by 8 desc, p.handle
  limit 100;
$$;

comment on function public.leaderboard(text, timestamptz, timestamptz) is
  'Classement par temps de focus chronométré (amis ou global) sur une période.';

revoke execute on function public.leaderboard(text, timestamptz, timestamptz) from anon, public;
grant execute on function public.leaderboard(text, timestamptz, timestamptz) to authenticated, service_role;
