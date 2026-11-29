import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const sql = await readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8')
const setupAdminSql = await readFile(new URL('../supabase/setup-admin.sql', import.meta.url), 'utf8')
const db = await PGlite.create()
const adminId = '11111111-1111-4111-8111-111111111111'
const studentId = '22222222-2222-4222-8222-222222222222'
const secondStudentId = '33333333-3333-4333-8333-333333333333'
let phase = 'bootstrap'

async function asRole(role, userId, action) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId ?? ''])
  await db.exec(`set role ${role}`)
  try { return await action() } finally { await db.exec('reset role') }
}

async function denied(action, code = '42501') {
  await assert.rejects(action, (error) => error.code === code)
}

function surveyInsert(id) {
  return db.query(`insert into public.student_surveys
    (id, nickname, daily_study_minutes, math_score, available_days, schedule_undecided, schema_version)
    values ($1, 'Học sinh', 15, 7.5, array['thu-2'], false, 1)`, [id])
}

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to authenticated;
    grant execute on function auth.uid() to authenticated;
    insert into auth.users values ('${adminId}');
  `)

  phase = 'first schema run'
  await db.exec(sql)
  phase = 'second schema run'
  await db.exec(sql)

  await asRole('anon', null, async () => {
    const result = await db.query('select is_open from public.survey_settings where id = 1')
    assert.equal(result.rows[0].is_open, false)
    await denied(() => surveyInsert(studentId))
    await denied(() => db.query('select * from public.student_surveys'))
    await denied(() => db.query('update public.survey_settings set is_open = true where id = 1'))
  })

  await asRole('authenticated', secondStudentId, async () => {
    const result = await db.query('select * from public.admin_users')
    assert.equal(result.rows.length, 0)
    const surveys = await db.query('select * from public.student_surveys')
    assert.equal(surveys.rows.length, 0)
    const update = await db.query('update public.survey_settings set is_open = true where id = 1 returning id')
    assert.equal(update.rows.length, 0)
    await denied(() => db.query('insert into public.admin_users(user_id) values ($1)', [secondStudentId]))
  })

  phase = 'admin grant script'
  const configuredAdminSql = setupAdminSql.replace(
    "target_user_id uuid := '00000000-0000-0000-0000-000000000000';",
    `target_user_id uuid := '${adminId}';`,
  )
  assert.notEqual(configuredAdminSql, setupAdminSql)
  await db.exec(configuredAdminSql)
  await db.exec(configuredAdminSql)
  const membership = await db.query('select user_id from public.admin_users')
  assert.equal(membership.rows.length, 1)
  await asRole('authenticated', adminId, async () => {
    const result = await db.query('update public.survey_settings set is_open = true where id = 1 returning is_open')
    assert.equal(result.rows[0].is_open, true)
  })

  await asRole('anon', null, async () => {
    await surveyInsert(studentId)
    await denied(() => db.query(`insert into public.student_surveys
      (id, nickname, daily_study_minutes, math_score, available_days, schedule_undecided, schema_version)
      values ($1, 'Sai điểm', 15, 11, array['thu-2'], false, 1)`, [secondStudentId]), '23514')
    await denied(() => db.query('select * from public.student_surveys'))
  })

  await asRole('authenticated', adminId, async () => {
    const result = await db.query('select nickname from public.student_surveys')
    assert.equal(result.rows.length, 1)
    await db.query('update public.survey_settings set is_open = false where id = 1')
  })

  await asRole('anon', null, async () => {
    await denied(() => surveyInsert(secondStudentId))
  })

  phase = 'third schema run'
  await db.exec(sql)
  const settings = await db.query('select is_open from public.survey_settings where id = 1')
  const surveys = await db.query('select id from public.student_surveys')
  assert.equal(settings.rows[0].is_open, false)
  assert.equal(surveys.rows.length, 1)

  await db.exec(`
    drop policy student_surveys_admin_read on public.student_surveys;
    create policy student_surveys_admin_read on public.student_surveys
      for all to authenticated using (true) with check (true);
  `)
  phase = 'unsafe existing policy check'
  await denied(() => db.exec(sql), 'P0001')
  console.log('Schema and RLS checks passed')
} catch (error) {
  console.error({ phase, code: error.code, message: error.message, detail: error.detail, hint: error.hint, position: error.position, where: error.where })
  process.exitCode = 1
} finally {
  await db.close()
}
