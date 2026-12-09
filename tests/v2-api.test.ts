import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import accounts from '../api/student-accounts'
import password from '../api/student-password'
import { studentEmail } from '../src/lib/student-identity'

const originalFetch = globalThis.fetch
const originalEnv = {
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  VITE_SUPABASE_PUBLISHABLE_KEY: process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
}
const adminId = '11111111-1111-4111-8111-111111111111'
const studentId = '22222222-2222-4222-8222-222222222222'
const profileId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const linkNonce = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const email = studentEmail('hat_de')

function configure() {
  process.env.SUPABASE_URL = 'https://aefwauddlaywblmnthhg.supabase.co'
  process.env.SUPABASE_SECRET_KEY = 'test-only-secret-placeholder'
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'test-only-publishable-placeholder'
}

afterEach(() => {
  globalThis.fetch = originalFetch
  for (const [name, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[name as keyof typeof originalEnv]
    else process.env[name as keyof typeof originalEnv] = value
  }
})

function request(path: 'student-accounts' | 'student-password', body: unknown, bearer = true) {
  return new Request(`https://k12.test/api/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(bearer ? { Authorization: 'Bearer mock-token' } : {}) },
    body: JSON.stringify(body),
  })
}

type Options = { who?: 'admin' | 'student'; admin?: boolean; linked?: boolean;
  suspended?: boolean; prepareFails?: boolean; createFails?: boolean;
  updateFails?: boolean; signInFails?: boolean; logoutFails?: boolean; authEmail?: string; noNonce?: boolean }

function fakeSupabase(options: Options = {}) {
  const calls: string[] = []
  const bodies: Record<string, Record<string, unknown>> = {}
  let profileReads = 0
  globalThis.fetch = async (input, init) => {
    const req = input instanceof Request ? input : new Request(input, init)
    const path = new URL(req.url).pathname
    const key = `${req.method} ${path}`
    calls.push(key)
    const json = (data: unknown, status = 200) => Response.json(data, { status })
    if (key === 'GET /auth/v1/user') return json({ user: {
      id: options.who === 'student' ? studentId : adminId,
      email: options.who === 'student' ? email : 'admin@k12.test',
      email_confirmed_at: '2026-12-08T00:00:00Z',
    } })
    if (key === 'GET /rest/v1/admin_users') return json(options.admin === false ? null : { user_id: adminId })
    if (key === 'POST /rest/v1/rpc/server_prepare_student_account') {
      return options.prepareFails ? json({ code: '23505', message: 'username đã tồn tại' }, 409) : json('hat_de')
    }
    if (key === 'GET /rest/v1/student_profiles') {
      profileReads++
      return json({ id: profileId, student_code: 'K12-000001', username: 'hat_de',
        account_link_nonce: options.noNonce ? null : linkNonce,
        auth_user_id: options.who === 'student' || options.linked || profileReads > 1 ? studentId : null,
        status: options.suspended ? 'suspended' : 'pending', must_change_password: true })
    }
    if (key === 'POST /auth/v1/admin/users') {
      bodies.create = await req.json() as Record<string, unknown>
      return options.createFails ? json({ code: 'unexpected_failure' }, 400)
        : json({ id: studentId, email, email_confirmed_at: '2026-12-08T00:00:00Z' })
    }
    if (key === `GET /auth/v1/admin/users/${studentId}`) {
      return json({ user: { id: studentId, email: options.authEmail ?? email } })
    }
    if (key === 'POST /rest/v1/rpc/server_begin_student_password_reset') return json(studentId)
    if (key === 'POST /rest/v1/rpc/server_begin_student_password_change') return json(profileId)
    if (key === 'POST /rest/v1/rpc/server_abort_student_password_change') return json(null)
    if (key === `PUT /auth/v1/admin/users/${studentId}`) {
      bodies.update = await req.json() as Record<string, unknown>
      return options.updateFails ? json({ code: 'update_failed' }, 500) : json({ id: studentId })
    }
    if (key === 'POST /auth/v1/token') {
      bodies.token = await req.json() as Record<string, unknown>
      return options.signInFails ? json({ code: 'invalid_credentials' }, 400)
        : json({ access_token: 'mock-access', refresh_token: 'mock-refresh', token_type: 'bearer', expires_in: 3600,
          user: { id: studentId, email, app_metadata: {}, user_metadata: {} } })
    }
    if (key === 'POST /auth/v1/logout') {
      return options.logoutFails ? json({ code: 'logout_failed' }, 500) : new Response(null, { status: 204 })
    }
    if (key === 'POST /rest/v1/rpc/server_finish_student_password_reset') return json(null)
    if (key === 'POST /rest/v1/rpc/server_complete_student_password_change') return json(profileId)
    throw new Error(`Unexpected Supabase request: ${key}`)
  }
  return { calls, bodies }
}

test('Function từ chối Supabase không phải K12', async () => {
  configure(); process.env.SUPABASE_URL = 'https://other-project.supabase.co'
  const result = await accounts.fetch(request('student-accounts',
    { action: 'create', profileId, username: 'hat_de', consentConfirmed: true }))
  assert.equal(result.status, 503)
  assert.equal((await result.json()).code, 'wrong_project')
})

test('Auth Admin API không được gọi khi thiếu JWT, sai quyền hoặc đầu vào', async () => {
  configure()
  const fake = fakeSupabase({ admin: false })
  const body = { action: 'create', profileId, username: 'hat_de', consentConfirmed: true }
  assert.equal((await accounts.fetch(request('student-accounts', body, false))).status, 401)
  assert.equal((await accounts.fetch(request('student-accounts', body))).status, 403)
  assert.equal(fake.calls.includes('POST /auth/v1/admin/users'), false)
  const bad = fakeSupabase()
  assert.equal((await accounts.fetch(request('student-accounts',
    { ...body, username: 'hạt dẻ', consentConfirmed: false }))).status, 400)
  assert.equal(bad.calls.includes('POST /rest/v1/rpc/server_prepare_student_account'), false)
})

test('tạo Auth user trực tiếp với email kỹ thuật, mật khẩu ngẫu nhiên, không gửi thư', async () => {
  configure()
  const fake = fakeSupabase()
  const result = await accounts.fetch(request('student-accounts',
    { action: 'create', profileId, username: 'HAT_DE', consentConfirmed: true }))
  assert.equal(result.status, 200, fake.calls.join(' | '))
  const data = await result.json()
  assert.equal(data.status, 'created')
  assert.equal(data.username, 'hat_de')
  assert.ok(data.password.length >= 24)
  assert.equal(result.headers.get('cache-control'), 'no-store')
  assert.equal(fake.bodies.create.email, email)
  assert.equal(fake.bodies.create.email_confirm, true)
  assert.deepEqual(fake.bodies.create.user_metadata, { k12_profile_id: profileId, k12_link_nonce: linkNonce })
  assert.equal(fake.calls.some((call) => /invite|recover|magiclink/.test(call)), false)
  assert.ok(fake.calls.indexOf('POST /rest/v1/rpc/server_prepare_student_account') < fake.calls.indexOf('POST /auth/v1/admin/users'))
})

test('username trùng, hồ sơ đã liên kết hoặc createUser lỗi không phát mật khẩu', async () => {
  configure()
  for (const options of [{ prepareFails: true }, { linked: true }, { noNonce: true }, { createFails: true }]) {
    const fake = fakeSupabase(options)
    const result = await accounts.fetch(request('student-accounts',
      { action: 'create', profileId, username: 'hat_de', consentConfirmed: true }))
    assert.equal(result.status, 409)
    assert.equal((await result.json()).password, undefined)
    if (options.prepareFails || options.linked || options.noNonce) assert.equal(fake.calls.includes('POST /auth/v1/admin/users'), false)
  }
})

test('cấp lại khóa RLS trước Auth, thu hồi phiên rồi mới phát mật khẩu', async () => {
  configure()
  const fake = fakeSupabase({ linked: true })
  const result = await accounts.fetch(request('student-accounts', { action: 'reset', profileId }))
  assert.equal(result.status, 200, fake.calls.join(' | '))
  const data = await result.json()
  assert.equal(data.status, 'reset')
  assert.ok(data.password.length >= 24)
  assert.equal(fake.bodies.token.email, email)
  assert.equal(fake.bodies.token.password, fake.bodies.update.password)
  assert.ok(fake.calls.indexOf('POST /rest/v1/rpc/server_begin_student_password_reset') < fake.calls.indexOf(`PUT /auth/v1/admin/users/${studentId}`))
  assert.ok(fake.calls.indexOf('POST /auth/v1/logout') < fake.calls.indexOf('POST /rest/v1/rpc/server_finish_student_password_reset'))
})

test('liên kết Auth sai hoặc lỗi cập nhật không phát mật khẩu', async () => {
  configure()
  const mismatch = fakeSupabase({ linked: true, authEmail: 'other@k12.test' })
  assert.equal((await accounts.fetch(request('student-accounts', { action: 'reset', profileId }))).status, 409)
  assert.equal(mismatch.calls.includes('POST /rest/v1/rpc/server_begin_student_password_reset'), false)
  const failed = fakeSupabase({ linked: true, updateFails: true })
  const response = await accounts.fetch(request('student-accounts', { action: 'reset', profileId }))
  assert.equal(response.status, 502)
  assert.equal((await response.json()).password, undefined)
  assert.ok(failed.calls.includes('POST /rest/v1/rpc/server_finish_student_password_reset'))
})

test('học sinh bị khóa hoặc sai mật khẩu cũ không đổi được Auth', async () => {
  configure()
  const blocked = fakeSupabase({ who: 'student', suspended: true })
  assert.equal((await password.fetch(request('student-password',
    { currentPassword: 'old-private-password', password: 'new-private-password' }))).status, 403)
  assert.equal(blocked.calls.includes('POST /auth/v1/token'), false)
  const wrong = fakeSupabase({ who: 'student', signInFails: true })
  assert.equal((await password.fetch(request('student-password',
    { currentPassword: 'wrong-password', password: 'new-private-password' }))).status, 403)
  assert.equal(wrong.calls.some((call) => call.startsWith('PUT /auth/v1/admin/users')), false)
})

test('đổi mật khẩu xác minh mật khẩu cũ, thu hồi mọi phiên rồi mở hồ sơ', async () => {
  configure()
  const fake = fakeSupabase({ who: 'student' })
  const result = await password.fetch(request('student-password',
    { currentPassword: 'old-private-password', password: 'new-private-password' }))
  assert.equal(result.status, 200, fake.calls.join(' | '))
  assert.deepEqual(await result.json(), { status: 'password_changed' })
  assert.equal(fake.bodies.token.email, email)
  assert.equal(fake.bodies.token.password, 'old-private-password')
  assert.equal(fake.bodies.update.password, 'new-private-password')
  assert.ok(fake.calls.indexOf('POST /rest/v1/rpc/server_begin_student_password_change') < fake.calls.indexOf(`PUT /auth/v1/admin/users/${studentId}`))
  assert.ok(fake.calls.indexOf('POST /auth/v1/logout') < fake.calls.indexOf(`PUT /auth/v1/admin/users/${studentId}`))
  assert.ok(fake.calls.indexOf(`PUT /auth/v1/admin/users/${studentId}`) < fake.calls.indexOf('POST /rest/v1/rpc/server_complete_student_password_change'))
})
