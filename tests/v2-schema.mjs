import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const baseSql = await readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8')
const migration = await readFile(new URL('../supabase/migrations/20261130000001_student_management_v2.sql', import.meta.url), 'utf8')
const setupAdminSql = await readFile(new URL('../supabase/setup-admin.sql', import.meta.url), 'utf8')
const db = await PGlite.create()
const admin = '11111111-1111-4111-8111-111111111111'
const users = [
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
  '44444444-4444-4444-8444-444444444444',
]
const surveys = [
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
]
let phase = 'bootstrap'

async function asRole(role, userId, action) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId ?? ''])
  await db.exec(`set role ${role}`)
  try { return await action() } finally { await db.exec('reset role') }
}

async function denied(action, code = '42501') {
  await assert.rejects(action, (error) => error.code === code)
}

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users (
      id uuid primary key, email text unique, email_confirmed_at timestamptz
    );
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to authenticated;
    grant execute on function auth.uid() to authenticated;
    insert into auth.users (id, email, email_confirmed_at)
      values ('${admin}', 'admin@k12.test', now());
  `)
  await db.exec(baseSql)
  await db.exec(setupAdminSql.replace(
    "target_user_id uuid := '00000000-0000-0000-0000-000000000000';",
    `target_user_id uuid := '${admin}';`,
  ))
  for (const [i, id] of surveys.entries()) {
    await db.query(`insert into public.student_surveys
      (id, nickname, daily_study_minutes, math_score, available_days,
        schedule_undecided, weak_math_topics, schema_version)
      values ($1, $2, $3, $4, array['thu-2'], false, array['Phương trình'], 1)`,
    [id, `TEST_STUDENT_${i + 1}`, [10, 15, 20][i], [3.5, 7, 9.5][i]])
  }

  phase = 'migration'
  await db.exec(migration)
  await asRole('service_role', null, async () => {
    assert.equal((await db.query('select count(*)::int as n from public.admin_users')).rows[0].n, 1)
    assert.equal((await db.query('select count(*)::int as n from public.student_profiles')).rows[0].n, 0)
  })
  assert.equal((await db.query('select is_open from public.survey_settings where id = 1')).rows[0].is_open, false)
  assert.equal((await db.query('select count(*)::int as n from public.student_surveys')).rows[0].n, 3)

  phase = 'approval and goals'
  const profiles = []
  await asRole('authenticated', admin, async () => {
    for (const id of surveys) {
      const result = await db.query('select public.admin_approve_survey($1) as id', [id])
      profiles.push(result.rows[0].id)
    }
    const duplicate = await db.query('select public.admin_approve_survey($1) as id', [surveys[0]])
    assert.equal(duplicate.rows[0].id, profiles[0])
    const manual = await db.query("select public.admin_create_student_manual('Học sinh mới', 15::smallint, null) as id")
    profiles.push(manual.rows[0].id)
    await denied(() => db.query('select public.admin_set_student_status($1, $2)', [profiles[0], 'active']), 'P0001')
  })
  const profileRows = (await db.query('select * from public.student_profiles order by student_code')).rows
  assert.equal(profileRows.length, 4)
  assert.equal(new Set(profileRows.map((row) => row.student_code)).size, 4)
  assert.equal(profileRows[0].baseline_math_score, '3.5')
  assert.equal(profileRows[3].survey_id, null)
  assert.equal((await db.query('select count(*)::int as n from public.learning_goals')).rows[0].n, 4)
  await asRole('authenticated', admin, async () => {
    await db.query('select public.admin_update_student_profile($1, $2, $3)',
      [profiles[0], 'Hạt Dẻ mới', 'Tên kiểm thử'])
  })
  assert.equal((await db.query('select nickname from public.student_profiles where id = $1', [profiles[0]])).rows[0].nickname, 'Hạt Dẻ mới')
  assert.equal((await db.query('select nickname from public.student_surveys where id = $1', [surveys[0]])).rows[0].nickname, 'TEST_STUDENT_1')
  await asRole('anon', null, async () => {
    await denied(() => db.query('select * from public.student_profiles'))
    await denied(() => db.query('select * from public.teacher_notes'))
  })

  phase = 'invite and activation'
  await asRole('authenticated', admin, async () => {
    await denied(() => db.query('select public.admin_prepare_student_invitation($1, $2, false)',
      [profiles[0], 'student1@k12.test']), 'P0001')
    for (let i = 0; i < 3; i++) {
      await db.query('select public.admin_prepare_student_invitation($1, $2, true)',
        [profiles[i], `student${i + 1}@k12.test`])
    }
    await denied(() => db.query('select public.admin_prepare_student_invitation($1, $2, true)',
      [profiles[0], 'changed@k12.test']), 'P0001')
  })
  for (let i = 0; i < 3; i++) {
    await db.query('insert into auth.users (id, email) values ($1, $2)',
      [users[i], `student${i + 1}@k12.test`])
  }
  assert.equal((await db.query('select auth_user_id from public.student_profiles where id = $1', [profiles[0]])).rows[0].auth_user_id, users[0])
  await asRole('authenticated', users[0], async () => {
    assert.equal((await db.query('select count(*)::int as n from public.student_profiles')).rows[0].n, 0)
    await denied(() => db.query('select public.admin_approve_survey($1)', [surveys[0]]))
    await denied(() => db.query('select public.admin_update_student_profile($1, $2, $3)',
      [profiles[0], 'Tự sửa', null]))
    await denied(() => db.query('select public.server_activate_student($1)', [users[0]]))
  })
  await asRole('authenticated', admin, async () => {
    await denied(() => db.query('select public.admin_prepare_student_invitation($1, $2, true)',
      [profiles[3], 'student1@k12.test']), 'P0001')
    for (let i = 0; i < 3; i++) {
      await db.query('select public.admin_mark_student_invited($1)', [profiles[i]])
    }
  })
  for (const id of users) await db.query('update auth.users set email_confirmed_at = now() where id = $1', [id])
  for (const id of users) {
    await asRole('service_role', null, async () => {
      await db.query('select public.server_activate_student($1)', [id])
    })
  }

  phase = 'admin records real progress'
  await asRole('authenticated', admin, async () => {
    await db.query("update public.learning_goals set target_minutes = 20, short_term_goal = 'Ôn phương trình' where profile_id = $1", [profiles[0]])
    await db.query("insert into public.learning_sessions (profile_id, study_date, duration_minutes, completed_exercises, quiz_score, topic, source) values ($1, '2026-11-30', 20, 3, 8, 'Phương trình', 'teacher')", [profiles[0]])
    await denied(() => db.query("insert into public.learning_sessions (profile_id, study_date, duration_minutes) values ($1, (now() at time zone 'Asia/Ho_Chi_Minh')::date + 1, 10)", [profiles[0]]), 'P0001')
    await denied(() => db.query("update public.learning_sessions set study_date = (now() at time zone 'Asia/Ho_Chi_Minh')::date + 1 where profile_id = $1", [profiles[0]]), 'P0001')
    await db.query("insert into public.topic_progress (profile_id, topic, assessed_score) values ($1, 'Phương trình', 8)", [profiles[0]])
    await db.query("insert into public.teacher_notes (profile_id, content, visibility) values ($1, 'Ghi chú nội bộ', 'internal'), ($1, 'Em tiến bộ rồi!', 'student')", [profiles[0]])
  })
  const session = (await db.query('select target_minutes_at_time from public.learning_sessions where profile_id = $1', [profiles[0]])).rows[0]
  assert.equal(session.target_minutes_at_time, 20)
  assert.equal((await db.query('select math_score from public.student_surveys where id = $1', [surveys[0]])).rows[0].math_score, '3.5')

  phase = 'student isolation'
  await asRole('authenticated', users[0], async () => {
    assert.deepEqual((await db.query('select id from public.student_profiles')).rows.map((row) => row.id), [profiles[0]])
    assert.deepEqual((await db.query('select id from public.student_surveys')).rows.map((row) => row.id), [surveys[0]])
    assert.equal((await db.query('select target_minutes from public.learning_goals')).rows[0].target_minutes, 20)
    assert.equal((await db.query('select count(*)::int as n from public.learning_sessions')).rows[0].n, 1)
    assert.equal((await db.query('select count(*)::int as n from public.topic_progress')).rows[0].n, 1)
    assert.deepEqual((await db.query('select content from public.teacher_notes')).rows.map((row) => row.content), ['Em tiến bộ rồi!'])
    assert.equal((await db.query("update public.learning_goals set target_minutes = 10 where profile_id = $1 returning id", [profiles[0]])).rows.length, 0)
    await denied(() => db.query("insert into public.teacher_notes (profile_id, content) values ($1, 'Tự ghi')", [profiles[0]]))
    await denied(() => db.query("insert into public.learning_sessions (profile_id, duration_minutes, completed_exercises) values ($1, 30, 10)", [profiles[0]]))
    await denied(() => db.query("insert into public.topic_progress (profile_id, topic, assessed_score) values ($1, 'Phương trình', 10)", [profiles[0]]))
    await denied(() => db.query("update public.student_profiles set status = 'active' where id = $1", [profiles[0]]))
    assert.equal((await db.query('select count(*)::int as n from public.admin_users')).rows[0].n, 0)
  })
  await asRole('authenticated', users[1], async () => {
    assert.deepEqual((await db.query('select id from public.student_profiles')).rows.map((row) => row.id), [profiles[1]])
    assert.equal((await db.query('select count(*)::int as n from public.learning_sessions')).rows[0].n, 0)
    assert.equal((await db.query('select count(*)::int as n from public.teacher_notes')).rows[0].n, 0)
  })
  await asRole('authenticated', admin, async () => {
    assert.equal((await db.query('select count(*)::int as n from public.student_profiles')).rows[0].n, 4)
    assert.equal((await db.query('select count(*)::int as n from public.learning_sessions')).rows[0].n, 1)
  })
  await asRole('authenticated', admin, async () => {
    await db.query("select public.admin_set_student_status($1, 'suspended')", [profiles[0]])
  })
  await asRole('authenticated', users[0], async () => {
    for (const table of ['student_profiles', 'student_surveys', 'learning_goals', 'learning_sessions', 'topic_progress', 'teacher_notes']) {
      assert.equal((await db.query(`select count(*)::int as n from public.${table}`)).rows[0].n, 0, `${table} must be hidden after suspension`)
    }
  })
  await asRole('authenticated', admin, async () => {
    await db.query("select public.admin_set_student_status($1, 'active')", [profiles[0]])
  })
  await asRole('authenticated', users[0], async () => {
    assert.equal((await db.query('select count(*)::int as n from public.student_profiles')).rows[0].n, 1)
  })

  phase = 'legacy schema compatibility'
  await db.exec(baseSql)
  assert.equal((await db.query('select is_open from public.survey_settings where id = 1')).rows[0].is_open, false)
  assert.equal((await db.query('select count(*)::int as n from public.student_surveys')).rows[0].n, 3)
  console.log('V2 migration, approval, RLS, activation, suspension and survey preservation passed')
} catch (error) {
  console.error({ phase, code: error.code, message: error.message, detail: error.detail, hint: error.hint, where: error.where })
  process.exitCode = 1
} finally {
  await db.close()
}
