-- Guarded bootstrap for a fresh isolated database on this laptop only.
do $$
begin
  if current_database() <> 'k12_restore_check'
      or inet_server_addr() is distinct from '127.0.0.1'::inet then
    raise exception 'Only k12_restore_check on 127.0.0.1 may run this bootstrap';
  end if;
  execute 'drop schema public cascade';
  execute 'create schema extensions';
  execute 'create extension if not exists pgcrypto with schema extensions';
  execute 'create extension if not exists "uuid-ossp" with schema extensions';
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then create role supabase_auth_admin nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then create role authenticator nologin; end if;
end $$;
