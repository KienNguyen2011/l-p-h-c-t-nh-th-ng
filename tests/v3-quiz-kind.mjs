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
  ]) await db.exec(await sql(`../supabase/migrations/${migration}`))

  await db.query('insert into public.admin_users(user_id) values ($1)', [admin])
  await db.query(`insert into public.student_profiles
    (auth_user_id,nickname,status,baseline_daily_minutes,username,activated_at,joined_at)
    values ($1,'Bạn học giả','active',10,'synthetic_student',now(),now())`, [student])
  phase = 'quiz kind constraints and visibility'
  const topic = await as('authenticated', admin, null, () =>
    one("insert into public.learning_topics(code,title,status) values ('N0','Đầu vào','published') returning id"))
  const question = await as('authenticated', admin, null, () =>
    one(`insert into public.learning_questions(topic_id,stem,options,difficulty)
      values ($1,'Tính giá trị của 2 + 3.', '["4","5","6","7"]'::jsonb,'CB') returning id`, [topic.id]))
  await as('authenticated', admin, null, async () => {
    await db.query(`insert into public.learning_question_keys(question_id,correct_index,explanation)
      values ($1,1,'Cộng hai số tự nhiên 2 và 3 ta được 5.')`, [question.id])
    await db.query('select public.admin_publish_question($1)', [question.id])
  })
  const existing = await as('authenticated', admin, null, () =>
    one('insert into public.learning_quizzes(topic_id,title,recommended_minutes) values ($1,$2,10) returning id,quiz_kind', [topic.id, 'Bài luyện thường']))
  assert.equal(existing.quiz_kind, 'practice')
  await as('authenticated', student, session, async () => {
    assert.equal((await one('select count(*)::int as n from public.learning_quizzes where id=$1', [existing.id])).n, 0)
    await assert.rejects(() => db.query('select public.start_learning_quiz($1)', [existing.id]))
  })
  await assert.rejects(() => as('authenticated', student, session, () =>
    db.query('insert into public.learning_quizzes(topic_id,title,recommended_minutes,quiz_kind) values ($1,$2,10,$3)', [topic.id, 'Bài giả mạo', 'diagnostic'])))
  await assert.rejects(() => as('authenticated', admin, null, () =>
    db.query('insert into public.learning_quizzes(topic_id,title,recommended_minutes,quiz_kind) values ($1,$2,10,$3)', [topic.id, 'Bài không hợp lệ', 'other'])))
  for (const kind of ['topic_test', 'diagnostic']) {
    const quiz = await as('authenticated', admin, null, async () => {
      const row = await one(`insert into public.learning_quizzes(topic_id,title,recommended_minutes,quiz_kind)
        values ($1,$2,10,$3) returning id,status,quiz_kind`, [topic.id, `Bài ${kind}`, kind])
      assert.equal(row.status, 'draft')
      await db.query('insert into public.learning_quiz_items(quiz_id,question_id,position) values ($1,$2,1)', [row.id, question.id])
      await db.query('select public.admin_publish_quiz($1)', [row.id])
      return row
    })
    await as('authenticated', student, session, async () => {
      const visible = await one('select quiz_kind from public.learning_quizzes where id=$1', [quiz.id])
      assert.equal(visible.quiz_kind, kind)
      assert.equal((await one('select count(*)::int as n from public.learning_question_keys')).n, 0)
      const attempt = await one('select public.start_learning_quiz($1) as id', [quiz.id])
      await assert.rejects(() => db.query('select * from public.learning_quiz_review($1)', [attempt.id]))
      const result = await one('select public.submit_learning_quiz($1,$2::jsonb) as value',
        [attempt.id, JSON.stringify({ [question.id]: 1 })])
      assert.equal(Number(result.value.score), 10)
      assert.equal((await one('select * from public.learning_quiz_review($1)', [attempt.id])).correct_index, 1)
    })
  }
  await assert.rejects(() => as('authenticated', student, session, () =>
    db.query('update public.learning_quizzes set quiz_kind=$1 where id=$2', ['practice', existing.id])))
  await assert.rejects(() => as('authenticated', admin, null, () =>
    db.query('update public.learning_quizzes set quiz_kind=$1 where id=$2', ['diagnostic', existing.id])))
  console.log('V3 quiz kind: default, labels, draft gate, server scoring and answer gate passed')
} catch (error) {
  console.error(`V3 quiz kind failed in phase: ${phase}`)
  throw error
} finally {
  await db.close()
}
