-- GoTrue Admin createUser ghi app_metadata sau INSERT auth.users ở một số bản.
-- Dùng nonce một lần trong raw_user_meta_data tại INSERT; user_metadata tự sửa
-- được nhưng không thể đoán nonce chưa từng gửi ra client. Quyền sau liên kết
-- vẫn chỉ dựa trên Auth UUID, trạng thái hồ sơ và RLS.
begin;

alter table public.student_profiles add column account_link_nonce uuid;
create unique index student_profiles_account_link_nonce_idx
  on public.student_profiles (account_link_nonce)
  where account_link_nonce is not null;

create or replace function public.server_prepare_student_account(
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
         account_link_nonce = gen_random_uuid(),
         consent_confirmed_at = case when p_consent_confirmed
           then coalesce(consent_confirmed_at, now()) else consent_confirmed_at end
   where id = p_profile_id;
  return v_username;
end;
$$;

create or replace function app_private.link_username_student()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_username text; v_profile_id uuid; v_nonce uuid;
begin
  if new.email is null or lower(new.email) !~
    '^[a-z][a-z0-9_]{2,23}@students\.lophoctinhthuong\.vercel\.app$' then
    return new;
  end if;
  v_username := split_part(lower(new.email), '@', 1);
  if coalesce(new.raw_user_meta_data ->> 'k12_profile_id', '') !~
    '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or coalesce(new.raw_user_meta_data ->> 'k12_link_nonce', '') !~
    '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Tài khoản học sinh thiếu chứng thực liên kết.';
  end if;
  v_profile_id := (new.raw_user_meta_data ->> 'k12_profile_id')::uuid;
  v_nonce := (new.raw_user_meta_data ->> 'k12_link_nonce')::uuid;
  update public.student_profiles
     set auth_user_id = new.id, must_change_password = true,
         account_link_nonce = null
   where id = v_profile_id and username = v_username
     and account_link_nonce = v_nonce
     and auth_user_id is null and status = 'pending'
     and consent_confirmed_at is not null;
  if not found then
    raise exception 'Hồ sơ học sinh chưa sẵn sàng hoặc chứng thực đã dùng.';
  end if;
  return new;
end;
$$;

commit;
