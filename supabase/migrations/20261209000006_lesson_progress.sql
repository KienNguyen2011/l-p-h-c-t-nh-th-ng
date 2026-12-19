-- K12 V3: explicit, self-reported lesson progress. Run only after V3 approval.
begin;

create table public.lesson_progress (
  profile_id uuid not null references public.student_profiles(id) on delete restrict,
  lesson_id uuid not null references public.learning_lessons(id) on delete restrict,
  status text not null check (status in ('in_progress', 'completed', 'review')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (profile_id, lesson_id),
  check (status <> 'completed' or completed_at is not null)
);
create index lesson_progress_continue_idx on public.lesson_progress(profile_id, status, updated_at desc);
alter table public.lesson_progress enable row level security;
revoke all on public.lesson_progress from public, anon, authenticated;
grant select on public.lesson_progress to authenticated;

create policy lesson_progress_admin_read on public.lesson_progress for select to authenticated
  using ((select app_private.is_admin()));
create policy lesson_progress_student_own on public.lesson_progress for select to authenticated
  using ((select app_private.is_active_student(profile_id)));

-- A student's explicit action changes only their own row, for a published lesson.
-- This is self-reported reading progress, never a grade or time-on-task measurement.
create function public.set_lesson_progress(p_lesson_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_profile_id uuid;
begin
  if p_status not in ('in_progress', 'completed', 'review') or p_status is null then
    raise exception 'Invalid lesson progress status' using errcode = '22023';
  end if;
  select id into v_profile_id from public.student_profiles where auth_user_id = (select auth.uid());
  if v_profile_id is null or not app_private.is_active_student(v_profile_id) then
    raise exception 'Active student required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.learning_lessons l
    join public.learning_topics t on t.id = l.topic_id
    where l.id = p_lesson_id and l.status = 'published' and t.status = 'published'
  ) then
    raise exception 'Published lesson required' using errcode = '42501';
  end if;
  if p_status <> 'in_progress' and not exists (
    select 1 from public.lesson_progress
    where profile_id = v_profile_id and lesson_id = p_lesson_id
  ) then
    raise exception 'Start the lesson first' using errcode = '22023';
  end if;
  insert into public.lesson_progress(profile_id, lesson_id, status, completed_at)
    values (v_profile_id, p_lesson_id, p_status,
      case when p_status = 'completed' then now() else null end)
  on conflict (profile_id, lesson_id) do update
    set status = excluded.status,
        completed_at = case when excluded.status = 'completed'
          then coalesce(public.lesson_progress.completed_at, now())
          else public.lesson_progress.completed_at end,
        updated_at = now();
end;
$$;
revoke all on function public.set_lesson_progress(uuid, text) from public, anon, authenticated;
grant execute on function public.set_lesson_progress(uuid, text) to authenticated;

commit;
