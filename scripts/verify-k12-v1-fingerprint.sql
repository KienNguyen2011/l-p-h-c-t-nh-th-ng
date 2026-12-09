-- Read-only V1 fingerprint. Output contains counts and hashes, no row contents.
-- JSON timestamps depend on session timezone; normalize both source and restore.
set time zone 'UTC';
with
row_counts as (
  select jsonb_build_array(
    (select count(*) from auth.users),
    (select count(*) from auth.identities),
    (select count(*) from public.admin_users),
    (select count(*) from public.student_surveys),
    (select count(*) from public.survey_settings)
  ) as value
),
row_data as (
  select jsonb_build_array(
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from auth.users x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from auth.identities x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from public.admin_users x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from public.student_surveys x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from public.survey_settings x)
  ) as value
),
columns_and_defaults as (
  select jsonb_agg(jsonb_build_array(n.nspname, c.relname, a.attname,
    a.atttypid::regtype::text, a.attnotnull, pg_get_expr(d.adbin, d.adrelid))
    order by n.nspname, c.relname, a.attnum) as value
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
  where n.nspname in ('auth', 'public', 'app_private')
    and c.relkind in ('r', 'p') and a.attnum > 0 and not a.attisdropped
),
constraints as (
  select jsonb_agg(jsonb_build_array(n.nspname, c.relname, con.conname,
    con.contype, con.convalidated, con.condeferrable, con.condeferred,
    case when con.contype = 'c' then null else pg_get_constraintdef(con.oid) end)
    order by n.nspname, c.relname, con.conname) as value
  from pg_constraint con
  join pg_class c on c.oid = con.conrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('auth', 'public', 'app_private')
),
rls as (
  select jsonb_agg(jsonb_build_array(n.nspname, c.relname,
    c.relrowsecurity, c.relforcerowsecurity) order by n.nspname, c.relname) as value
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('auth', 'public', 'app_private') and c.relkind in ('r', 'p')
),
policies as (
  select jsonb_agg(jsonb_build_array(schemaname, tablename, policyname,
    permissive, roles, cmd, qual, with_check) order by schemaname, tablename, policyname) as value
  from pg_policies where schemaname in ('auth', 'public', 'app_private')
),
functions as (
  select jsonb_agg(jsonb_build_array(n.nspname, p.proname, p.pronargs,
    p.prosrc, p.provolatile, p.prosecdef, p.proconfig)
    order by n.nspname, p.proname, p.pronargs, p.prosrc) as value
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('auth', 'public', 'app_private')
),
triggers as (
  select jsonb_agg(jsonb_build_array(n.nspname, c.relname, t.tgname,
    t.tgtype, t.tgenabled, pn.nspname, p.proname)
    order by n.nspname, c.relname, t.tgname) as value
  from pg_trigger t join pg_class c on c.oid = t.tgrelid
  join pg_namespace n on n.oid = c.relnamespace
  join pg_proc p on p.oid = t.tgfoid
  join pg_namespace pn on pn.oid = p.pronamespace
  where n.nspname in ('auth', 'public', 'app_private') and not t.tgisinternal
)
select jsonb_build_object(
  'rows', (select value from row_counts),
  'data', (select value from row_data),
  'columns', (select md5(value::text) from columns_and_defaults),
  'constraints', (select md5(value::text) from constraints),
  'rls', (select md5(value::text) from rls),
  'policies', (select md5(value::text) from policies),
  'functions', (select md5(value::text) from functions),
  'triggers', (select md5(value::text) from triggers)
)::text;
