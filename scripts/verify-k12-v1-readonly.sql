-- Chỉ đọc metadata và số hàng của đúng Supabase Production K12.
-- Chạy trước và sau migration V2; không trả dữ liệu cá nhân.
select current_database() as database_name,
       current_setting('server_version') as postgres_version,
       (select count(*) from auth.users) as auth_users,
       (select count(*) from auth.identities) as auth_identities,
       (select count(*) from public.admin_users) as admin_rows,
       (select count(*) from public.student_surveys) as survey_rows,
       (select count(*) from public.survey_settings) as settings_rows,
       (select is_open from public.survey_settings where id = 1) as survey_is_open;

select table_name, count(*) as column_count,
       string_agg(column_name, ', ' order by ordinal_position) as column_names
from information_schema.columns
where table_schema = 'public'
  and table_name in ('admin_users', 'student_surveys', 'survey_settings')
group by table_name
order by table_name;

select tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('admin_users', 'student_surveys', 'survey_settings')
order by tablename, policyname;

select relname, relrowsecurity, relforcerowsecurity
from pg_class
where oid in ('public.admin_users'::regclass,
              'public.student_surveys'::regclass,
              'public.survey_settings'::regclass)
order by relname;

select tgrelid::regclass::text as table_name, tgname as trigger_name
from pg_trigger
where not tgisinternal
  and tgrelid in ('public.admin_users'::regclass,
                  'public.student_surveys'::regclass,
                  'public.survey_settings'::regclass)
order by table_name, trigger_name;
