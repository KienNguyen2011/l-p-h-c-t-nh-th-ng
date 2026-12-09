-- K12 V2: chuyển tài khoản học sinh sang username + mật khẩu, không gửi email.
-- Migration bổ sung, chạy sau 20261130000001. Không sửa khảo sát hoặc Admin Auth.
begin;

alter table public.student_profiles
  add column username text,
  add column must_change_password boolean not null default false,
  add column session_valid_after timestamptz,
  add column reset_operation_id uuid,
  add column reset_started_at timestamptz,
  add constraint student_username_format_check
    check (username is null or username ~ '^[a-z][a-z0-9_]{2,23}$');
create unique index student_profiles_username_idx
  on public.student_profiles (lower(username)) where username is not null;

-- Luồng email cũ không còn được cấp quyền hoặc liên kết Auth user mới.
drop trigger if exists link_invited_student_after_auth_insert on auth.users;
drop function if exists app_private.link_invited_student();
drop function if exists public.admin_prepare_student_invitation(uuid, text, boolean);
drop function if exists public.admin_mark_student_invited(uuid);
drop function if exists public.server_activate_student(uuid);

-- Supabase createUser với app_metadata do service_role ghi. Public signup không
-- thể tự đặt app_metadata, nên không thể chiếm username đã được Admin chuẩn bị.
-- Domain nội bộ phải trùng hằng số trong src/lib/student-identity.ts.
create function app_private.link_username_student()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_username text; v_profile_id uuid;
begin
  if new.email is null or lower(new.email) !~
    '^[a-z][a-z0-9_]{2,23}@students\.lophoctinhthuong\.vercel\.app$' then
    return new;
  end if;
  v_username := split_part(lower(new.email), '@', 1);
  if coalesce(new.raw_app_meta_data ->> 'k12_profile_id', '') !~
    '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Tài khoản học sinh thiếu mã hồ sơ đáng tin cậy.';
  end if;
  v_profile_id := (new.raw_app_meta_data ->> 'k12_profile_id')::uuid;
  update public.student_profiles
     set auth_user_id = new.id, must_change_password = true
   where id = v_profile_id and username = v_username
     and auth_user_id is null and status = 'pending'
     and consent_confirmed_at is not null;
  if not found then
    raise exception 'Hồ sơ học sinh chưa sẵn sàng hoặc username đã được dùng.';
  end if;
  return new;
end;
$$;
revoke all on function app_private.link_username_student() from public, anon, authenticated;
create trigger link_username_student_after_auth_insert
  after insert on auth.users for each row execute function app_private.link_username_student();

-- Chặn cả lời gọi trực tiếp đến Supabase Auth updateUser(email).
create function app_private.prevent_student_email_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email and exists (
    select 1 from public.student_profiles
     where auth_user_id = old.id and username is not null
  ) then
    raise exception 'Không được thay đổi định danh đăng nhập học sinh.';
  end if;
  return new;
end;
$$;
revoke all on function app_private.prevent_student_email_change() from public, anon, authenticated;
create trigger prevent_student_email_change_before_auth_update
  before update of email on auth.users for each row
  execute function app_private.prevent_student_email_change();

-- Phiên cũ bị chặn ngay trong RLS, kể cả JWT chưa hết hạn. Supabase Auth
-- signOut(global) được gọi khi đổi/cấp lại mật khẩu để thu hồi refresh token.
create function app_private.current_student_session(p_auth_user_id uuid, p_after timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
     where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
       and s.user_id = p_auth_user_id
       and (p_after is null or s.created_at >= p_after)
  );
$$;
revoke all on function app_private.current_student_session(uuid, timestamptz)
  from public, anon, authenticated;
grant execute on function app_private.current_student_session(uuid, timestamptz)
  to authenticated;

create or replace function app_private.is_active_student(p_profile_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.student_profiles p
     where p.id = p_profile_id and p.auth_user_id = (select auth.uid())
       and p.status = 'active' and not p.must_change_password
       and p.reset_operation_id is null
       and app_private.current_student_session(p.auth_user_id, p.session_valid_after)
  );
$$;

create or replace function app_private.is_own_active_survey(p_survey_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.student_profiles p
     where p.survey_id = p_survey_id and p.auth_user_id = (select auth.uid())
       and app_private.is_active_student(p.id)
  );
$$;

drop policy student_profiles_own_active_read on public.student_profiles;
create policy student_profiles_own_active_read on public.student_profiles
  for select to authenticated using ((select app_private.is_active_student(id)));

-- Chỉ trả trạng thái của chính người gọi; không lộ hồ sơ trước khi đổi mật khẩu.
create function public.student_access_state()
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_profile public.student_profiles%rowtype;
begin
  select * into v_profile from public.student_profiles
   where auth_user_id = auth.uid();
  if not found or v_profile.username is null or v_profile.reset_operation_id is not null
     or not app_private.current_student_session(v_profile.auth_user_id, v_profile.session_valid_after) then
    return 'blocked';
  end if;
  if v_profile.status in ('pending', 'active') and v_profile.must_change_password then
    return 'change_password';
  end if;
  if v_profile.status = 'active' and not v_profile.must_change_password then
    return 'active';
  end if;
  return 'blocked';
end;
$$;
revoke all on function public.student_access_state() from public, anon, authenticated;
grant execute on function public.student_access_state() to authenticated;

-- Function xác minh JWT/Admin trước khi dùng service_role gọi RPC này.
create function public.server_prepare_student_account(
  p_profile_id uuid, p_username text, p_consent_confirmed boolean
)
returns text language plpgsql security definer set search_path = '' as $$
declare v_username text := lower(btrim(coalesce(p_username, '')));
  v_profile public.student_profiles%rowtype;
begin
  if v_username !~ '^[a-z][a-z0-9_]{2,23}$' then
    raise exception 'Username cần 3–24 ký tự thường, số hoặc dấu gạch dưới; bắt đầu bằng chữ.';
  end if;
  select * into v_profile from public.student_profiles where id = p_profile_id for update;
  if not found then raise exception 'Không tìm thấy hồ sơ.'; end if;
  if v_profile.status <> 'pending' or v_profile.auth_user_id is not null then
    raise exception 'Hồ sơ đã có tài khoản hoặc không ở trạng thái chờ.';
  end if;
  if v_profile.username is not null and v_profile.username <> v_username then
    raise exception 'Username đã chuẩn bị; cần kiểm tra trước khi đổi.';
  end if;
  if v_profile.consent_confirmed_at is null and not p_consent_confirmed then
    raise exception 'Cần xác nhận đã thông báo và nhận đồng ý.';
  end if;
  if exists (select 1 from auth.users
              where lower(email) = v_username || '@students.lophoctinhthuong.vercel.app') then
    raise exception 'Username đã có tài khoản Auth; không tự ghép tài khoản khác.';
  end if;
  update public.student_profiles
     set username = v_username,
         consent_confirmed_at = case when p_consent_confirmed
           then coalesce(consent_confirmed_at, now()) else consent_confirmed_at end
   where id = p_profile_id;
  return v_username;
end;
$$;
revoke all on function public.server_prepare_student_account(uuid, text, boolean)
  from public, anon, authenticated;
grant execute on function public.server_prepare_student_account(uuid, text, boolean)
  to service_role;

create function public.server_begin_student_password_change(
  p_auth_user_id uuid, p_operation_id uuid
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_profile public.student_profiles%rowtype;
begin
  select * into v_profile from public.student_profiles
   where auth_user_id = p_auth_user_id for update;
  if not found or v_profile.username is null or v_profile.status not in ('pending', 'active')
     or v_profile.reset_operation_id is not null then
    raise exception 'Hồ sơ chưa sẵn sàng hoặc mật khẩu đang được thay đổi.';
  end if;
  update public.student_profiles
     set reset_operation_id = p_operation_id, reset_started_at = now(),
         session_valid_after = clock_timestamp()
   where id = v_profile.id;
  return v_profile.id;
end;
$$;
revoke all on function public.server_begin_student_password_change(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.server_begin_student_password_change(uuid, uuid)
  to service_role;

create function public.server_abort_student_password_change(
  p_auth_user_id uuid, p_operation_id uuid
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.student_profiles
     set reset_operation_id = null, reset_started_at = null
   where auth_user_id = p_auth_user_id and reset_operation_id = p_operation_id;
  if not found then raise exception 'Thao tác đổi mật khẩu đã bị thay thế.'; end if;
end;
$$;
revoke all on function public.server_abort_student_password_change(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.server_abort_student_password_change(uuid, uuid)
  to service_role;

create function public.server_complete_student_password_change(
  p_auth_user_id uuid, p_operation_id uuid
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_profile_id uuid;
begin
  update public.student_profiles
     set status = 'active', must_change_password = false,
         activated_at = coalesce(activated_at, now()),
         joined_at = coalesce(joined_at, now()),
         session_valid_after = clock_timestamp(),
         reset_operation_id = null, reset_started_at = null
   where auth_user_id = p_auth_user_id and username is not null
     and status in ('pending', 'active') and reset_operation_id = p_operation_id
  returning id into v_profile_id;
  if v_profile_id is null then raise exception 'Hồ sơ chưa liên kết hoặc đã bị khóa.'; end if;
  return v_profile_id;
end;
$$;
revoke all on function public.server_complete_student_password_change(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.server_complete_student_password_change(uuid, uuid)
  to service_role;

-- Khóa dữ liệu trước khi Auth đổi mật khẩu. Operation ID ngăn hai lần cấp lại
-- đồng thời; thao tác treo quá 5 phút có thể thử lại an toàn.
create function public.server_begin_student_password_reset(
  p_profile_id uuid, p_operation_id uuid
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_profile public.student_profiles%rowtype;
begin
  select * into v_profile from public.student_profiles where id = p_profile_id for update;
  if not found or v_profile.auth_user_id is null or v_profile.username is null
     or v_profile.status = 'withdrawn' then
    raise exception 'Tài khoản chưa sẵn sàng để cấp lại mật khẩu.';
  end if;
  if v_profile.reset_operation_id is not null
     and v_profile.reset_started_at > now() - interval '5 minutes' then
    raise exception 'Một lần cấp lại mật khẩu đang xử lý.';
  end if;
  update public.student_profiles
     set must_change_password = true, session_valid_after = clock_timestamp(),
         reset_operation_id = p_operation_id, reset_started_at = now()
   where id = p_profile_id;
  return v_profile.auth_user_id;
end;
$$;
revoke all on function public.server_begin_student_password_reset(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.server_begin_student_password_reset(uuid, uuid)
  to service_role;

create function public.server_finish_student_password_reset(
  p_profile_id uuid, p_operation_id uuid
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.student_profiles
     set reset_operation_id = null, reset_started_at = null
   where id = p_profile_id and reset_operation_id = p_operation_id;
  if not found then raise exception 'Lần cấp lại đã bị thay thế; không phát mật khẩu cũ.'; end if;
end;
$$;
revoke all on function public.server_finish_student_password_reset(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.server_finish_student_password_reset(uuid, uuid)
  to service_role;

create or replace function public.admin_set_student_status(p_profile_id uuid, p_status text)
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
    raise exception 'Học sinh chưa đổi mật khẩu khởi tạo.';
  end if;
  update public.student_profiles set status = p_status where id = p_profile_id;
end;
$$;

commit;
