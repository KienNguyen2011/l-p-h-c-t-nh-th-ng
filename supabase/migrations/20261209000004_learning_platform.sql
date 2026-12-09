-- K12 V3: học liệu duyệt thủ công, trắc nghiệm chấm phía database.
-- Chạy sau ba migration V2. Chỉ thêm bảng/hàm, không sửa dữ liệu khảo sát.
begin;

create table public.learning_topics (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z][A-Z0-9]{1,7}$'),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  summary text not null default '' check (char_length(summary) <= 800),
  prerequisites text[] not null default '{}',
  sort_order smallint not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published', 'retired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.learning_lessons (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.learning_topics(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 3 and 150),
  summary text not null default '' check (char_length(summary) <= 800),
  body text not null default '' check (char_length(body) <= 20000),
  estimated_minutes smallint not null default 10 check (estimated_minutes between 3 and 30),
  sort_order smallint not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published', 'retired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index learning_lessons_topic_order_idx on public.learning_lessons(topic_id, sort_order);

create table public.learning_flashcards (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.learning_lessons(id) on delete restrict,
  front text not null check (char_length(btrim(front)) between 3 and 1000),
  back text not null check (char_length(btrim(back)) between 3 and 2000),
  sort_order smallint not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published', 'retired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index learning_flashcards_lesson_order_idx on public.learning_flashcards(lesson_id, sort_order);

create table public.learning_questions (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.learning_topics(id) on delete restrict,
  lesson_id uuid references public.learning_lessons(id) on delete restrict,
  stem text not null check (char_length(btrim(stem)) between 5 and 3000),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4),
  difficulty text not null check (difficulty in ('CB', 'TH', 'VD', 'NC')),
  estimated_seconds smallint not null default 90 check (estimated_seconds between 15 and 900),
  tags text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft', 'published', 'retired')),
  verified_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'published' or (verified_at is not null and approved_by is not null))
);
create index learning_questions_topic_idx on public.learning_questions(topic_id, status, difficulty);

-- Không có policy học sinh: đáp án/lời giải không xuất hiện trong truy vấn câu hỏi.
create table public.learning_question_keys (
  question_id uuid primary key references public.learning_questions(id) on delete restrict,
  correct_index smallint not null check (correct_index between 0 and 3),
  explanation text not null check (char_length(btrim(explanation)) between 10 and 6000),
  source_note text not null default '' check (char_length(source_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.learning_quizzes (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.learning_topics(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 3 and 150),
  recommended_minutes smallint not null check (recommended_minutes in (10, 15, 20)),
  status text not null default 'draft' check (status in ('draft', 'published', 'retired')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.learning_quiz_items (
  quiz_id uuid not null references public.learning_quizzes(id) on delete restrict,
  question_id uuid not null references public.learning_questions(id) on delete restrict,
  position smallint not null check (position between 1 and 50),
  primary key (quiz_id, question_id),
  unique (quiz_id, position)
);

create table public.learning_assignments (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.student_profiles(id) on delete restrict,
  quiz_id uuid not null references public.learning_quizzes(id) on delete restrict,
  due_at timestamptz,
  teacher_note text not null default '' check (char_length(teacher_note) <= 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (profile_id, quiz_id)
);
create index learning_assignments_profile_idx on public.learning_assignments(profile_id, created_at desc);

create table public.learning_attempts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.student_profiles(id) on delete restrict,
  quiz_id uuid not null references public.learning_quizzes(id) on delete restrict,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted')),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  correct_count smallint,
  total_count smallint,
  score numeric(4,2),
  check ((status = 'in_progress' and submitted_at is null and score is null)
      or (status = 'submitted' and submitted_at is not null and score between 0 and 10
          and correct_count between 0 and total_count and total_count between 1 and 50))
);
create unique index learning_attempts_one_open_idx
  on public.learning_attempts(profile_id, quiz_id) where status = 'in_progress';
create index learning_attempts_profile_time_idx on public.learning_attempts(profile_id, started_at desc);

create table public.learning_attempt_answers (
  attempt_id uuid not null references public.learning_attempts(id) on delete restrict,
  question_id uuid not null references public.learning_questions(id) on delete restrict,
  selected_index smallint check (selected_index between 0 and 3),
  is_correct boolean not null,
  primary key (attempt_id, question_id)
);

create table public.student_mistakes (
  profile_id uuid not null references public.student_profiles(id) on delete restrict,
  question_id uuid not null references public.learning_questions(id) on delete restrict,
  wrong_count integer not null default 1 check (wrong_count > 0),
  last_wrong_at timestamptz not null default now(),
  next_review_at timestamptz,
  improved_at timestamptz,
  primary key (profile_id, question_id)
);
create index student_mistakes_review_idx on public.student_mistakes(profile_id, next_review_at);

create table public.flashcard_reviews (
  profile_id uuid not null references public.student_profiles(id) on delete restrict,
  card_id uuid not null references public.learning_flashcards(id) on delete restrict,
  recall_level text not null check (recall_level in ('again', 'review', 'remembered')),
  review_count integer not null default 1 check (review_count > 0),
  last_reviewed_at timestamptz not null default now(),
  next_review_at timestamptz not null,
  primary key (profile_id, card_id)
);
create index flashcard_reviews_due_idx on public.flashcard_reviews(profile_id, next_review_at);

create trigger learning_topics_touch before update on public.learning_topics
  for each row execute function app_private.touch_updated_at();
create trigger learning_lessons_touch before update on public.learning_lessons
  for each row execute function app_private.touch_updated_at();
create trigger learning_flashcards_touch before update on public.learning_flashcards
  for each row execute function app_private.touch_updated_at();
create trigger learning_questions_touch before update on public.learning_questions
  for each row execute function app_private.touch_updated_at();
create trigger learning_question_keys_touch before update on public.learning_question_keys
  for each row execute function app_private.touch_updated_at();
create trigger learning_quizzes_touch before update on public.learning_quizzes
  for each row execute function app_private.touch_updated_at();

alter table public.learning_topics enable row level security;
alter table public.learning_lessons enable row level security;
alter table public.learning_flashcards enable row level security;
alter table public.learning_questions enable row level security;
alter table public.learning_question_keys enable row level security;
alter table public.learning_quizzes enable row level security;
alter table public.learning_quiz_items enable row level security;
alter table public.learning_assignments enable row level security;
alter table public.learning_attempts enable row level security;
alter table public.learning_attempt_answers enable row level security;
alter table public.student_mistakes enable row level security;
alter table public.flashcard_reviews enable row level security;

revoke all on public.learning_topics, public.learning_lessons, public.learning_flashcards,
  public.learning_questions, public.learning_question_keys, public.learning_quizzes,
  public.learning_quiz_items, public.learning_assignments, public.learning_attempts,
  public.learning_attempt_answers, public.student_mistakes,
  public.flashcard_reviews from public, anon, authenticated;
grant select on public.learning_topics, public.learning_lessons, public.learning_flashcards,
  public.learning_questions, public.learning_question_keys, public.learning_quizzes,
  public.learning_quiz_items, public.learning_assignments, public.learning_attempts,
  public.learning_attempt_answers, public.student_mistakes,
  public.flashcard_reviews to authenticated;

grant insert, update on public.learning_topics, public.learning_lessons, public.learning_flashcards
  to authenticated;
grant insert (topic_id, lesson_id, stem, options, difficulty, estimated_seconds, tags)
  on public.learning_questions to authenticated;
grant update (topic_id, lesson_id, stem, options, difficulty, estimated_seconds, tags)
  on public.learning_questions to authenticated;
grant insert, update on public.learning_question_keys to authenticated;
grant insert (topic_id, title, recommended_minutes) on public.learning_quizzes to authenticated;
grant update (title, recommended_minutes) on public.learning_quizzes to authenticated;
grant insert, update, delete on public.learning_quiz_items to authenticated;
grant insert, update on public.learning_assignments to authenticated;

create function app_private.can_use_learning()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.student_profiles p
     where p.auth_user_id = (select auth.uid())
       and app_private.is_active_student(p.id)
  );
$$;
revoke all on function app_private.can_use_learning() from public, anon, authenticated;
grant execute on function app_private.can_use_learning() to authenticated;

create policy topics_admin_all on public.learning_topics for all to authenticated
  using ((select app_private.is_admin())) with check ((select app_private.is_admin()));
create policy topics_student_published on public.learning_topics for select to authenticated
  using (status = 'published' and (select app_private.can_use_learning()));
create policy lessons_admin_all on public.learning_lessons for all to authenticated
  using ((select app_private.is_admin())) with check ((select app_private.is_admin()));
create policy lessons_student_published on public.learning_lessons for select to authenticated
  using (status = 'published' and (select app_private.can_use_learning()) and exists (
    select 1 from public.learning_topics t where t.id = topic_id and t.status = 'published'));
create policy flashcards_admin_all on public.learning_flashcards for all to authenticated
  using ((select app_private.is_admin())) with check ((select app_private.is_admin()));
create policy flashcards_student_published on public.learning_flashcards for select to authenticated
  using (status = 'published' and (select app_private.can_use_learning()) and exists (
    select 1 from public.learning_lessons l where l.id = lesson_id and l.status = 'published'));
create policy questions_admin_all on public.learning_questions for all to authenticated
  using ((select app_private.is_admin())) with check ((select app_private.is_admin()));
create policy questions_student_published on public.learning_questions for select to authenticated
  using (status = 'published' and (select app_private.can_use_learning()) and exists (
    select 1 from public.learning_topics t where t.id = topic_id and t.status = 'published'));
create policy keys_admin_only on public.learning_question_keys for all to authenticated
  using ((select app_private.is_admin())) with check ((select app_private.is_admin()));
create policy quizzes_admin_all on public.learning_quizzes for all to authenticated
  using ((select app_private.is_admin())) with check ((select app_private.is_admin()));
create policy quizzes_student_published on public.learning_quizzes for select to authenticated
  using (status = 'published' and (select app_private.can_use_learning()) and exists (
    select 1 from public.learning_topics t where t.id = topic_id and t.status = 'published'));
create policy quiz_items_admin_all on public.learning_quiz_items for all to authenticated
  using ((select app_private.is_admin())) with check ((select app_private.is_admin()));
create policy quiz_items_student_published on public.learning_quiz_items for select to authenticated
  using ((select app_private.can_use_learning()) and exists (
    select 1 from public.learning_quizzes q where q.id = quiz_id and q.status = 'published'));
create policy assignments_admin_all on public.learning_assignments for all to authenticated
  using ((select app_private.is_admin())) with check ((select app_private.is_admin()));
create policy assignments_student_own on public.learning_assignments for select to authenticated
  using ((select app_private.is_active_student(profile_id)));
create policy attempts_admin_read on public.learning_attempts for select to authenticated
  using ((select app_private.is_admin()));
create policy attempts_student_own on public.learning_attempts for select to authenticated
  using ((select app_private.is_active_student(profile_id)));
create policy attempt_answers_admin_read on public.learning_attempt_answers for select to authenticated
  using ((select app_private.is_admin()));
create policy attempt_answers_student_submitted on public.learning_attempt_answers for select to authenticated
  using (exists (select 1 from public.learning_attempts a where a.id = attempt_id
    and a.status = 'submitted' and app_private.is_active_student(a.profile_id)));
create policy mistakes_admin_read on public.student_mistakes for select to authenticated
  using ((select app_private.is_admin()));
create policy mistakes_student_own on public.student_mistakes for select to authenticated
  using ((select app_private.is_active_student(profile_id)));
create policy flashcard_reviews_admin_read on public.flashcard_reviews for select to authenticated
  using ((select app_private.is_admin()));
create policy flashcard_reviews_student_own on public.flashcard_reviews for select to authenticated
  using ((select app_private.is_active_student(profile_id)));

-- Câu hỏi và đáp án đã xuất bản là bất biến; sửa nội dung thì tạo phiên bản mới.
create function app_private.lock_published_question()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status <> 'draft' and (
    new.topic_id is distinct from old.topic_id or new.lesson_id is distinct from old.lesson_id
    or new.stem is distinct from old.stem or new.options is distinct from old.options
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
create trigger learning_questions_lock before update on public.learning_questions
  for each row execute function app_private.lock_published_question();

create function app_private.lock_published_key()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.learning_questions q
              where q.id = old.question_id and q.status <> 'draft') then
    raise exception 'Đáp án đã xuất bản không được sửa.';
  end if;
  return new;
end;
$$;
create trigger learning_question_keys_lock before update on public.learning_question_keys
  for each row execute function app_private.lock_published_key();

create function app_private.lock_published_quiz_items()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (tg_op <> 'INSERT' and exists (select 1 from public.learning_quizzes q
      where q.id = old.quiz_id and q.status <> 'draft'))
    or (tg_op <> 'DELETE' and exists (select 1 from public.learning_quizzes q
      where q.id = new.quiz_id and q.status <> 'draft')) then
    raise exception 'Bài kiểm tra đã xuất bản không được đổi câu hỏi.';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger learning_quiz_items_lock before insert or update or delete on public.learning_quiz_items
  for each row execute function app_private.lock_published_quiz_items();

create function app_private.validate_learning_assignment()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.learning_quizzes q
     where q.id = new.quiz_id and q.status = 'published') then
    raise exception 'Chỉ giao bài luyện tập đã duyệt.';
  end if;
  if not exists (select 1 from public.student_profiles p
     where p.id = new.profile_id and p.status = 'active') then
    raise exception 'Chỉ giao bài cho học sinh đang hoạt động.';
  end if;
  return new;
end;
$$;
create trigger learning_assignments_validate before insert or update on public.learning_assignments
  for each row execute function app_private.validate_learning_assignment();

create function public.admin_publish_question(p_question_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_question public.learning_questions%rowtype;
  v_key public.learning_question_keys%rowtype;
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
  if exists (select 1 from jsonb_array_elements(v_question.options) x
              where jsonb_typeof(x) <> 'string')
     or exists (select 1 from jsonb_array_elements_text(v_question.options) x
              where btrim(x) = '')
     or (select count(distinct lower(btrim(x)))
           from jsonb_array_elements_text(v_question.options) x) <> 4 then
    raise exception 'Cần bốn lựa chọn khác nhau và không rỗng.';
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
revoke all on function public.admin_publish_question(uuid) from public, anon, authenticated;
grant execute on function public.admin_publish_question(uuid) to authenticated;

create function public.admin_publish_quiz(p_quiz_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_quiz public.learning_quizzes%rowtype;
begin
  if not app_private.is_admin() then
    raise exception 'Không có quyền Admin.' using errcode = '42501';
  end if;
  select * into v_quiz from public.learning_quizzes where id = p_quiz_id for update;
  if not found or v_quiz.status <> 'draft' then
    raise exception 'Bài kiểm tra không ở trạng thái nháp.';
  end if;
  if not exists (select 1 from public.learning_topics t
                  where t.id = v_quiz.topic_id and t.status = 'published') then
    raise exception 'Chuyên đề chưa xuất bản.';
  end if;
  if not exists (select 1 from public.learning_quiz_items where quiz_id = p_quiz_id) then
    raise exception 'Bài kiểm tra chưa có câu hỏi.';
  end if;
  if exists (select 1 from public.learning_quiz_items i
     left join public.learning_questions q on q.id = i.question_id
     left join public.learning_question_keys k on k.question_id = i.question_id
     where i.quiz_id = p_quiz_id and (q.status <> 'published'
       or q.topic_id <> v_quiz.topic_id or k.question_id is null)) then
    raise exception 'Câu hỏi chưa duyệt, thiếu đáp án hoặc khác chuyên đề.';
  end if;
  update public.learning_quizzes
     set status = 'published', published_at = now()
   where id = p_quiz_id;
end;
$$;
revoke all on function public.admin_publish_quiz(uuid) from public, anon, authenticated;
grant execute on function public.admin_publish_quiz(uuid) to authenticated;

create function public.start_learning_quiz(p_quiz_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_profile_id uuid; v_attempt_id uuid;
begin
  select id into v_profile_id from public.student_profiles where auth_user_id = auth.uid();
  if v_profile_id is null or not app_private.is_active_student(v_profile_id) then
    raise exception 'Tài khoản học sinh chưa được phép học.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.learning_quizzes q
     join public.learning_topics t on t.id = q.topic_id
     where q.id = p_quiz_id and q.status = 'published' and t.status = 'published') then
    raise exception 'Bài kiểm tra chưa được xuất bản.' using errcode = '42501';
  end if;
  insert into public.learning_attempts(profile_id, quiz_id)
    values (v_profile_id, p_quiz_id) on conflict do nothing returning id into v_attempt_id;
  if v_attempt_id is null then
    select id into v_attempt_id from public.learning_attempts
     where profile_id = v_profile_id and quiz_id = p_quiz_id and status = 'in_progress';
  end if;
  return v_attempt_id;
end;
$$;
revoke all on function public.start_learning_quiz(uuid) from public, anon, authenticated;
grant execute on function public.start_learning_quiz(uuid) to authenticated;

create function public.submit_learning_quiz(p_attempt_id uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_attempt public.learning_attempts%rowtype;
  v_item record; v_choice_text text; v_choice smallint;
  v_correct smallint := 0; v_total smallint := 0; v_score numeric(4,2);
begin
  if jsonb_typeof(p_answers) is distinct from 'object' then
    raise exception 'Bài nộp không hợp lệ.';
  end if;
  select * into v_attempt from public.learning_attempts where id = p_attempt_id for update;
  if not found or not app_private.is_active_student(v_attempt.profile_id) then
    raise exception 'Không có quyền nộp bài này.' using errcode = '42501';
  end if;
  if v_attempt.status = 'submitted' then
    return jsonb_build_object('score', v_attempt.score, 'correct', v_attempt.correct_count,
      'total', v_attempt.total_count, 'alreadySubmitted', true);
  end if;
  for v_item in
    select i.question_id, k.correct_index
      from public.learning_quiz_items i
      join public.learning_question_keys k on k.question_id = i.question_id
     where i.quiz_id = v_attempt.quiz_id order by i.position
  loop
    v_total := v_total + 1;
    v_choice_text := p_answers ->> (v_item.question_id::text);
    if v_choice_text is not null and v_choice_text !~ '^[0-3]$' then
      raise exception 'Lựa chọn không hợp lệ.';
    end if;
    v_choice := v_choice_text::smallint;
    if v_choice = v_item.correct_index then v_correct := v_correct + 1; end if;
    insert into public.learning_attempt_answers
      (attempt_id, question_id, selected_index, is_correct)
      values (p_attempt_id, v_item.question_id, v_choice,
        coalesce(v_choice = v_item.correct_index, false));
    if v_choice is distinct from v_item.correct_index then
      insert into public.student_mistakes
        (profile_id, question_id, wrong_count, last_wrong_at, next_review_at, improved_at)
        values (v_attempt.profile_id, v_item.question_id, 1, now(), now() + interval '1 day', null)
      on conflict (profile_id, question_id) do update
        set wrong_count = public.student_mistakes.wrong_count + 1,
            last_wrong_at = now(), next_review_at = now() + interval '1 day',
            improved_at = null;
    else
      update public.student_mistakes
         set improved_at = now(), next_review_at = null
       where profile_id = v_attempt.profile_id and question_id = v_item.question_id;
    end if;
  end loop;
  if v_total = 0 then raise exception 'Bài kiểm tra không có câu hỏi.'; end if;
  v_score := round(v_correct::numeric * 10 / v_total, 2);
  update public.learning_attempts
     set status = 'submitted', submitted_at = now(), correct_count = v_correct,
         total_count = v_total, score = v_score
   where id = p_attempt_id;
  return jsonb_build_object('score', v_score, 'correct', v_correct,
    'total', v_total, 'alreadySubmitted', false);
end;
$$;
revoke all on function public.submit_learning_quiz(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.submit_learning_quiz(uuid, jsonb) to authenticated;

create function public.learning_quiz_review(p_attempt_id uuid)
returns table(question_id uuid, stem text, options jsonb, selected_index smallint,
  correct_index smallint, explanation text, is_correct boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_attempt public.learning_attempts%rowtype;
begin
  select * into v_attempt from public.learning_attempts where id = p_attempt_id;
  if not found or v_attempt.status <> 'submitted'
     or not app_private.is_active_student(v_attempt.profile_id) then
    raise exception 'Lời giải chỉ có sau khi em nộp bài của mình.' using errcode = '42501';
  end if;
  return query
    select q.id, q.stem, q.options, a.selected_index, k.correct_index,
           k.explanation, a.is_correct
      from public.learning_quiz_items i
      join public.learning_questions q on q.id = i.question_id
      join public.learning_question_keys k on k.question_id = i.question_id
      join public.learning_attempt_answers a
        on a.question_id = i.question_id and a.attempt_id = p_attempt_id
     where i.quiz_id = v_attempt.quiz_id order by i.position;
end;
$$;
revoke all on function public.learning_quiz_review(uuid) from public, anon, authenticated;
grant execute on function public.learning_quiz_review(uuid) to authenticated;

create function public.review_flashcard(p_card_id uuid, p_level text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_profile_id uuid; v_next timestamptz;
begin
  if p_level not in ('again', 'review', 'remembered') then
    raise exception 'Mức ghi nhớ không hợp lệ.';
  end if;
  select id into v_profile_id from public.student_profiles where auth_user_id = auth.uid();
  if v_profile_id is null or not app_private.is_active_student(v_profile_id) then
    raise exception 'Tài khoản học sinh chưa được phép học.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.learning_flashcards c
     join public.learning_lessons l on l.id = c.lesson_id
     join public.learning_topics t on t.id = l.topic_id
     where c.id = p_card_id and c.status = 'published'
       and l.status = 'published' and t.status = 'published') then
    raise exception 'Flashcard chưa được xuất bản.' using errcode = '42501';
  end if;
  v_next := now() + case p_level
    when 'again' then interval '1 day'
    when 'review' then interval '3 days'
    else interval '7 days' end;
  insert into public.flashcard_reviews
    (profile_id,card_id,recall_level,next_review_at)
    values (v_profile_id,p_card_id,p_level,v_next)
  on conflict (profile_id,card_id) do update
    set recall_level = excluded.recall_level,
        review_count = public.flashcard_reviews.review_count + 1,
        last_reviewed_at = now(), next_review_at = v_next;
  return v_next;
end;
$$;
revoke all on function public.review_flashcard(uuid, text) from public, anon, authenticated;
grant execute on function public.review_flashcard(uuid, text) to authenticated;

create function public.learning_mistake_review(p_question_id uuid)
returns table(stem text, options jsonb, correct_index smallint, explanation text,
  wrong_count integer, next_review_at timestamptz, improved_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_profile_id uuid;
begin
  select id into v_profile_id from public.student_profiles where auth_user_id = auth.uid();
  if v_profile_id is null or not app_private.is_active_student(v_profile_id) then
    raise exception 'Tài khoản học sinh chưa được phép học.' using errcode = '42501';
  end if;
  return query
    select q.stem, q.options, k.correct_index, k.explanation,
           m.wrong_count, m.next_review_at, m.improved_at
      from public.student_mistakes m
      join public.learning_questions q on q.id = m.question_id
      join public.learning_question_keys k on k.question_id = m.question_id
     where m.profile_id = v_profile_id and m.question_id = p_question_id;
end;
$$;
revoke all on function public.learning_mistake_review(uuid) from public, anon, authenticated;
grant execute on function public.learning_mistake_review(uuid) to authenticated;

commit;
