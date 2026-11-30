-- Lớp học tình thương K12 - Giai đoạn 2
-- Chạy trong SQL Editor của đúng project Supabase K12.
-- Có thể chạy lại: không DROP TABLE, không xóa câu trả lời hoặc đổi trạng thái đang mở.

begin;

create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;
grant usage on schema app_private to authenticated;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.survey_settings (
  id smallint primary key default 1 check (id = 1),
  is_open boolean not null default false,
  closed_message text not null default 'Anh chưa mở nhận khảo sát hoặc đợt khảo sát hiện tại đã kết thúc. Các em quay lại sau nhé! ❤️'
    check (char_length(btrim(closed_message)) between 1 and 500),
  updated_at timestamptz not null default now()
);

create table if not exists public.student_surveys (
  id uuid primary key default gen_random_uuid(),
  nickname text not null check (char_length(btrim(nickname)) between 1 and 60),
  daily_study_minutes smallint not null check (daily_study_minutes in (10, 15, 20)),
  math_score numeric(3,1) not null check (math_score between 0 and 10 and math_score * 2 = trunc(math_score * 2)),
  available_days text[] not null default '{}'
    check (available_days <@ array['thu-2','thu-3','thu-4','thu-5','thu-6','thu-7']::text[]
      and cardinality(available_days) <= 6 and array_position(available_days, null) is null),
  schedule_undecided boolean not null default false,
  schedule_note text not null default '' check (char_length(schedule_note) <= 500),
  weak_math_topics text[] not null default '{}'
    check (cardinality(weak_math_topics) <= 30 and char_length(array_to_string(weak_math_topics, ',')) <= 4000
      and array_position(weak_math_topics, null) is null),
  other_math_topic text not null default '' check (char_length(other_math_topic) <= 500),
  learning_difficulties text[] not null default '{}'
    check (cardinality(learning_difficulties) <= 30 and char_length(array_to_string(learning_difficulties, ',')) <= 4000
      and array_position(learning_difficulties, null) is null),
  other_difficulty text not null default '' check (char_length(other_difficulty) <= 500),
  additional_note text not null default '' check (char_length(additional_note) <= 1500),
  recruitment_statement text not null default '' check (char_length(recruitment_statement) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  schema_version smallint not null default 1 check (schema_version = 1),
  constraint student_surveys_schedule_check check (
    (schedule_undecided and cardinality(available_days) = 0)
    or (not schedule_undecided and cardinality(available_days) > 0 and schedule_note = '')
  ),
  constraint student_surveys_other_topic_selected_check check (
    other_math_topic = '' or 'Khác' = any(weak_math_topics)
  ),
  constraint student_surveys_other_difficulty_selected_check check (
    other_difficulty = '' or 'Khác' = any(learning_difficulties)
  )
);

create index if not exists student_surveys_created_at_idx
  on public.student_surveys (created_at desc);
create index if not exists student_surveys_daily_minutes_idx
  on public.student_surveys (daily_study_minutes);

insert into public.survey_settings (id, is_open)
values (1, false)
on conflict (id) do nothing;

-- Hàm đặt ở schema không được Data API expose. Hàm chạy dưới quyền owner
-- để kiểm tra admin_users mà không tạo vòng lặp RLS.
create or replace function app_private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = (select auth.uid())
  );
$$;

revoke all on function app_private.is_admin() from public, anon, authenticated;
grant execute on function app_private.is_admin() to authenticated;

create or replace function app_private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function app_private.touch_updated_at() from public, anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'survey_settings_touch_updated_at'
      and tgrelid = 'public.survey_settings'::regclass
  ) then
    create trigger survey_settings_touch_updated_at
      before update on public.survey_settings
      for each row execute function app_private.touch_updated_at();
  end if;
end;
$$;

-- Nếu project đã có policy không thuộc file này, dừng để kiểm tra thủ công.
-- Một policy cũ quá rộng có thể vô hiệu hóa các giới hạn bên dưới.
do $$
begin
  if exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename in ('admin_users', 'survey_settings', 'student_surveys')
      and policyname not in (
        'admin_users_read_self', 'survey_settings_public_read',
        'survey_settings_admin_update', 'student_surveys_insert_when_open',
        'student_surveys_admin_read', 'student_surveys_student_read_own'
      )
  ) then
    raise exception 'Unexpected RLS policy on K12 tables. Review policies before applying schema.sql.';
  end if;

  -- ALTER POLICY không đổi được lệnh (SELECT/INSERT/UPDATE) hoặc chế độ
  -- PERMISSIVE. Dừng nếu policy cùng tên đã bị tạo với kiểu khác.
  if exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and (
        (tablename = 'admin_users' and policyname = 'admin_users_read_self' and cmd <> 'SELECT')
        or (tablename = 'survey_settings' and policyname = 'survey_settings_public_read' and cmd <> 'SELECT')
        or (tablename = 'survey_settings' and policyname = 'survey_settings_admin_update' and cmd <> 'UPDATE')
        or (tablename = 'student_surveys' and policyname = 'student_surveys_insert_when_open' and cmd <> 'INSERT')
        or (tablename = 'student_surveys' and policyname = 'student_surveys_admin_read' and cmd <> 'SELECT')
        or (tablename = 'student_surveys' and policyname = 'student_surveys_student_read_own' and cmd <> 'SELECT')
      )
  ) then
    raise exception 'K12 RLS policy has an unexpected command. Review policies before applying schema.sql.';
  end if;
end;
$$;

alter table public.admin_users enable row level security;
alter table public.survey_settings enable row level security;
alter table public.student_surveys enable row level security;

-- Quyền Data API được khai báo tường minh, kể cả khi project đã tắt auto grants.
-- Học sinh chỉ được INSERT các cột khảo sát; thời điểm gửi do database đặt.
revoke all on table public.admin_users, public.survey_settings, public.student_surveys
  from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on table public.survey_settings to anon, authenticated;
grant update (is_open, closed_message) on table public.survey_settings to authenticated;
grant select on table public.admin_users to authenticated;
grant select on table public.student_surveys to authenticated;
grant insert (
  id, nickname, daily_study_minutes, math_score, available_days,
  schedule_undecided, schedule_note, weak_math_topics, other_math_topic,
  learning_difficulties, other_difficulty, additional_note,
  recruitment_statement, schema_version
) on table public.student_surveys to anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'admin_users' and policyname = 'admin_users_read_self') then
    create policy admin_users_read_self on public.admin_users
      for select to authenticated
      using (user_id = (select auth.uid()));
  else
    alter policy admin_users_read_self on public.admin_users
      to authenticated using (user_id = (select auth.uid()));
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'survey_settings' and policyname = 'survey_settings_public_read') then
    create policy survey_settings_public_read on public.survey_settings
      for select to anon, authenticated using (true);
  else
    alter policy survey_settings_public_read on public.survey_settings
      to anon, authenticated using (true);
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'survey_settings' and policyname = 'survey_settings_admin_update') then
    create policy survey_settings_admin_update on public.survey_settings
      for update to authenticated
      using ((select app_private.is_admin()))
      with check ((select app_private.is_admin()));
  else
    alter policy survey_settings_admin_update on public.survey_settings
      to authenticated
      using ((select app_private.is_admin()))
      with check ((select app_private.is_admin()));
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'student_surveys' and policyname = 'student_surveys_insert_when_open') then
    create policy student_surveys_insert_when_open on public.student_surveys
      for insert to anon, authenticated
      with check (coalesce((select is_open from public.survey_settings where id = 1), false));
  else
    alter policy student_surveys_insert_when_open on public.student_surveys
      to anon, authenticated
      with check (coalesce((select is_open from public.survey_settings where id = 1), false));
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'student_surveys' and policyname = 'student_surveys_admin_read') then
    create policy student_surveys_admin_read on public.student_surveys
      for select to authenticated
      using ((select app_private.is_admin()));
  else
    alter policy student_surveys_admin_read on public.student_surveys
      to authenticated using ((select app_private.is_admin()));
  end if;
end;
$$;

commit;
