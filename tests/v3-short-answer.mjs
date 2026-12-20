import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const sql = async (path) => readFile(new URL(path, import.meta.url), 'utf8')
const db = await PGlite.create()
const admin = '11111111-1111-4111-8111-111111111111'
const student = '22222222-2222-4222-8222-222222222222'
const session = '44444444-4444-4444-8444-444444444444'
let phase = 'setup'
async function as(role, userId, sessionId, action) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId ?? ''])
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: userId, session_id: sessionId })])
  await db.exec(`set role ${role}`)
  try { return await action() } finally { await db.exec('reset role') }
}
async function one(query, params = []) { return (await db.query(query, params)).rows[0] }

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users (
      id uuid primary key, email text unique, email_confirmed_at timestamptz,
      raw_app_meta_data jsonb not null default '{}'::jsonb,
      raw_user_meta_data jsonb not null default '{}'::jsonb
    );
    create table auth.sessions (
      id uuid primary key, user_id uuid not null references auth.users(id),
      created_at timestamptz not null default clock_timestamp()
    );
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
    $$;
    grant usage on schema auth to authenticated;
    grant execute on function auth.uid(), auth.jwt() to authenticated;
    insert into auth.users(id,email,email_confirmed_at) values
      ('${admin}','teacher@example.test',now()),
      ('${student}','synthetic@example.test',now());
    insert into auth.sessions(id,user_id) values ('${session}','${student}');
  `)
  await db.exec(await sql('../supabase/schema.sql'))
  for (const migration of [
    '20261130000001_student_management_v2.sql',
    '20261208000002_student_username_auth.sql',
    '20261209000003_student_link_nonce.sql',
    '20261209000004_learning_platform.sql',
    '20261209000005_learning_exercises.sql',
    '20261209000006_lesson_progress.sql',
    '20261209000007_true_false_questions.sql',
    '20261209000008_learning_package_approval.sql',
    '20261209000009_quiz_kind.sql',
    '20261209000010_exercise_response_type.sql',
  ]) await db.exec(await sql(`../supabase/migrations/${migration}`))
  await db.query('insert into public.admin_users(user_id) values ($1)', [admin])
  await db.query(`insert into public.student_profiles
    (auth_user_id,nickname,status,baseline_daily_minutes,username,activated_at,joined_at)
    values ($1,'Bạn học giả','active',10,'synthetic_student',now(),now())`, [student])
  const topic = await as('authenticated', admin, null, () =>
    one("insert into public.learning_topics(code,title,status) values ('A1','Phương trình','published') returning id"))
  const lesson = await as('authenticated', admin, null, () =>
    one('insert into public.learning_lessons(topic_id,title,body,status) values ($1,$2,$3,$4) returning id',
      [topic.id, 'Phương trình bậc nhất', 'Đặt ẩn và giải.', 'published']))
  phase = 'default essay and short answer draft'
  const essay = await as('authenticated', admin, null, () =>
    one(`insert into public.learning_exercises(lesson_id,title,problem,difficulty)
      values ($1,'Bài tự luận','Giải 2x + 1 = 5 và giải thích.', 'CB') returning id,response_type`, [lesson.id]))
  assert.equal(essay.response_type, 'essay')
  const short = await as('authenticated', admin, null, async () => {
    const row = await one(`insert into public.learning_exercises(lesson_id,title,problem,difficulty,response_type)
      values ($1,'Đáp án ngắn','Tính nghiệm của 2x + 1 = 5.', 'CB','short_answer') returning id,status`, [lesson.id])
    await db.query('insert into public.learning_exercise_keys(exercise_id,solution) values ($1,$2)',
      [row.id, 'Trừ 1 hai vế rồi chia 2, được x bằng 2.'])
    return row
  })
  assert.equal(short.status, 'draft')
  await as('authenticated', student, session, async () => {
    assert.equal((await one('select count(*)::int as n from public.learning_exercises where id=$1', [short.id])).n, 0)
    await assert.rejects(() => db.query('select public.submit_learning_exercise($1,$2,$3)',
      [short.id, 'x = 2', '55555555-5555-4555-8555-555555555555']))
  })
  await as('authenticated', admin, null, () => db.query('select public.admin_publish_exercise($1)', [short.id]))
  await assert.rejects(() => as('authenticated', admin, null, () =>
    db.query("update public.learning_exercises set response_type='essay' where id=$1", [short.id])))
  phase = 'short answer submission and manual grading'
  await as('authenticated', student, session, async () => {
    assert.equal((await one('select response_type from public.learning_exercises where id=$1', [short.id])).response_type, 'short_answer')
    assert.equal((await one('select count(*)::int as n from public.learning_exercise_keys')).n, 0)
    await assert.rejects(() => db.query('select public.submit_learning_exercise($1,$2,$3)',
      [short.id, 'x'.repeat(301), '66666666-6666-4666-8666-666666666666']))
  })
  assert.equal((await one('select count(*)::int as n from public.learning_exercise_submissions')).n, 0)
  const submission = await as('authenticated', student, session, () =>
    one('select public.submit_learning_exercise($1,$2,$3) as id',
      [short.id, 'x = 2', '77777777-7777-4777-8777-777777777777']))
  assert.equal((await one('select score from public.learning_exercise_submissions where id=$1', [submission.id])).score, null)
  assert.equal((await as('authenticated', student, session, () =>
    one('select solution from public.learning_exercise_review($1)', [submission.id]))).solution.includes('x bằng 2'), true)
  await assert.rejects(() => as('authenticated', student, session, () =>
    db.query('update public.learning_exercise_submissions set score=10 where id=$1', [submission.id])))
  await as('authenticated', admin, null, () =>
    db.query('select public.admin_grade_exercise($1,$2,$3)', [submission.id, 8, 'Đúng kết quả; cần nêu phép biến đổi.']))
  assert.equal(Number((await one('select score from public.learning_exercise_submissions where id=$1', [submission.id])).score), 8)
  phase = 'essay RPC unchanged'
  await as('authenticated', admin, null, async () => {
    await db.query('insert into public.learning_exercise_keys(exercise_id,solution) values ($1,$2)',
      [essay.id, 'Trừ 1 hai vế, được 2x bằng 4; chia 2, x bằng 2.'])
    await db.query('select public.admin_publish_exercise($1)', [essay.id])
  })
  const essaySubmission = await as('authenticated', student, session, () =>
    one('select public.submit_learning_exercise($1,$2,$3) as id',
      [essay.id, 'x'.repeat(301), '88888888-8888-4888-8888-888888888888']))
  assert.ok(essaySubmission.id)
  console.log('V3 short answer: draft gate, length limit, manual grading and essay compatibility passed')
} catch (error) {
  console.error(`V3 short answer failed in phase: ${phase}`)
  throw error
} finally {
  await db.close()
}
