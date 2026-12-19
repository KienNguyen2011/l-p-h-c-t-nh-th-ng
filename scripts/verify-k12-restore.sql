-- Synthetic CI only: a deterministic schema and row-count fingerprint.
-- Compare this output between the running Supabase Local DB and its isolated restore.
select jsonb_build_object(
  'rows', jsonb_build_array(
    (select count(*) from auth.users),
    (select count(*) from auth.identities),
    (select count(*) from public.admin_users),
    (select count(*) from public.student_surveys),
    (select count(*) from public.student_profiles),
    (select count(*) from public.survey_settings)
  ),
  'data', jsonb_build_array(
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from auth.users x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from auth.identities x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from public.admin_users x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from public.student_surveys x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from public.student_profiles x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from public.survey_settings x)
  ),
  'columns', (
    select jsonb_agg(jsonb_build_array(n.nspname, c.relname, a.attname,
      a.atttypid::regtype::text, a.attnotnull,
      pg_get_expr(d.adbin, d.adrelid)) order by n.nspname, c.relname, a.attnum)
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    where n.nspname in ('auth', 'public', 'app_private')
      and c.relkind in ('r', 'p') and a.attnum > 0 and not a.attisdropped
  ),
  'constraints', (
    select jsonb_agg(jsonb_build_array(n.nspname, c.relname, con.conname,
      con.contype, con.convalidated, con.condeferrable, con.condeferred,
      case when con.contype = 'c' then null else pg_get_constraintdef(con.oid) end)
      order by n.nspname, c.relname, con.conname)
    from pg_constraint con
    join pg_class c on c.oid = con.conrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('auth', 'public', 'app_private')
  ),
  'rls', (
    select jsonb_agg(jsonb_build_array(n.nspname, c.relname,
      c.relrowsecurity, c.relforcerowsecurity) order by n.nspname, c.relname)
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('auth', 'public', 'app_private') and c.relkind in ('r', 'p')
  ),
  'policies', (
    select jsonb_agg(jsonb_build_array(schemaname, tablename, policyname,
      permissive, roles, cmd, qual, with_check) order by schemaname, tablename, policyname)
    from pg_policies where schemaname in ('auth', 'public', 'app_private')
  ),
  'functions', (
    select jsonb_agg(jsonb_build_array(n.nspname, p.proname,
      pg_get_function_identity_arguments(p.oid), pg_get_functiondef(p.oid))
      order by n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'app_private')
  ),
  'triggers', (
    select jsonb_agg(jsonb_build_array(n.nspname, c.relname, t.tgname,
      pg_get_triggerdef(t.oid)) order by n.nspname, c.relname, t.tgname)
    from pg_trigger t join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('auth', 'public', 'app_private') and not t.tgisinternal
  )
)::text;
