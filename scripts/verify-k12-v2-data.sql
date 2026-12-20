-- Hash only. Compare before/after V3 dry-run on the same isolated restore.
set time zone 'UTC';
select jsonb_build_object(
  'counts', jsonb_build_array(
    (select count(*) from auth.users),
    (select count(*) from auth.identities),
    (select count(*) from public.admin_users),
    (select count(*) from public.student_surveys),
    (select count(*) from public.survey_settings),
    (select count(*) from public.student_profiles),
    (select count(*) from public.learning_goals),
    (select count(*) from public.learning_sessions),
    (select count(*) from public.topic_progress),
    (select count(*) from public.teacher_notes)
  ),
  'hashes', jsonb_build_array(
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from auth.users x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from auth.identities x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from public.admin_users x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from public.student_surveys x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from public.survey_settings x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from public.student_profiles x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from public.learning_goals x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from public.learning_sessions x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from public.topic_progress x),
    (select md5(coalesce(string_agg(to_jsonb(x)::text, E'\n' order by to_jsonb(x)::text), '')) from public.teacher_notes x)
  )
)::text;
