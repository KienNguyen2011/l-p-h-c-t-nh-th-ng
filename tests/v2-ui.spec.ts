import { expect, test, type Page } from '@playwright/test'

const adminId = '11111111-1111-4111-8111-111111111111'
const studentId = '22222222-2222-4222-8222-222222222222'
const profileId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const surveyId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const now = '2026-11-30T08:00:00Z'
const technicalEmail = 'hat_de@students.lophoctinhthuong.vercel.app'
const goal = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', profile_id: profileId,
  target_minutes: 15, short_term_goal: 'Giải phương trình chắc hơn', long_term_goal: 'Tự tin làm bài',
  priority_topics: ['Phương trình'], updated_at: now }
const survey = { id: surveyId, nickname: 'Hạt Dẻ', daily_study_minutes: 15,
  math_score: 6, available_days: ['thu-2'], schedule_undecided: false, schedule_note: '',
  weak_math_topics: ['Phương trình'], other_math_topic: '', learning_difficulties: ['Em hay quên công thức'],
  other_difficulty: '', additional_note: 'Muốn học cùng anh.', recruitment_statement: 'Em sẵn sàng!', created_at: now }
const baseProfile = { id: profileId, student_code: 'K12-000001', auth_user_id: studentId,
  survey_id: surveyId, nickname: 'Hạt Dẻ', full_name: null, status: 'active', username: 'hat_de',
  must_change_password: false, session_valid_after: null,
  baseline_math_score: 6, baseline_daily_minutes: 15, available_days: ['thu-2'],
  invite_email: null, consent_confirmed_at: now, invite_sent_at: null,
  activated_at: now, joined_at: now, created_at: now, updated_at: now }
const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')

function authSession(userId: string, email: string) {
  const payload = Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
  const user = { id: userId, aud: 'authenticated', role: 'authenticated', email,
    app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {},
    created_at: now, updated_at: now, email_confirmed_at: now }
  return { user, session: { access_token: `${header}.${payload}.signature`, refresh_token: 'mock-refresh', token_type: 'bearer', expires_in: 3600, user } }
}

async function mockStudent(page: Page, initialState: 'active' | 'change_password' = 'active') {
  const { user, session } = authSession(studentId, technicalEmail)
  let state: 'active' | 'change_password' | 'blocked' = initialState
  const tokenBodies: Record<string, unknown>[] = []
  await page.route('**/mock-supabase/**', (route) => {
    const request = route.request()
    const key = `${request.method()} ${new URL(request.url()).pathname}`
    const data = (body: unknown, headers: Record<string, string> = {}) => route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(body) })
    if (key === 'POST /mock-supabase/auth/v1/token') {
      tokenBodies.push(request.postDataJSON() as Record<string, unknown>)
      return data(session)
    }
    if (key === 'GET /mock-supabase/auth/v1/user') return data({ user })
    if (key === 'POST /mock-supabase/auth/v1/logout') return route.fulfill({ status: 204 })
    if (key === 'POST /mock-supabase/rest/v1/rpc/student_access_state') return data(state)
    if (key === 'GET /mock-supabase/rest/v1/student_profiles') return data(state === 'active' ? baseProfile : null)
    if (key === 'GET /mock-supabase/rest/v1/learning_goals') return data(goal)
    if (key === 'GET /mock-supabase/rest/v1/learning_sessions') return data([], { 'content-range': '*/0' })
    if (key === 'GET /mock-supabase/rest/v1/topic_progress') return data([], { 'content-range': '*/0' })
    if (key === 'GET /mock-supabase/rest/v1/teacher_notes') return data([{ id: 'public-note', profile_id: profileId, content: 'Anh thấy em tiến bộ rồi!', visibility: 'student', created_at: now, updated_at: now }], { 'content-range': '0-0/1' })
    if (key === 'GET /mock-supabase/rest/v1/student_surveys') return data(survey)
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
  })
  return { tokenBodies, suspend() { state = 'blocked' } }
}

test('học sinh đăng nhập bằng username, xem dữ liệu riêng và bị chặn khi tạm khóa', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const mock = await mockStudent(page)
  await page.goto('/student/login')
  await expect(page.getByRole('heading', { name: 'Chào em, vào lớp nào!' })).toBeVisible()
  await page.getByLabel('Tên đăng nhập').fill('hat_de')
  await page.getByLabel('Mật khẩu').fill('only-a-mock-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: /Chào Hạt Dẻ/ })).toBeVisible()
  expect(mock.tokenBodies[0].email).toBe(technicalEmail)
  await expect(page.getByText('Chưa có dữ liệu học tập thực tế.')).toBeVisible()
  await expect(page.getByText('Anh thấy em tiến bộ rồi!')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByRole('link', { name: 'Cá nhân' }).click()
  await expect(page.getByText('Muốn học cùng anh.')).toBeVisible()
  mock.suspend()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Chưa vào được góc học tập' })).toBeVisible()
  await expect(page.getByText('Muốn học cùng anh.')).toHaveCount(0)
})

test('Admin duyệt khảo sát, tạo tài khoản một lần và giữ khảo sát gốc', async ({ page }) => {
  const { user, session } = authSession(adminId, 'admin@example.test')
  let approved = false
  let created = false
  let displayNickname = 'Hạt Dẻ'
  let savedGoal = { ...goal }
  await page.route('**/api/student-accounts', async (route) => {
    expect(route.request().postDataJSON()).toEqual({ action: 'create', profileId, username: 'hat_de', consentConfirmed: true })
    created = true
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'created', username: 'hat_de', password: 'one-time-password', studentCode: 'K12-000001' }) })
  })
  await page.route('**/mock-supabase/**', (route) => {
    const request = route.request()
    const key = `${request.method()} ${new URL(request.url()).pathname}`
    const single = request.headers()['accept']?.includes('vnd.pgrst.object')
    const data = (body: unknown, headers: Record<string, string> = {}) => route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(body) })
    if (key === 'POST /mock-supabase/auth/v1/token') return data(session)
    if (key === 'GET /mock-supabase/auth/v1/user') return data({ user })
    if (key === 'GET /mock-supabase/rest/v1/admin_users') return data({ user_id: adminId })
    if (key === 'GET /mock-supabase/rest/v1/survey_settings') return data({ id: 1, is_open: false, closed_message: 'Đang đóng', updated_at: now })
    if (key === 'GET /mock-supabase/rest/v1/student_surveys') return data(single ? survey : [survey], single ? {} : { 'content-range': '0-0/1' })
    if (key === 'GET /mock-supabase/rest/v1/student_profiles') {
      const isDetail = new URL(request.url()).searchParams.has('id')
      const profile = { ...baseProfile, nickname: displayNickname, status: 'pending', auth_user_id: created ? studentId : null,
        username: created ? 'hat_de' : null, must_change_password: created, activated_at: null, joined_at: null }
      return data(isDetail ? profile : approved ? [profile] : [], isDetail ? {} : { 'content-range': approved ? '0-0/1' : '*/0' })
    }
    if (key === 'POST /mock-supabase/rest/v1/rpc/admin_approve_survey') { approved = true; return data(profileId) }
    if (key === 'POST /mock-supabase/rest/v1/rpc/admin_update_student_profile') {
      displayNickname = (request.postDataJSON() as { p_nickname: string }).p_nickname
      return data(null)
    }
    if (key === 'GET /mock-supabase/rest/v1/learning_goals') return data(savedGoal)
    if (key === 'PATCH /mock-supabase/rest/v1/learning_goals') {
      savedGoal = { ...savedGoal, ...request.postDataJSON() as typeof goal }
      return data(savedGoal)
    }
    if (key === 'GET /mock-supabase/rest/v1/learning_sessions') return data([], { 'content-range': '*/0' })
    if (key === 'GET /mock-supabase/rest/v1/topic_progress') return data([], { 'content-range': '*/0' })
    if (key === 'GET /mock-supabase/rest/v1/teacher_notes') return data([], { 'content-range': '*/0' })
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
  })
  await page.goto('/admin')
  await page.getByLabel('Email').fill('admin@example.test')
  await page.getByLabel('Mật khẩu').fill('mock-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await page.getByRole('button', { name: 'Duyệt học sinh' }).click()
  await expect(page.getByRole('heading', { name: 'Hạt Dẻ' })).toBeVisible()
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByLabel('Username').fill('hat_de')
  await page.getByRole('checkbox', { name: /Anh xác nhận/ }).check()
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()
  await expect(page.getByText('one-time-password')).toBeVisible()
  expect(created).toBe(true)
  await page.getByRole('button', { name: 'Đã lưu an toàn' }).click()
  await expect(page.getByText('one-time-password')).toHaveCount(0)
  await page.getByLabel('Nickname').fill('Hạt Dẻ Mới')
  await page.getByRole('button', { name: 'Lưu hồ sơ' }).click()
  await expect(page.getByRole('heading', { name: 'Hạt Dẻ Mới' })).toBeVisible()
  expect(survey.nickname).toBe('Hạt Dẻ')
  await page.getByRole('button', { name: 'Lộ trình', exact: true }).click()
  await page.getByLabel('Mục tiêu ngắn hạn').fill('Ôn phương trình trong tuần này')
  await page.getByRole('button', { name: 'Lưu mục tiêu' }).click()
  expect(savedGoal.short_term_goal).toBe('Ôn phương trình trong tuần này')
})

test('quên mật khẩu hướng học sinh liên hệ giáo viên, không gửi email', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  await page.goto('/student/reset-password')
  await expect(page.getByRole('heading', { name: 'Quên mật khẩu?' })).toBeVisible()
  await expect(page.getByText(/liên hệ trực tiếp/)).toBeVisible()
  expect(requests.some((url) => /recover|invite|magiclink/.test(url))).toBe(false)
})

test('học sinh đổi mật khẩu khởi tạo bằng mật khẩu hiện tại rồi đăng nhập lại', async ({ page }) => {
  const mock = await mockStudent(page, 'change_password')
  let body: Record<string, unknown> | null = null
  await page.route('**/api/student-password', async (route) => {
    body = route.request().postDataJSON() as Record<string, unknown>
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'password_changed' }) })
  })
  await page.goto('/student/login')
  await page.getByLabel('Tên đăng nhập').fill('hat_de')
  await page.getByLabel('Mật khẩu').fill('temporary-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Đổi mật khẩu của em' })).toBeVisible()
  await page.getByLabel('Mật khẩu hiện tại').fill('temporary-password')
  await page.getByLabel('Mật khẩu mới').fill('new-private-password')
  await page.getByLabel('Nhập lại mật khẩu').fill('new-private-password')
  await page.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click()
  await expect(page).toHaveURL(/\/student\/login\?changed=1/)
  expect(body).toEqual({ currentPassword: 'temporary-password', password: 'new-private-password' })
  expect(mock.tokenBodies[0].email).toBe(technicalEmail)
})
