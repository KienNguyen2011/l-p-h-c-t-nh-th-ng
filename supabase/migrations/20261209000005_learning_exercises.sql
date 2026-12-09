-- K12 V3: bài tập tự luận ngắn, lời giải chỉ hiện sau khi nộp và giáo viên chấm tay.
begin;

create table public.learning_exercises (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.learning_lessons(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 3 and 150),
  problem text not null check (char_length(btrim(problem)) between 10 and 5000),
  difficulty text not null check (difficulty in ('CB', 'TH', 'VD', 'NC')),
  status text not null default 'draft' check (status in ('draft', 'published', 'retired')),
  verified_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'published' or (verified_at is not null and approved_by is not null))
);
create index learning_exercises_lesson_idx on public.learning_exercises(lesson_id, status);

create table public.learning_exercise_keys (
  exercise_id uuid primary key references public.learning_exercises(id) on delete restrict,
  solution text not null check (char_length(btrim(solution)) between 10 and 8000),
  source_note text not null default '' check (char_length(source_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.learning_exercise_submissions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.student_profiles(id) on delete restrict,
  exercise_id uuid not null references public.learning_exercises(id) on delete restrict,
  request_id uuid not null unique,
  answer_text text not null check (char_length(btrim(answer_text)) between 1 and 5000),
  submitted_at timestamptz not null default now(),
  score numeric(4,2) check (score is null or score between 0 and 10),
  teacher_feedback text check (teacher_feedback is null or char_length(teacher_feedback) <= 3000),
  graded_at timestamptz,
  graded_by uuid references auth.users(id) on delete set null,
  check ((score is null and graded_at is null) or (score is not null and graded_at is not null))
);
create index learning_exercise_submissions_profile_idx
  on public.learning_exercise_submissions(profile_id, submitted_at desc);
create index learning_exercise_submissions_pending_idx
  on public.learning_exercise_submissions(submitted_at) where score is null;

create trigger learning_exercises_touch before update on public.learning_exercises
  for each row execute function app_private.touch_updated_at();
create trigger learning_exercise_keys_touch before update on public.learning_exercise_keys
  for each row execute function app_private.touch_updated_at();

alter table public.learning_exercises enable row level security;
alter table public.learning_exercise_keys enable row level security;
alter table public.learning_exercise_submissions enable row level security;
revoke all on public.learning_exercises, public.learning_exercise_keys,
  public.learning_exercise_submissions from public, anon, authenticated;
grant select on public.learning_exercises, public.learning_exercise_keys,
  public.learning_exercise_submissions to authenticated;
grant insert (lesson_id, title, problem, difficulty) on public.learning_exercises to authenticated;
grant update (lesson_id, title, problem, difficulty) on public.learning_exercises to authenticated;
grant insert, update on public.learning_exercise_keys to authenticated;

create policy exercises_admin_all on public.learning_exercises for all to authenticated
  using ((select app_private.is_admin())) with check ((select app_private.is_admin()));
create policy exercises_student_published on public.learning_exercises for select to authenticated
  using (status = 'published' and (select app_private.can_use_learning()) and exists (
    select 1 from public.learning_lessons l
     where l.id = lesson_id and l.status = 'published'));
create policy exercise_keys_admin_only on public.learning_exercise_keys for all to authenticated
  using ((select app_private.is_admin())) with check ((select app_private.is_admin()));
create policy exercise_submissions_admin_read on public.learning_exercise_submissions
  for select to authenticated using ((select app_private.is_admin()));
create policy exercise_submissions_student_own on public.learning_exercise_submissions
  for select to authenticated using ((select app_private.is_active_student(profile_id)));

create function app_private.lock_published_exercise()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status <> 'draft' and (
    new.lesson_id is distinct from old.lesson_id or new.title is distinct from old.title
    or new.problem is distinct from old.problem or new.difficulty is distinct from old.difficulty
    or new.verified_at is distinct from old.verified_at
    or new.approved_by is distinct from old.approved_by
  ) then
    raise exception 'Bài tập đã xuất bản phải tạo phiên bản mới.';
  end if;
  if old.status = 'retired' and new.status <> 'retired' then
    raise exception 'Bài tập đã nghỉ hưu không được mở lại.';
  end if;
  return new;
end;
$$;
create trigger learning_exercises_lock before update on public.learning_exercises
  for each row execute function app_private.lock_published_exercise();

create function app_private.lock_published_exercise_key()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.learning_exercises e
              where e.id = old.exercise_id and e.status <> 'draft') then
    raise exception 'Lời giải đã xuất bản không được sửa.';
  end if;
  return new;
end;
$$;
create trigger learning_exercise_keys_lock before update on public.learning_exercise_keys
  for each row execute function app_private.lock_published_exercise_key();

create function public.admin_publish_exercise(p_exercise_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_exercise public.learning_exercises%rowtype;
begin
  if not app_private.is_admin() then
    raise exception 'Không có quyền Admin.' using errcode = '42501';
  end if;
  select * into v_exercise from public.learning_exercises where id = p_exercise_id for update;
  if not found or v_exercise.status <> 'draft' then
    raise exception 'Bài tập không ở trạng thái nháp.';
  end if;
  if not exists (select 1 from public.learning_exercise_keys
                  where exercise_id = p_exercise_id) then
    raise exception 'Chưa có lời giải tham khảo.';
  end if;
  if not exists (select 1 from public.learning_lessons l
     join public.learning_topics t on t.id = l.topic_id
     where l.id = v_exercise.lesson_id and l.status = 'published'
       and t.status = 'published') then
    raise exception 'Bài học và chuyên đề cần được duyệt trước.';
  end if;
  update public.learning_exercises
     set status = 'published', verified_at = now(), approved_by = auth.uid()
   where id = p_exercise_id;
end;
$$;
revoke all on function public.admin_publish_exercise(uuid) from public, anon, authenticated;
grant execute on function public.admin_publish_exercise(uuid) to authenticated;

create function public.submit_learning_exercise(
  p_exercise_id uuid, p_answer text, p_request_id uuid
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_profile_id uuid; v_submission_id uuid;
begin
  select id into v_profile_id from public.student_profiles where auth_user_id = auth.uid();
  if v_profile_id is null or not app_private.is_active_student(v_profile_id) then
    raise exception 'Tài khoản học sinh chưa được phép học.' using errcode = '42501';
  end if;
  if p_request_id is null or char_length(btrim(coalesce(p_answer, ''))) not between 1 and 5000 then
    raise exception 'Bài làm cần từ 1 đến 5000 ký tự.';
  end if;
  if not exists (select 1 from public.learning_exercises e
     join public.learning_lessons l on l.id = e.lesson_id
     join public.learning_topics t on t.id = l.topic_id
     where e.id = p_exercise_id and e.status = 'published'
       and l.status = 'published' and t.status = 'published') then
    raise exception 'Bài tập chưa được xuất bản.' using errcode = '42501';
  end if;
  insert into public.learning_exercise_submissions
    (profile_id,exercise_id,request_id,answer_text)
    values (v_profile_id,p_exercise_id,p_request_id,btrim(p_answer))
  on conflict (request_id) do nothing returning id into v_submission_id;
  if v_submission_id is null then
    select id into v_submission_id from public.learning_exercise_submissions
     where request_id = p_request_id and profile_id = v_profile_id
       and exercise_id = p_exercise_id;
  end if;
  if v_submission_id is null then
    raise exception 'Mã nộp bài đã được dùng cho bài khác.' using errcode = '42501';
  end if;
  return v_submission_id;
end;
$$;
revoke all on function public.submit_learning_exercise(uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function public.submit_learning_exercise(uuid, text, uuid) to authenticated;

create function public.learning_exercise_review(p_submission_id uuid)
returns table(problem text, answer_text text, solution text, score numeric,
  teacher_feedback text, submitted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_profile_id uuid;
begin
  select id into v_profile_id from public.student_profiles where auth_user_id = auth.uid();
  if v_profile_id is null or not app_private.is_active_student(v_profile_id) then
    raise exception 'Tài khoản học sinh chưa được phép học.' using errcode = '42501';
  end if;
  return query
    select e.problem, s.answer_text, k.solution, s.score,
           s.teacher_feedback, s.submitted_at
      from public.learning_exercise_submissions s
      join public.learning_exercises e on e.id = s.exercise_id
      join public.learning_exercise_keys k on k.exercise_id = s.exercise_id
     where s.id = p_submission_id and s.profile_id = v_profile_id;
end;
$$;
revoke all on function public.learning_exercise_review(uuid) from public, anon, authenticated;
grant execute on function public.learning_exercise_review(uuid) to authenticated;

create function public.admin_grade_exercise(
  p_submission_id uuid, p_score numeric, p_feedback text
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app_private.is_admin() then
    raise exception 'Không có quyền Admin.' using errcode = '42501';
  end if;
  if p_score is null or p_score < 0 or p_score > 10
     or char_length(coalesce(p_feedback, '')) > 3000 then
    raise exception 'Điểm hoặc nhận xét không hợp lệ.';
  end if;
  update public.learning_exercise_submissions
     set score = p_score, teacher_feedback = nullif(btrim(p_feedback), ''),
         graded_at = now(), graded_by = auth.uid()
   where id = p_submission_id;
  if not found then raise exception 'Không tìm thấy bài nộp.'; end if;
end;
$$;
revoke all on function public.admin_grade_exercise(uuid, numeric, text)
  from public, anon, authenticated;
grant execute on function public.admin_grade_exercise(uuid, numeric, text) to authenticated;

commit;
