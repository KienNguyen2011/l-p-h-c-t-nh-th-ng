-- V3 draft package review. Apply only with an approved V3 release, never to V2 alone.
begin;

create table public.learning_draft_packages (
  id uuid primary key default gen_random_uuid(),
  package_key text not null check (char_length(btrim(package_key)) between 1 and 100),
  version integer not null check (version > 0),
  topic_id uuid not null references public.learning_topics(id) on delete restrict,
  lesson_id uuid not null references public.learning_lessons(id) on delete restrict,
  quiz_id uuid references public.learning_quizzes(id) on delete restrict,
  card_ids uuid[] not null default '{}',
  question_ids uuid[] not null default '{}',
  exercise_ids uuid[] not null default '{}',
  lesson_body text not null,
  preview_payload jsonb not null check (jsonb_typeof(preview_payload) = 'object'
    and octet_length(preview_payload::text) <= 1000000),
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  approved_by uuid references auth.users(id) on delete restrict,
  approved_at timestamptz,
  unique (package_key, version),
  check ((status = 'draft' and approved_by is null and approved_at is null)
    or (status = 'published' and approved_by is not null and approved_at is not null)),
  check (cardinality(card_ids) <= 200 and cardinality(question_ids) <= 50
    and cardinality(exercise_ids) <= 200)
);
alter table public.learning_draft_packages enable row level security;
revoke all on public.learning_draft_packages from public, anon, authenticated;
grant select on public.learning_draft_packages to authenticated;
grant insert (package_key, version, topic_id, lesson_id, quiz_id,
  card_ids, question_ids, exercise_ids, lesson_body, preview_payload) on public.learning_draft_packages to authenticated;
create policy learning_draft_packages_admin_read on public.learning_draft_packages
  for select to authenticated using ((select app_private.is_admin()));
create policy learning_draft_packages_admin_insert on public.learning_draft_packages
  for insert to authenticated with check ((select app_private.is_admin())
    and status = 'draft' and created_by = (select auth.uid())
    and package_key <> 'a3-can-bac-hai-01');

-- One RPC call is one database transaction. Any failed validation or update rolls back all publications.
create function public.admin_publish_learning_package(p_package_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  m public.learning_draft_packages%rowtype;
  v_topic public.learning_topics%rowtype;
  v_lesson public.learning_lessons%rowtype;
  v_quiz public.learning_quizzes%rowtype;
  v_card public.learning_flashcards%rowtype;
  v_question public.learning_questions%rowtype;
  v_exercise public.learning_exercises%rowtype;
  v_id uuid;
  v_index integer;
  v_expected text;
  v_source_note text;
begin
  if not app_private.is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  select * into m from public.learning_draft_packages where id = p_package_id for update;
  if not found or m.status <> 'draft' then
    raise exception 'Draft package required' using errcode = '22023';
  end if;
  if m.package_key = 'a3-can-bac-hai-01' then
    raise exception 'Blocked package cannot be published' using errcode = '22023';
  end if;
  if m.preview_payload->>'id' is distinct from m.package_key
    or (m.preview_payload->>'version')::integer is distinct from m.version
    or m.preview_payload->>'status' is distinct from 'draft'
    or m.preview_payload->>'teacherApproved' is distinct from 'false'
    or m.preview_payload->'verification'->>'status' is distinct from 'independently_checked'
    or m.preview_payload->'verification'->>'teacherApproved' is distinct from 'false'
    or m.preview_payload->>'topic' is distinct from (select code from public.learning_topics where id = m.topic_id)
    or jsonb_array_length(m.preview_payload->'flashcards') <> cardinality(m.card_ids)
    or jsonb_array_length(m.preview_payload->'quiz') <> cardinality(m.question_ids)
    or jsonb_array_length(m.preview_payload->'exercises') <> cardinality(m.exercise_ids)
    or (m.quiz_id is null) <> (cardinality(m.question_ids) = 0) then
    raise exception 'Package manifest differs from reviewed draft' using errcode = '22023';
  end if;
  if (select count(distinct id) from unnest(m.card_ids) id) <> cardinality(m.card_ids)
    or (select count(distinct id) from unnest(m.question_ids) id) <> cardinality(m.question_ids)
    or (select count(distinct id) from unnest(m.exercise_ids) id) <> cardinality(m.exercise_ids) then
    raise exception 'Package contains duplicate IDs' using errcode = '22023';
  end if;
  select left(coalesce(string_agg(
      coalesce(note->>'id', note->>'url', 'Nguồn') || ': ' || coalesce(note->>'scope', ''),
      ' | ' order by ord), ''), 1000) into v_source_note
    from jsonb_array_elements(coalesce(m.preview_payload->'sourceNotes', '[]'::jsonb))
      with ordinality as sources(note, ord);
  select * into v_topic from public.learning_topics where id = m.topic_id for update;
  select * into v_lesson from public.learning_lessons where id = m.lesson_id for update;
  if v_topic.id is null or v_lesson.id is null
    or v_topic.status not in ('draft','published') or v_lesson.status <> 'draft'
    or v_lesson.topic_id <> m.topic_id or btrim(v_lesson.body) = ''
    or (v_topic.status = 'draft' and v_topic.title is distinct from m.preview_payload->>'title')
    or v_lesson.title is distinct from m.preview_payload->>'title'
    or v_lesson.summary is distinct from left(coalesce((select string_agg(value, ' ' order by ord)
      from jsonb_array_elements_text(coalesce(m.preview_payload->'objectives', '[]'::jsonb))
        with ordinality as objectives(value, ord)), ''), 800)
    or v_lesson.body is distinct from m.lesson_body
    or (v_topic.status = 'draft' and v_topic.updated_at > m.created_at)
    or (v_lesson.status = 'draft' and v_lesson.updated_at > m.created_at) then
    raise exception 'Topic or lesson is missing, changed, or unavailable' using errcode = '22023';
  end if;
  v_index := 0;
  foreach v_id in array m.card_ids loop
    select * into v_card from public.learning_flashcards where id = v_id for update;
    if v_card.id is null or v_card.status <> 'draft' or v_card.lesson_id <> m.lesson_id
      or v_card.front is distinct from m.preview_payload->'flashcards'->v_index->>'front'
      or v_card.back is distinct from m.preview_payload->'flashcards'->v_index->>'back'
      or v_card.updated_at > m.created_at then
      raise exception 'Flashcard is missing, changed, or unavailable' using errcode = '22023';
    end if;
    v_index := v_index + 1;
  end loop;
  v_index := 0;
  foreach v_id in array m.question_ids loop
    select * into v_question from public.learning_questions where id = v_id for update;
    v_expected := m.preview_payload->'quiz'->v_index->>'solution';
    if jsonb_array_length(m.preview_payload->'quiz'->v_index->'errorPatterns') > 0 then
      v_expected := v_expected || E'\nLỗi thường gặp: ' || (
        select string_agg(value, '; ' order by ord)
        from jsonb_array_elements_text(m.preview_payload->'quiz'->v_index->'errorPatterns')
          with ordinality as errors(value, ord));
    end if;
    if v_question.id is null or v_question.status <> 'draft' or v_question.topic_id <> m.topic_id
      or v_question.lesson_id is distinct from m.lesson_id
      or v_question.stem is distinct from m.preview_payload->'quiz'->v_index->>'stem'
      or v_question.options is distinct from m.preview_payload->'quiz'->v_index->'options'
      or v_question.difficulty is distinct from m.preview_payload->'quiz'->v_index->>'difficulty'
      or v_question.estimated_seconds is distinct from coalesce(
        (m.preview_payload->'quiz'->v_index->>'estimatedMinutes')::integer * 60, 90)
      or v_question.tags is distinct from array[
        m.preview_payload->'quiz'->v_index->>'kind',
        m.package_key || '/v' || m.version::text || '/' || (m.preview_payload->'quiz'->v_index->>'id')]
      or v_question.updated_at > m.created_at
      or not exists (select 1 from public.learning_question_keys k
        where k.question_id = v_id and k.updated_at <= m.created_at
          and k.correct_index = (m.preview_payload->'quiz'->v_index->>'correct')::integer
          and k.explanation = v_expected and k.source_note = v_source_note) then
      raise exception 'Question or answer key is missing, changed, or unavailable' using errcode = '22023';
    end if;
    v_index := v_index + 1;
  end loop;
  v_index := 0;
  foreach v_id in array m.exercise_ids loop
    select * into v_exercise from public.learning_exercises where id = v_id for update;
    v_expected := (select string_agg(value, E'\n' order by ord)
      from jsonb_array_elements_text(m.preview_payload->'exercises'->v_index->'steps')
        with ordinality as steps(value, ord)) || E'\nĐáp số: ' ||
        (m.preview_payload->'exercises'->v_index->>'answer');
    if v_exercise.id is null or v_exercise.status <> 'draft' or v_exercise.lesson_id <> m.lesson_id
      or v_exercise.title is distinct from left(
        (m.preview_payload->'exercises'->v_index->>'kind') || ' · ' ||
        (m.preview_payload->'exercises'->v_index->>'id'), 150)
      or v_exercise.problem is distinct from m.preview_payload->'exercises'->v_index->>'problem'
      or v_exercise.difficulty is distinct from m.preview_payload->'exercises'->v_index->>'difficulty'
      or v_exercise.updated_at > m.created_at
      or not exists (select 1 from public.learning_exercise_keys k
        where k.exercise_id = v_id and k.updated_at <= m.created_at
          and k.solution = v_expected and k.source_note = v_source_note) then
      raise exception 'Exercise or solution is missing, changed, or unavailable' using errcode = '22023';
    end if;
    v_index := v_index + 1;
  end loop;
  if m.quiz_id is not null then
    select * into v_quiz from public.learning_quizzes where id = m.quiz_id for update;
    if v_quiz.id is null or v_quiz.status <> 'draft' or v_quiz.topic_id <> m.topic_id
      or v_quiz.title is distinct from m.preview_payload->>'title'
      or v_quiz.recommended_minutes is distinct from (case when exists (
        select 1 from jsonb_array_elements(coalesce(m.preview_payload->'practicePlans', '[]'::jsonb)) p
        where p->>'minutes' = '15') then 15 else 10 end)
      or v_quiz.updated_at > m.created_at
      or (select array_agg(question_id order by position) from public.learning_quiz_items
        where quiz_id = m.quiz_id) is distinct from m.question_ids then
      raise exception 'Quiz items differ from reviewed package' using errcode = '22023';
    end if;
  end if;

  if v_topic.status = 'draft' then
    update public.learning_topics set status = 'published' where id = m.topic_id;
  end if;
  if v_lesson.status = 'draft' then
    update public.learning_lessons set status = 'published' where id = m.lesson_id;
  end if;
  update public.learning_flashcards set status = 'published'
    where id = any(m.card_ids) and status = 'draft';
  foreach v_id in array m.question_ids loop
    if (select status from public.learning_questions where id = v_id) = 'draft' then
      perform public.admin_publish_question(v_id);
    end if;
  end loop;
  foreach v_id in array m.exercise_ids loop
    if (select status from public.learning_exercises where id = v_id) = 'draft' then
      perform public.admin_publish_exercise(v_id);
    end if;
  end loop;
  if m.quiz_id is not null and v_quiz.status = 'draft' then
    perform public.admin_publish_quiz(m.quiz_id);
  end if;
  update public.learning_draft_packages set status = 'published',
    approved_by = auth.uid(), approved_at = now() where id = p_package_id;
end;
$$;
revoke all on function public.admin_publish_learning_package(uuid) from public, anon, authenticated;
grant execute on function public.admin_publish_learning_package(uuid) to authenticated;

commit;
