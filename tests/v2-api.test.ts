import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import invitation from '../api/student-invitations'
import password from '../api/student-password'

const originalFetch = globalThis.fetch
const originalEnv = {
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  VITE_SUPABASE_PUBLISHABLE_KEY: process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  STUDENT_SITE_URL: process.env.STUDENT_SITE_URL,
}
const adminId = '11111111-1111-4111-8111-111111111111'
const profileId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const studentId = '22222222-2222-4222-8222-222222222222'

function configure() {
  process.env.SUPABASE_URL = 'https://aefwauddlaywblmnthhg.supabase.co'
  process.env.SUPABASE_SECRET_KEY = 'test-only-secret-placeholder'
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'test-only-publishable-placeholder'
  process.env.STUDENT_SITE_URL = 'https://k12.example.test'
}

afterEach(() => {
  globalThis.fetch = originalFetch
  for (const [name, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[name as keyof typeof originalEnv]
    else process.env[name as keyof typeof originalEnv] = value
  }
})

function inviteRequest(body: unknown, bearer = true) {
  return new Request('https://k12.example.test/api/student-invitations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(bearer ? { Authorization: 'Bearer mock-admin-token' } : {}) },
    body: JSON.stringify(body),
  })
}

function fakeSupabase({ admin = true, inviteFails = false, linked = false, confirmed = false, profileEmail = 'student@k12.test' } = {}) {
  const calls: string[] = []
  let profileReads = 0
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    const key = `${request.method} ${url.pathname}`
    calls.push(key)
    if (key === 'GET /auth/v1/user') {
      return Response.json({ user: { id: adminId, email: 'admin@k12.test', email_confirmed_at: '2026-11-30T00:00:00Z' } })
    }
    if (key === 'GET /rest/v1/admin_users') {
      return Response.json(admin ? { user_id: adminId } : null)
    }
    if (key === 'POST /rest/v1/rpc/admin_prepare_student_invitation') return Response.json(null)
    if (key === 'GET /rest/v1/student_profiles') {
      profileReads++
      return Response.json({ id: profileId, invite_email: profileEmail,
        auth_user_id: linked || profileReads > 1 ? studentId : null, status: 'pending' })
    }
    if (key === `GET /auth/v1/admin/users/${studentId}`) {
      return Response.json({ user: { id: studentId, email: 'student@k12.test', email_confirmed_at: confirmed ? '2026-11-30T00:00:00Z' : null } })
    }
    if (key === 'POST /auth/v1/invite') {
      if (inviteFails) return Response.json({ code: 'email_rate_limit_exceeded', message: 'rate limit' }, { status: 429 })
      const body = await request.json() as Record<string, unknown>
      calls.push(`invite-body ${JSON.stringify(body)}`)
      calls.push(`invite-query ${url.search}`)
      return Response.json({ id: studentId, email: 'student@k12.test' })
    }
    if (key === 'POST /rest/v1/rpc/admin_mark_student_invited') return Response.json(null)
    if (key === 'POST /auth/v1/recover') return Response.json({})
    throw new Error(`Unexpected Supabase request: ${key}`)
  }
  return calls
}

test('Vercel Function dừng nếu URL không phải Supabase K12', async () => {
  configure()
  process.env.SUPABASE_URL = 'https://other-project.supabase.co'
  const result = await invitation.fetch(inviteRequest({ profileId, email: 'student@k12.test', consentConfirmed: true }))
  assert.equal(result.status, 503)
  assert.equal((await result.json()).code, 'wrong_project')
})

test('lời mời yêu cầu phiên Admin, tài khoản thường không gọi Auth admin API', async () => {
  configure()
  const calls = fakeSupabase({ admin: false })
  const anonymous = await invitation.fetch(inviteRequest({ profileId, email: 'student@k12.test', consentConfirmed: true }, false))
  assert.equal(anonymous.status, 401)
  assert.equal(calls.length, 0)
  const denied = await invitation.fetch(inviteRequest({ profileId, email: 'student@k12.test', consentConfirmed: true }))
  assert.equal(denied.status, 403)
  assert.equal((await denied.json()).code, 'admin_required')
  assert.equal(calls.includes('POST /auth/v1/invite'), false)
})

test('Admin chỉ gửi lời mời sau khi chuẩn bị hồ sơ; liên kết Auth được kiểm tra', async () => {
  configure()
  const calls = fakeSupabase()
  const result = await invitation.fetch(inviteRequest({ profileId, email: 'student@k12.test', consentConfirmed: true }))
  assert.equal(result.status, 200, calls.join(' | '))
  assert.ok(calls.includes('invite-body {"email":"student@k12.test"}'))
  assert.ok(calls.includes('invite-query ?redirect_to=https%3A%2F%2Fk12.example.test%2Fstudent%2Fset-password'))
  assert.deepEqual(await result.json(), { status: 'sent', delivery: 'invitation' })
  assert.ok(calls.indexOf('POST /rest/v1/rpc/admin_prepare_student_invitation') < calls.indexOf('POST /auth/v1/invite'))
  assert.ok(calls.indexOf('POST /auth/v1/invite') < calls.indexOf('POST /rest/v1/rpc/admin_mark_student_invited'))
})

test('email hồ sơ khác email yêu cầu thì không gửi lời mời', async () => {
  configure()
  const calls = fakeSupabase({ profileEmail: 'other@k12.test' })
  const result = await invitation.fetch(inviteRequest({ profileId, email: 'Student@K12.test', consentConfirmed: true }))
  assert.equal(result.status, 409)
  assert.equal((await result.json()).code, 'invite_email_changed')
  assert.equal(calls.includes('POST /auth/v1/invite'), false)
})

test('lỗi gửi email không đánh dấu hồ sơ đã mời', async () => {
  configure()
  const calls = fakeSupabase({ inviteFails: true })
  const result = await invitation.fetch(inviteRequest({ profileId, email: 'student@k12.test', consentConfirmed: true }))
  assert.equal(result.status, 502)
  assert.equal((await result.json()).code, 'invite_email_failed')
  assert.equal(calls.includes('POST /rest/v1/rpc/admin_mark_student_invited'), false)
})

test('lời mời chưa xác nhận có thể gửi lại mà không tạo Auth user mới', async () => {
  configure()
  const calls = fakeSupabase({ linked: true })
  const response = await invitation.fetch(inviteRequest({ profileId, email: 'student@k12.test', consentConfirmed: true }))
  assert.equal(response.status, 200, calls.join(' | '))
  assert.deepEqual(await response.json(), { status: 'sent', delivery: 'invitation' })
  assert.ok(calls.includes(`GET /auth/v1/admin/users/${studentId}`))
  assert.ok(calls.includes('POST /auth/v1/invite'))
})

test('tài khoản đã xác nhận nhận email khôi phục thay vì tạo lời mời mới', async () => {
  configure()
  const calls = fakeSupabase({ linked: true, confirmed: true })
  const response = await invitation.fetch(inviteRequest({ profileId, email: 'student@k12.test', consentConfirmed: true }))
  assert.equal(response.status, 200, calls.join(' | '))
  assert.deepEqual(await response.json(), { status: 'sent', delivery: 'recovery' })
  assert.ok(calls.includes('POST /auth/v1/recover'))
  assert.equal(calls.includes('POST /auth/v1/invite'), false)
})

test('đặt mật khẩu từ chối tài khoản bị khóa trước khi đổi Auth', async () => {
  configure()
  const calls: string[] = []
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const key = `${request.method} ${new URL(request.url).pathname}`
    calls.push(key)
    if (key === 'GET /auth/v1/user') {
      return Response.json({ user: { id: studentId, email: 'student@k12.test', email_confirmed_at: '2026-11-30T00:00:00Z' } })
    }
    if (key === 'GET /rest/v1/student_profiles') {
      return Response.json({ id: profileId, status: 'suspended', invite_email: 'student@k12.test' })
    }
    throw new Error(`Unexpected Supabase request: ${key}`)
  }
  const result = await password.fetch(new Request('https://k12.example.test/api/student-password', {
    method: 'POST', headers: { Authorization: 'Bearer mock-student-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: 'safe-test-password' }),
  }))
  assert.equal(result.status, 403)
  assert.equal(calls.some((call) => call.startsWith('PUT /auth/v1/admin/users')), false)
})

test('học sinh đã xác nhận email được đặt mật khẩu rồi kích hoạt đúng thứ tự', async () => {
  configure()
  const calls: string[] = []
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const key = `${request.method} ${new URL(request.url).pathname}`
    calls.push(key)
    if (key === 'GET /auth/v1/user') return Response.json({ user: { id: studentId, email: 'student@k12.test', email_confirmed_at: '2026-11-30T00:00:00Z' } })
    if (key === 'GET /rest/v1/student_profiles') return Response.json({ id: profileId, status: 'pending', invite_email: 'student@k12.test' })
    if (key === `PUT /auth/v1/admin/users/${studentId}`) return Response.json({ id: studentId })
    if (key === 'POST /rest/v1/rpc/server_activate_student') return Response.json(profileId)
    throw new Error(`Unexpected Supabase request: ${key}`)
  }
  const response = await password.fetch(new Request('https://k12.example.test/api/student-password', {
    method: 'POST', headers: { Authorization: 'Bearer mock-student-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: 'safe-test-password' }),
  }))
  assert.equal(response.status, 200, calls.join(' | '))
  assert.deepEqual(await response.json(), { status: 'active' })
  assert.ok(calls.indexOf(`PUT /auth/v1/admin/users/${studentId}`) < calls.indexOf('POST /rest/v1/rpc/server_activate_student'))
})
