-- Contagem pública agregada de leitores cadastrados em 1 consulta, sem expor dados individuais de v2_profiles.
create or replace function public.count_registered_readers()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.v2_profiles;
$$;

revoke all on function public.count_registered_readers() from public;
grant execute on function public.count_registered_readers() to anon, authenticated;
