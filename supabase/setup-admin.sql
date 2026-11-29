-- 1. Tạo tài khoản thật trong Supabase Dashboard > Authentication > Users.
--    Dùng email/mật khẩu riêng và xác nhận email (hoặc Auto Confirm User).
-- 2. Sao chép UUID của tài khoản vừa tạo.
-- 3. Thay UUID mẫu ở dòng target_user_id rồi chạy trong SQL Editor project K12.
-- File này không tạo tài khoản hoặc mật khẩu.

do $$
declare
  target_user_id uuid := '00000000-0000-0000-0000-000000000000';
begin
  if not exists (select 1 from auth.users where id = target_user_id) then
    raise exception 'UUID chưa tồn tại trong auth.users của project K12. Hãy thay UUID mẫu bằng UUID thật.';
  end if;

  insert into public.admin_users (user_id)
  values (target_user_id)
  on conflict (user_id) do nothing;

  raise notice 'Đã cấp quyền Admin cho UUID %', target_user_id;
end;
$$;
