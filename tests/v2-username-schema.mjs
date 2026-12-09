import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const baseSql = await readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8')
const v2Sql = await readFile(new URL('../supabase/migrations/20261130000001_student_management_v2.sql', import.meta.url), 'utf8')
const usernameSql = await readFile(new URL('../supabase/migrations/20261208000002_student_username_auth.sql', import.meta.url), 'utf8')
const nonceSql = await readFile(new URL('../supabase/migrations/20261209000003_student_link_nonce.sql', import.meta.url), 'utf8')
const setupAdminSql = await readFile(new URL('../supabase/setup-admin.sql', import.meta.url), 'utf8')
const db = await PGlite.create()
const admin = '11111111-1111-4111-8111-111111111111'
const student = '22222222-2222-4222-8222-222222222222'
const other = '33333333-3333-4333-8333-333333333333'
const session = '44444444-4444-4444-8444-444444444444'
const newerSession = '55555555-5555-4555-8555-555555555555'
let phase = 'bootstrap'

async function asRole(role, userId, sessionId, action) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId ?? ''])
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: userId, session_id: sessionId })])
  await db.exec(`set role ${role}`)
  try { return await action() } finally { await db.exec('reset role') }
}

async function denied(action, code) {
  await assert.rejects(action, (error) => !code || error.code === code)
}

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
    insert into auth.users (id, email, email_confirmed_at)
      values ('${admin}', 'admin@k12.test', now());
  `)
  await db.exec(baseSql)
  await db.exec(setupAdminSql.replace(
    "target_user_id uuid := '00000000-0000-0000-0000-000000000000';",
    `target_user_id uuid := '${admin}';`,
  ))
  const survey = (await db.query(`insert into public.student_surveys
    (nickname, daily_study_minutes, math_score, available_days,
      schedule_undecided, weak_math_topics, schema_version)
    values ('Hạt Dẻ', 15, 6, array['thu-2'], false, array['Căn thức'], 1)
    returning id`)).rows[0].id
  await db.exec(v2Sql)
  phase = 'username migration'
  await db.exec(usernameSql)
  await db.exec(nonceSql)
  const profileId = await asRole('authenticated', admin, null, async () =>
    (await db.query('select public.admin_approve_survey($1) as id', [survey])).rows[0].id)
  const manualId = await asRole('authenticated', admin, null, async () =>
    (await db.query("select public.admin_create_student_manual('Bạn khác', 10::smallint) as id")).rows[0].id)

  phase = 'prepare and atomic Auth link'
  await denied(() => asRole('authenticated', student, null, () =>
    db.query('select public.server_prepare_student_account($1,$2,$3)', [profileId, 'hat_de', true])), '42501')
  await asRole('service_role', null, null, async () => {
    await denied(() => db.query('select public.server_prepare_student_account($1,$2,$3)',
      [profileId, 'hạt_dẻ', true]))
    const prepared = await db.query('select public.server_prepare_student_account($1,$2,$3) as username',
      [profileId, 'HAT_DE', true])
    assert.equal(prepared.rows[0].username, 'hat_de')
    await denied(() => db.query('select public.server_prepare_student_account($1,$2,$3)',
      [manualId, 'hat_de', true]), '23505')
  })
  const internalEmail = 'hat_de@students.lophoctinhthuong.vercel.app'
  const linkNonce = (await db.query('select account_link_nonce as nonce from public.student_profiles where id=$1', [profileId])).rows[0].nonce
  assert.ok(linkNonce)
  await denied(() => db.query('insert into auth.users (id,email,email_confirmed_at) values ($1,$2,now())',
    [student, internalEmail]))
  assert.equal((await db.query('select count(*)::int as n from auth.users where id=$1', [student])).rows[0].n, 0)
  await denied(() => db.query('insert into auth.users (id,email,email_confirmed_at,raw_user_meta_data) values ($1,$2,now(),$3::jsonb)',
    [student, internalEmail, JSON.stringify({ k12_profile_id: profileId, k12_link_nonce: other })]))
  await db.query('insert into auth.users (id,email,email_confirmed_at,raw_user_meta_data) values ($1,$2,now(),$3::jsonb)',
    [student, internalEmail, JSON.stringify({ k12_profile_id: profileId, k12_link_nonce: linkNonce })])
  const linked = (await db.query('select auth_user_id,status,must_change_password,username,account_link_nonce from public.student_profiles where id=$1', [profileId])).rows[0]
  assert.equal(linked.auth_user_id, student)
  assert.equal(linked.status, 'pending')
  assert.equal(linked.must_change_password, true)
  assert.equal(linked.username, 'hat_de')
  assert.equal(linked.account_link_nonce, null)
  await denied(() => db.query('update auth.users set email=$1 where id=$2', ['other@example.org', student]))
  await db.query('insert into auth.sessions (id,user_id) values ($1,$2)', [session, student])

  phase = 'first password gate'
  await asRole('authenticated', student, session, async () => {
    assert.equal((await db.query('select public.student_access_state() as state')).rows[0].state, 'change_password')
    assert.equal((await db.query('select count(*)::int as n from public.student_profiles')).rows[0].n, 0)
    assert.equal((await db.query('select count(*)::int as n from public.student_surveys')).rows[0].n, 0)
    await denied(() => db.query("update public.student_profiles set username='hacker' where id=$1", [profileId]), '42501')
  })
  const firstChange = '88888888-8888-4888-8888-888888888888'
  await asRole('service_role', null, null, async () => {
    await db.query('select public.server_begin_student_password_change($1,$2)', [student, firstChange])
    await denied(() => db.query('select public.server_begin_student_password_reset($1,$2)',
      [profileId, '77777777-7777-4777-8777-777777777777']))
  })
  await asRole('service_role', null, null, () =>
    db.query('select public.server_complete_student_password_change($1,$2)', [student, firstChange]))
  await asRole('authenticated', student, session, async () => {
    assert.equal((await db.query('select public.student_access_state() as state')).rows[0].state, 'blocked')
    assert.equal((await db.query('select count(*)::int as n from public.student_profiles')).rows[0].n, 0)
  })
  await db.query('insert into auth.sessions (id,user_id,created_at) values ($1,$2,clock_timestamp())',
    [newerSession, student])
  await asRole('authenticated', student, newerSession, async () => {
    assert.equal((await db.query('select public.student_access_state() as state')).rows[0].state, 'active')
    assert.equal((await db.query('select count(*)::int as n from public.student_profiles')).rows[0].n, 1)
    assert.equal((await db.query('select count(*)::int as n from public.student_surveys')).rows[0].n, 1)
  })

  phase = 'reset and suspension'
  const operationId = '66666666-6666-4666-8666-666666666666'
  await asRole('service_role', null, null, async () => {
    const result = await db.query('select public.server_begin_student_password_reset($1,$2) as user_id',
      [profileId, operationId])
    assert.equal(result.rows[0].user_id, student)
    await denied(() => db.query('select public.server_begin_student_password_reset($1,$2)',
      [profileId, '77777777-7777-4777-8777-777777777777']))
    await db.query('select public.server_finish_student_password_reset($1,$2)', [profileId, operationId])
  })
  await asRole('authenticated', student, newerSession, async () => {
    assert.equal((await db.query('select public.student_access_state() as state')).rows[0].state, 'blocked')
    assert.equal((await db.query('select count(*)::int as n from public.student_profiles')).rows[0].n, 0)
  })
  await asRole('service_role', null, null, () =>
    db.query('select public.server_begin_student_password_change($1,$2)',
      [student, '99999999-9999-4999-8999-999999999999']))
  await asRole('service_role', null, null, () =>
    db.query('select public.server_complete_student_password_change($1,$2)',
      [student, '99999999-9999-4999-8999-999999999999']))
  await asRole('service_role', null, null, async () => {
    await db.query('select public.server_begin_student_password_change($1,$2)',
      [student, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'])
    await db.query('select public.server_abort_student_password_change($1,$2)',
      [student, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'])
  })
  await asRole('authenticated', admin, null, () =>
    db.query('select public.admin_set_student_status($1,$2)', [profileId, 'suspended']))
  assert.equal((await db.query('select count(*)::int as n from public.student_surveys')).rows[0].n, 1)
  assert.equal((await db.query('select count(*)::int as n from public.admin_users')).rows[0].n, 1)
  assert.equal((await db.query('select count(*)::int as n from public.student_profiles')).rows[0].n, 2)
  assert.equal((await db.query('select count(*)::int as n from auth.users where id=$1', [other])).rows[0].n, 0)
  console.log('V2 username migration: atomic link, first password gate, session gate, RLS, reset and V1 preservation passed')
} catch (error) {
  console.error(`V2 username schema failed in phase: ${phase}`)
  throw error
} finally {
  await db.close()
}
