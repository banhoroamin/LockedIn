-- ═════════════════════════════════════════════════════════════════════════════
-- Droits du rôle serveur `service_role` (utilisé avec la clé SECRÈTE).
-- Les projets Supabase récents ne donnent plus automatiquement de droits sur les
-- nouvelles tables : sans ces lignes, le code serveur (activation du compte, points…)
-- reçoit « permission denied ». service_role ignore la RLS : il n'est utilisé que
-- côté serveur, après vérification de l'utilisateur.
-- ═════════════════════════════════════════════════════════════════════════════

grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Même chose, automatiquement, pour les tables créées par les migrations suivantes.
alter default privileges for role postgres in schema public
  grant all on tables to service_role;
alter default privileges for role postgres in schema public
  grant all on sequences to service_role;
alter default privileges for role postgres in schema public
  grant execute on functions to service_role;

-- Les fonctions utilitaires ne servent à rien sans être connecté : on les retire à `anon`.
revoke execute on function public.is_activated_user() from anon, public;
revoke execute on function public.is_admin() from anon, public;
revoke execute on function public.can_view_user(uuid) from anon, public;
grant execute on function public.is_activated_user() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.can_view_user(uuid) to authenticated;
