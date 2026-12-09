import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import accounts from '../api/student-accounts'
import changePassword from '../api/student-password'
import { studentEmail } from '../src/lib/student-identity'

const url = process.env.API_URL
const anonKey = process.env.ANON_KEY
const serviceKey = process.env.SERVICE_ROLE_KEY
if (!url || !anonKey || !serviceKey || !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
  throw new Error('Chỉ chạy với Supabase Local và khóa tạm của máy kiểm thử.')
}
process.env.SUPABASE_URL = url
process.env.SUPABASE_SECRET_KEY = serviceKey
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = anonKey
process.env.K12_ALLOW_LOCAL_SUPABASE = '1'

const authOptions = { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
const service = createClient(url, serviceKey, { auth: authOptions })
function client() { return createClient(url!, anonKey!, { auth: authOptions }) }
function request(path: string, token: string, body: unknown) {
  return new Request(`http://127.0.0.1:54321/api/${path}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}
async function signIn(username: string, password: string) {
  const c = client()
  const { data, error } = await c.auth.signInWithPassword({ email: studentEmail(username), password })
  assert.ifError(error)
  assert.ok(data.session)
  return { c, token: data.session.access_token, userId: data.user!.id }
}
async function createAccount(token: string, profileId: string, username: string) {
  const response = await accounts.fetch(request('student-accounts', token, {
    action: 'create', profileId, username, consentConfirmed: true,
  }))
  assert.equal(response.status, 200, JSON.stringify(await response.clone().json()))
  const data = await response.json()
  assert.equal(data.username, username)
  assert.ok(data.password.length >= 24)
  return data.password as string
}
async function change(token: string, oldPassword: string, newPassword: string) {
  const response = await changePassword.fetch(request('student-password', token, {
    currentPassword: oldPassword, password: newPassword,
  }))
  assert.equal(response.status, 200, JSON.stringify(await response.clone().json()))
}

test('Supabase Local: Auth thật, Function, RLS và khảo sát V1', async () => {
  const suffix = randomBytes(3).toString('hex')
  const adminEmail = `teacher-${suffix}@example.com`
  const adminPassword = `LocalTeacher-${randomBytes(12).toString('base64url')}aA1!`
  const { data: adminCreated, error: adminCreateError } = await service.auth.admin.createUser({
    email: adminEmail, password: adminPassword, email_confirm: true,
  })
  assert.ifError(adminCreateError)
  const adminId = adminCreated.user!.id
  assert.ifError((await service.from('admin_users').insert({ user_id: adminId })).error)
  const teacher = client()
  const { data: adminSignedIn, error: adminLoginError } = await teacher.auth.signInWithPassword({
    email: adminEmail, password: adminPassword,
  })
  assert.ifError(adminLoginError)
  const adminToken = adminSignedIn.session!.access_token

  const { data: survey, error: surveyError } = await service.from('student_surveys').insert({
    nickname: `Học sinh A ${suffix}`, daily_study_minutes: 15, math_score: 6,
    available_days: ['thu-2'], schedule_undecided: false, weak_math_topics: ['Căn thức'],
  }).select('id').single()
  assert.ifError(surveyError)
  const { data: profileId, error: approveError } = await teacher.rpc('admin_approve_survey', {
    p_survey_id: survey!.id,
  })
  assert.ifError(approveError)
  assert.ok(profileId)

  const usernameA = `hs_a_${suffix}`
  const tempA = await createAccount(adminToken, profileId, usernameA)
  const duplicate = await accounts.fetch(request('student-accounts', adminToken, {
    action: 'create', profileId, username: usernameA, consentConfirmed: true,
  }))
  assert.equal(duplicate.status, 409)
  const wrong = await client().auth.signInWithPassword({ email: studentEmail(usernameA), password: 'wrong' })
  assert.ok(wrong.error)
  const aFirst = await signIn(usernameA, tempA)
  assert.equal((await aFirst.c.rpc('student_access_state')).data, 'change_password')
  assert.equal((await aFirst.c.from('student_profiles').select('id')).data?.length, 0)
  assert.equal((await aFirst.c.from('student_surveys').select('id')).data?.length, 0)
  assert.equal((await aFirst.c.from('learning_sessions').insert({
    profile_id: profileId, study_date: '2026-12-08', duration_minutes: 15,
    target_minutes_at_time: 15, completed_exercises: 1, source: 'lesson_system',
  })).error?.code, '42501')

  const ownPasswordA = `Private-A-${randomBytes(10).toString('base64url')}aA1!`
  await change(aFirst.token, tempA, ownPasswordA)
  assert.notEqual((await aFirst.c.rpc('student_access_state')).data, 'active')
  const a = await signIn(usernameA, ownPasswordA)
  assert.equal((await a.c.rpc('student_access_state')).data, 'active')
  assert.deepEqual((await a.c.from('student_profiles').select('id')).data?.map((row) => row.id), [profileId])
  assert.deepEqual((await a.c.from('student_surveys').select('id')).data?.map((row) => row.id), [survey!.id])

  const { data: profileB, error: manualError } = await teacher.rpc('admin_create_student_manual', {
    p_nickname: `Học sinh B ${suffix}`, p_minutes: 10,
  })
  assert.ifError(manualError)
  const usernameB = `hs_b_${suffix}`
  const tempB = await createAccount(adminToken, profileB, usernameB)
  const bFirst = await signIn(usernameB, tempB)
  const ownPasswordB = `Private-B-${randomBytes(10).toString('base64url')}aA1!`
  await change(bFirst.token, tempB, ownPasswordB)
  const b = await signIn(usernameB, ownPasswordB)
  assert.deepEqual((await b.c.from('student_profiles').select('id')).data?.map((row) => row.id), [profileB])
  assert.equal((await b.c.from('student_surveys').select('id')).data?.length, 0)
  assert.equal((await b.c.from('student_profiles').update({ status: 'active' }).eq('id', profileId)).error?.code, '42501')
  assert.equal((await accounts.fetch(request('student-accounts', b.token, {
    action: 'reset', profileId,
  }))).status, 403)

  const resetResponse = await accounts.fetch(request('student-accounts', adminToken, {
    action: 'reset', profileId,
  }))
  assert.equal(resetResponse.status, 200, JSON.stringify(await resetResponse.clone().json()))
  const reset = await resetResponse.json()
  assert.notEqual((await a.c.rpc('student_access_state')).data, 'active')
  assert.ok((await client().auth.signInWithPassword({ email: studentEmail(usernameA), password: ownPasswordA })).error)
  const aReset = await signIn(usernameA, reset.password)
  assert.equal((await aReset.c.rpc('student_access_state')).data, 'change_password')
  assert.ifError((await teacher.rpc('admin_set_student_status', {
    p_profile_id: profileId, p_status: 'suspended',
  })).error)
  assert.equal((await aReset.c.rpc('student_access_state')).data, 'blocked')
  assert.equal((await aReset.c.from('student_profiles').select('id')).data?.length, 0)
  assert.equal((await service.from('student_surveys').select('id').eq('id', survey!.id)).data?.length, 1)
  assert.equal((await teacher.from('admin_users').select('user_id').eq('user_id', adminId)).data?.length, 1)
})
