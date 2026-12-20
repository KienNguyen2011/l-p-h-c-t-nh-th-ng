-- V3: câu trả lời ngắn dùng quy trình nộp bài tự luận và giáo viên chấm tay.
alter table public.learning_exercises
  add column response_type text not null default 'essay'
  constraint learning_exercises_response_type_check
  check (response_type in ('essay', 'short_answer'));

grant insert (response_type) on public.learning_exercises to authenticated;
grant update (response_type) on public.learning_exercises to authenticated;

create or replace function app_private.lock_published_exercise()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status <> 'draft' and (
    new.lesson_id is distinct from old.lesson_id or new.title is distinct from old.title
    or new.problem is distinct from old.problem or new.difficulty is distinct from old.difficulty
    or new.response_type is distinct from old.response_type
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

-- Bảo vệ giới hạn dù học sinh gọi RPC trực tiếp thay vì dùng biểu mẫu.
create function app_private.validate_exercise_response_length()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from public.learning_exercises e
      where e.id = new.exercise_id and e.response_type = 'short_answer'
        and char_length(btrim(new.answer_text)) > 300
  ) then
    raise exception 'Câu trả lời ngắn tối đa 300 ký tự.' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger learning_exercise_response_length_check
  before insert or update of answer_text, exercise_id on public.learning_exercise_submissions
  for each row execute function app_private.validate_exercise_response_length();
