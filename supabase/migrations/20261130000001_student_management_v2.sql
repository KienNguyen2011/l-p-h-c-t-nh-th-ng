-- K12 V2.0. Chỉ chạy sau khi đã sao lưu và được chủ project chấp thuận.
-- Migration thêm cấu trúc mới; không sửa câu trả lời khảo sát hoặc survey_settings.
begin;

create sequence app_private.student_code_seq start with 1;

create table public.student_profiles (
  id uuid primary key default gen_random_uuid(),
  student_code text not null unique
    default ('K12-' || lpad(nextval('app_private.student_code_seq')::text, 6, '0')),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  survey_id uuid unique references public.student_surveys(id) on delete restrict,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 60),
  full_name text check (full_name is null or char_length(btrim(full_name)) between 1 and 120),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'suspended', 'withdrawn')),
  baseline_math_score numeric(3,1)
    check (baseline_math_score is null or (baseline_math_score between 0 and 10
      and baseline_math_score * 2 = trunc(baseline_math_score * 2))),
  baseline_daily_minutes smallint not null check (baseline_daily_minutes in (10, 15, 20)),
  available_days text[] not null default '{}'
    check (available_days <@ array['thu-2','thu-3','thu-4','thu-5','thu-6','thu-7']::text[]),
  invite_email text check (invite_email is null or char_length(invite_email) between 3 and 254),
  consent_confirmed_at timestamptz,
  invite_sent_at timestamptz,
  activated_at timestamptz,
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint baseline_from_survey_check check (
    (survey_id is null and baseline_math_score is null)
    or (survey_id is not null and baseline_math_score is not null)
  )
);
create unique index student_profiles_invite_email_idx
  on public.student_profiles (lower(invite_email)) where invite_email is not null;
create index student_profiles_status_idx on public.student_profiles (status, created_at desc);

create table public.learning_goals (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.student_profiles(id) on delete restrict,
  target_minutes smallint not null check (target_minutes in (10, 15, 20)),
  short_term_goal text not null default '' check (char_length(short_term_goal) <= 500),
  long_term_goal text not null default '' check (char_length(long_term_goal) <= 1000),
  priority_topics text[] not null default '{}'
    check (cardinality(priority_topics) <= 30 and array_position(priority_topics, null) is null),
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.learning_sessions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.student_profiles(id) on delete restrict,
  study_date date not null default ((now() at time zone 'Asia/Ho_Chi_Minh')::date),
  duration_minutes smallint not null check (duration_minutes between 1 and 180),
  target_minutes_at_time smallint not null check (target_minutes_at_time in (10, 15, 20)),
  completed_exercises smallint not null default 0 check (completed_exercises between 0 and 500),
  quiz_score numeric(4,2) check (quiz_score is null or quiz_score between 0 and 10),
  topic text check (topic is null or char_length(btrim(topic)) between 1 and 150),
  source text not null default 'teacher' check (source in ('teacher', 'lesson_system')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index learning_sessions_profile_date_idx
  on public.learning_sessions (profile_id, study_date desc, created_at desc);

create table public.topic_progress (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.student_profiles(id) on delete restrict,
  topic text not null check (char_length(btrim(topic)) between 1 and 150),
  assessed_score numeric(4,2) not null check (assessed_score between 0 and 10),
  assessment_kind text not null default 'teacher'
    check (assessment_kind in ('teacher', 'quiz', 'exercise')),
  assessed_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index topic_progress_profile_time_idx
  on public.topic_progress (profile_id, assessed_at desc);

create table public.teacher_notes (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.student_profiles(id) on delete restrict,
  content text not null check (char_length(btrim(content)) between 1 and 3000),
  visibility text not null default 'internal'
    check (visibility in ('internal', 'student')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index teacher_notes_profile_time_idx
  on public.teacher_notes (profile_id, created_at desc);

create trigger student_profiles_touch_updated_at before update on public.student_profiles
  for each row execute function app_private.touch_updated_at();
create trigger learning_goals_touch_updated_at before update on public.learning_goals
  for each row execute function app_private.touch_updated_at();
create trigger learning_sessions_touch_updated_at before update on public.learning_sessions
  for each row execute function app_private.touch_updated_at();
create trigger topic_progress_touch_updated_at before update on public.topic_progress
  for each row execute function app_private.touch_updated_at();
create trigger teacher_notes_touch_updated_at before update on public.teacher_notes
  for each row execute function app_private.touch_updated_at();

create function app_private.snapshot_session_goal()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select target_minutes into new.target_minutes_at_time
  from public.learning_goals where profile_id = new.profile_id;
  if new.target_minutes_at_time is null then
    raise exception 'Hồ sơ chưa có mục tiêu luyện tập.';
  end if;
  return new;
end;
$$;
revoke all on function app_private.snapshot_session_goal() from public, anon, authenticated;
create trigger learning_sessions_snapshot_goal before insert on public.learning_sessions
  for each row execute function app_private.snapshot_session_goal();

create function app_private.validate_session_date()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.study_date > (now() at time zone 'Asia/Ho_Chi_Minh')::date then
    raise exception 'Ngày học không được ở tương lai.';
  end if;
  return new;
end;
$$;
revoke all on function app_private.validate_session_date() from public, anon, authenticated;
create trigger learning_sessions_validate_date
  before insert or update of study_date on public.learning_sessions
  for each row execute function app_private.validate_session_date();

-- Auth tạo user trong một transaction. Trigger liên kết user với hồ sơ đã được
-- Admin chuẩn bị theo email; lỗi liên kết khiến thao tác tạo Auth thất bại.
create function app_private.link_invited_student()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is not null then
    update public.student_profiles
       set auth_user_id = new.id
     where invite_email = lower(new.email)
       and auth_user_id is null
       and status = 'pending'
       and consent_confirmed_at is not null;
  end if;
  return new;
end;
$$;
revoke all on function app_private.link_invited_student() from public, anon, authenticated;
create trigger link_invited_student_after_auth_insert
  after insert on auth.users for each row execute function app_private.link_invited_student();

create function app_private.is_active_student(p_profile_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.student_profiles
     where id = p_profile_id and auth_user_id = (select auth.uid()) and status = 'active'
  );
$$;
revoke all on function app_private.is_active_student(uuid) from public, anon, authenticated;
grant execute on function app_private.is_active_student(uuid) to authenticated;

create function app_private.is_own_active_survey(p_survey_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.student_profiles
     where survey_id = p_survey_id and auth_user_id = (select auth.uid()) and status = 'active'
  );
$$;
revoke all on function app_private.is_own_active_survey(uuid) from public, anon, authenticated;
grant execute on function app_private.is_own_active_survey(uuid) to authenticated;

alter table public.student_profiles enable row level security;
alter table public.learning_goals enable row level security;
alter table public.learning_sessions enable row level security;
alter table public.topic_progress enable row level security;
alter table public.teacher_notes enable row level security;

revoke all on table public.student_profiles, public.learning_goals,
  public.learning_sessions, public.topic_progress, public.teacher_notes
  from public, anon, authenticated;
grant select on table public.student_profiles, public.learning_goals,
  public.learning_sessions, public.topic_progress, public.teacher_notes to authenticated;
-- Data API có thể đã tắt auto-grants; Function cần đọc hai bảng này bằng
-- Secret Key. BYPASSRLS không thay thế quyền SELECT cấp cho service_role.
grant usage on schema public to service_role;
grant select on table public.admin_users, public.student_profiles to service_role;
grant update (target_minutes, short_term_goal, long_term_goal, priority_topics)
  on public.learning_goals to authenticated;
grant insert (profile_id, study_date, duration_minutes, completed_exercises,
  quiz_score, topic, source, created_by) on public.learning_sessions to authenticated;
grant update (study_date, duration_minutes, completed_exercises, quiz_score, topic)
  on public.learning_sessions to authenticated;
grant insert (profile_id, topic, assessed_score, assessment_kind, assessed_at, created_by)
  on public.topic_progress to authenticated;
grant update (topic, assessed_score, assessment_kind, assessed_at)
  on public.topic_progress to authenticated;
grant insert (profile_id, content, visibility, created_by)
  on public.teacher_notes to authenticated;
grant update (content, visibility) on public.teacher_notes to authenticated;

create policy student_profiles_admin_read on public.student_profiles
  for select to authenticated using ((select app_private.is_admin()));
create policy student_profiles_own_active_read on public.student_profiles
  for select to authenticated
  using (auth_user_id = (select auth.uid()) and status = 'active');

create policy learning_goals_admin_read on public.learning_goals
  for select to authenticated using ((select app_private.is_admin()));
create policy learning_goals_own_read on public.learning_goals
  for select to authenticated using ((select app_private.is_active_student(profile_id)));
create policy learning_goals_admin_update on public.learning_goals
  for update to authenticated using ((select app_private.is_admin()))
  with check ((select app_private.is_admin()));

create policy learning_sessions_admin_read on public.learning_sessions
  for select to authenticated using ((select app_private.is_admin()));
create policy learning_sessions_own_read on public.learning_sessions
  for select to authenticated using ((select app_private.is_active_student(profile_id)));
create policy learning_sessions_admin_insert on public.learning_sessions
  for insert to authenticated with check ((select app_private.is_admin()));
create policy learning_sessions_admin_update on public.learning_sessions
  for update to authenticated using ((select app_private.is_admin()))
  with check ((select app_private.is_admin()));

create policy topic_progress_admin_read on public.topic_progress
  for select to authenticated using ((select app_private.is_admin()));
create policy topic_progress_own_read on public.topic_progress
  for select to authenticated using ((select app_private.is_active_student(profile_id)));
create policy topic_progress_admin_insert on public.topic_progress
  for insert to authenticated with check ((select app_private.is_admin()));
create policy topic_progress_admin_update on public.topic_progress
  for update to authenticated using ((select app_private.is_admin()))
  with check ((select app_private.is_admin()));

create policy teacher_notes_admin_read on public.teacher_notes
  for select to authenticated using ((select app_private.is_admin()));
create policy teacher_notes_own_published_read on public.teacher_notes
  for select to authenticated
  using (visibility = 'student' and (select app_private.is_active_student(profile_id)));
create policy teacher_notes_admin_insert on public.teacher_notes
  for insert to authenticated with check ((select app_private.is_admin()));
create policy teacher_notes_admin_update on public.teacher_notes
  for update to authenticated using ((select app_private.is_admin()))
  with check ((select app_private.is_admin()));

-- Bảng khảo sát vẫn giữ nguyên; chỉ thêm quyền đọc đúng khảo sát đã liên kết.
create policy student_surveys_student_read_own on public.student_surveys
  for select to authenticated using ((select app_private.is_own_active_survey(id)));

create function public.admin_approve_survey(p_survey_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_survey public.student_surveys%rowtype; v_profile_id uuid;
begin
  if not app_private.is_admin() then raise exception 'Không có quyền Admin.' using errcode = '42501'; end if;
  select * into v_survey from public.student_surveys where id = p_survey_id for key share;
  if not found then raise exception 'Không tìm thấy khảo sát.'; end if;
  insert into public.student_profiles
    (survey_id, nickname, baseline_math_score, baseline_daily_minutes, available_days)
  values (v_survey.id, v_survey.nickname, v_survey.math_score,
    v_survey.daily_study_minutes, v_survey.available_days)
  on conflict (survey_id) do nothing returning id into v_profile_id;
  if v_profile_id is null then
    select id into v_profile_id from public.student_profiles where survey_id = p_survey_id;
  end if;
  insert into public.learning_goals (profile_id, target_minutes, priority_topics, updated_by)
  values (v_profile_id, v_survey.daily_study_minutes, v_survey.weak_math_topics, auth.uid())
  on conflict (profile_id) do nothing;
  return v_profile_id;
end;
$$;

create function public.admin_create_student_manual(
  p_nickname text, p_minutes smallint, p_full_name text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_profile_id uuid;
begin
  if not app_private.is_admin() then raise exception 'Không có quyền Admin.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_nickname, ''))) not between 1 and 60
     or p_minutes not in (10, 15, 20) then
    raise exception 'Nickname hoặc thời lượng không hợp lệ.';
  end if;
  insert into public.student_profiles (nickname, full_name, baseline_daily_minutes)
  values (btrim(p_nickname), nullif(btrim(p_full_name), ''), p_minutes)
  returning id into v_profile_id;
  insert into public.learning_goals (profile_id, target_minutes, updated_by)
  values (v_profile_id, p_minutes, auth.uid());
  return v_profile_id;
end;
$$;

create function public.admin_update_student_profile(
  p_profile_id uuid, p_nickname text, p_full_name text default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare v_nickname text := btrim(coalesce(p_nickname, ''));
  v_full_name text := nullif(btrim(p_full_name), '');
begin
  if not app_private.is_admin() then raise exception 'Không có quyền Admin.' using errcode = '42501'; end if;
  if char_length(v_nickname) not between 1 and 60
     or (v_full_name is not null and char_length(v_full_name) > 120) then
    raise exception 'Nickname hoặc họ tên không hợp lệ.';
  end if;
  update public.student_profiles
     set nickname = v_nickname, full_name = v_full_name
   where id = p_profile_id;
  if not found then raise exception 'Không tìm thấy hồ sơ.'; end if;
end;
$$;

create function public.admin_prepare_student_invitation(
  p_profile_id uuid, p_email text, p_consent_confirmed boolean default false
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(btrim(coalesce(p_email, '')));
  v_profile public.student_profiles%rowtype; v_auth_id uuid;
begin
  if not app_private.is_admin() then raise exception 'Không có quyền Admin.' using errcode = '42501'; end if;
  if char_length(v_email) not between 3 and 254
     or v_email !~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$' then
    raise exception 'Email không hợp lệ.';
  end if;
  select * into v_profile from public.student_profiles where id = p_profile_id for update;
  if not found then raise exception 'Không tìm thấy hồ sơ.'; end if;
  if v_profile.status <> 'pending' then raise exception 'Chỉ mời hồ sơ chờ kích hoạt.'; end if;
  -- Cố định email ngay từ lần chuẩn bị đầu tiên. Một lời mời đang gửi qua
  -- Auth không thể giữ khóa DB, nên đổi email ở đây sẽ gây gửi sai người.
  if v_profile.invite_email is not null and v_profile.invite_email <> v_email then
    raise exception 'Email đã được chuẩn bị cho hồ sơ. Cần kiểm tra thủ công trước khi đổi.';
  end if;
  if v_profile.consent_confirmed_at is null and not p_consent_confirmed then
    raise exception 'Cần xác nhận đã thông báo và nhận đồng ý trước khi mời.';
  end if;
  if v_profile.auth_user_id is not null and v_profile.invite_email is distinct from v_email then
    raise exception 'Hồ sơ đã liên kết với email khác.';
  end if;
  v_auth_id := v_profile.auth_user_id;
  if v_auth_id is null then
    if exists (select 1 from auth.users where lower(email) = v_email) then
      raise exception 'Email đã có tài khoản Auth. Không tự liên kết tài khoản khác.';
    end if;
  end if;
  update public.student_profiles
     set invite_email = v_email,
         auth_user_id = v_auth_id,
         consent_confirmed_at = case when p_consent_confirmed
           then coalesce(consent_confirmed_at, now()) else consent_confirmed_at end
   where id = p_profile_id;
  return v_auth_id;
end;
$$;

create function public.admin_mark_student_invited(p_profile_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app_private.is_admin() then raise exception 'Không có quyền Admin.' using errcode = '42501'; end if;
  update public.student_profiles set invite_sent_at = now()
   where id = p_profile_id and status = 'pending'
     and invite_email is not null and auth_user_id is not null;
  if not found then raise exception 'Lời mời chưa được liên kết với tài khoản Auth.'; end if;
end;
$$;

create function public.admin_set_student_status(p_profile_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_profile public.student_profiles%rowtype;
begin
  if not app_private.is_admin() then raise exception 'Không có quyền Admin.' using errcode = '42501'; end if;
  if p_status not in ('active', 'suspended', 'withdrawn') then
    raise exception 'Trạng thái không hợp lệ.';
  end if;
  select * into v_profile from public.student_profiles where id = p_profile_id for update;
  if not found then raise exception 'Không tìm thấy hồ sơ.'; end if;
  if p_status = 'active' and (v_profile.auth_user_id is null or v_profile.activated_at is null) then
    raise exception 'Học sinh chưa xác nhận email và đặt mật khẩu.';
  end if;
  update public.student_profiles set status = p_status where id = p_profile_id;
end;
$$;

-- Chỉ Vercel Function dùng khóa server gọi sau khi Supabase Auth đã đặt mật khẩu.
create function public.server_activate_student(p_auth_user_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user auth.users%rowtype; v_profile_id uuid;
begin
  select * into v_user from auth.users where id = p_auth_user_id;
  if not found or v_user.email_confirmed_at is null then
    raise exception 'Email chưa được xác nhận.';
  end if;
  update public.student_profiles
     set status = 'active',
         activated_at = coalesce(activated_at, now()),
         joined_at = coalesce(joined_at, now())
   where auth_user_id = p_auth_user_id
     and invite_email = lower(v_user.email)
     and status in ('pending', 'active')
  returning id into v_profile_id;
  if v_profile_id is null then raise exception 'Hồ sơ chưa liên kết hoặc đã bị khóa.'; end if;
  return v_profile_id;
end;
$$;

revoke all on function public.admin_approve_survey(uuid),
  public.admin_create_student_manual(text, smallint, text),
  public.admin_update_student_profile(uuid, text, text),
  public.admin_prepare_student_invitation(uuid, text, boolean),
  public.admin_mark_student_invited(uuid),
  public.admin_set_student_status(uuid, text),
  public.server_activate_student(uuid) from public, anon, authenticated;
grant execute on function public.admin_approve_survey(uuid),
  public.admin_create_student_manual(text, smallint, text),
  public.admin_update_student_profile(uuid, text, text),
  public.admin_prepare_student_invitation(uuid, text, boolean),
  public.admin_mark_student_invited(uuid),
  public.admin_set_student_status(uuid, text) to authenticated;
grant execute on function public.server_activate_student(uuid) to service_role;

commit;
