-- V3: câu Đúng/Sai dùng chung luồng nộp và chấm tại database.
-- Migration này chỉ thay đổi cấu trúc học tập V3; không đụng dữ liệu V1/V2.
alter table public.learning_questions
  add column question_type text not null default 'multiple_choice';

alter table public.learning_questions
  drop constraint learning_questions_options_check;
alter table public.learning_questions
  add constraint learning_questions_type_options_check check (
    (question_type = 'multiple_choice' and jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4)
    or (question_type = 'true_false' and options = '["Đúng", "Sai"]'::jsonb)
  );

grant insert (question_type) on public.learning_questions to authenticated;
grant update (question_type) on public.learning_questions to authenticated;

-- Không được đổi loại câu sau khi duyệt, kể cả khi các lựa chọn trùng nhau.
create or replace function app_private.lock_published_question()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status <> 'draft' and (
    new.topic_id is distinct from old.topic_id or new.lesson_id is distinct from old.lesson_id
    or new.stem is distinct from old.stem or new.options is distinct from old.options
    or new.question_type is distinct from old.question_type
    or new.difficulty is distinct from old.difficulty
    or new.estimated_seconds is distinct from old.estimated_seconds
    or new.tags is distinct from old.tags or new.verified_at is distinct from old.verified_at
    or new.approved_by is distinct from old.approved_by
  ) then
    raise exception 'Câu hỏi đã xuất bản phải tạo phiên bản mới.';
  end if;
  if old.status = 'retired' and new.status <> 'retired' then
    raise exception 'Câu hỏi đã nghỉ hưu không được mở lại.';
  end if;
  return new;
end;
$$;

-- RPC chấm điểm đã so đáp án phía server. Giới hạn chỉ số theo số lựa chọn
-- ngay khi ghi câu trả lời để 2/3 không thể được nộp cho câu Đúng/Sai.
create function app_private.validate_learning_answer_choice()
returns trigger language plpgsql set search_path = '' as $$
declare v_option_count integer;
begin
  select jsonb_array_length(q.options) into v_option_count
    from public.learning_questions q where q.id = new.question_id;
  if new.selected_index is not null and new.selected_index >= v_option_count then
    raise exception 'Lựa chọn không hợp lệ cho câu hỏi.';
  end if;
  return new;
end;
$$;
create trigger learning_answer_choice_check
  before insert or update on public.learning_attempt_answers
  for each row execute function app_private.validate_learning_answer_choice();

create or replace function public.admin_publish_question(p_question_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_question public.learning_questions%rowtype;
  v_key public.learning_question_keys%rowtype;
  v_count integer;
begin
  if not app_private.is_admin() then
    raise exception 'Không có quyền Admin.' using errcode = '42501';
  end if;
  select * into v_question from public.learning_questions where id = p_question_id for update;
  if not found or v_question.status <> 'draft' then
    raise exception 'Câu hỏi không ở trạng thái nháp.';
  end if;
  select * into v_key from public.learning_question_keys where question_id = p_question_id;
  if not found then raise exception 'Chưa có đáp án và lời giải.'; end if;
  v_count := jsonb_array_length(v_question.options);
  if exists (select 1 from jsonb_array_elements(v_question.options) x
              where jsonb_typeof(x) <> 'string')
     or exists (select 1 from jsonb_array_elements_text(v_question.options) x
              where btrim(x) = '')
     or (select count(distinct lower(btrim(x)))
           from jsonb_array_elements_text(v_question.options) x) <> v_count
     or v_key.correct_index >= v_count then
    raise exception 'Lựa chọn hoặc đáp án đúng không hợp lệ.';
  end if;
  if v_question.lesson_id is not null and not exists (
    select 1 from public.learning_lessons l
     where l.id = v_question.lesson_id and l.topic_id = v_question.topic_id) then
    raise exception 'Bài học và câu hỏi khác chuyên đề.';
  end if;
  update public.learning_questions
     set status = 'published', verified_at = now(), approved_by = auth.uid()
   where id = p_question_id;
end;
$$;
