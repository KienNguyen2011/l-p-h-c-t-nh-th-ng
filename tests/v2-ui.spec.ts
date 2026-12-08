import { expect, test, type Page } from '@playwright/test'

const adminId = '11111111-1111-4111-8111-111111111111'
const studentId = '22222222-2222-4222-8222-222222222222'
const profileId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const surveyId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const now = '2026-11-30T08:00:00Z'
const goal = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', profile_id: profileId, target_minutes: 15,
  short_term_goal: 'Giải phương trình chắc hơn', long_term_goal: 'Tự tin làm bài cuối kỳ',
  priority_topics: ['Phương trình'], updated_at: now }
const survey = { id: surveyId, nickname: 'Hạt Dẻ', daily_study_minutes: 15,
  math_score: 6, available_days: ['thu-2'], schedule_undecided: false, schedule_note: '',
  weak_math_topics: ['Phương trình'], other_math_topic: '', learning_difficulties: ['Em hay quên công thức'],
  other_difficulty: '', additional_note: 'Muốn học cùng anh.', recruitment_statement: 'Em sẵn sàng!', created_at: now }
const baseProfile = { id: profileId, student_code: 'K12-000001', auth_user_id: studentId,
  survey_id: surveyId, nickname: 'Hạt Dẻ', full_name: null, status: 'active',
  baseline_math_score: 6, baseline_daily_minutes: 15, available_days: ['thu-2'],
  invite_email: 'student@example.test', consent_confirmed_at: now, invite_sent_at: now,
  activated_at: now, joined_at: now, created_at: now, updated_at: now }
const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
function authSession(userId: string, email: string) {
  const payload = Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
  const user = { id: userId, aud: 'authenticated', role: 'authenticated', email,
    app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {},
    created_at: now, updated_at: now, email_confirmed_at: now }
  return { user, session: { access_token: `${header}.${payload}.signature`, refresh_token: 'mock-refresh', token_type: 'bearer', expires_in: 3600, user } }
}

async function mockStudent(page: Page) {
  const { user, session } = authSession(studentId, 'student@example.test')
  let active = true
  await page.route('**/mock-supabase/**', (route) => {
    const request = route.request()
    const key = `${request.method()} ${new URL(request.url()).pathname}`
    const data = (body: unknown, headers: Record<string, string> = {}) => route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(body) })
    if (key === 'POST /mock-supabase/auth/v1/token') return data(session)
    if (key === 'GET /mock-supabase/auth/v1/user') return data({ user })
    if (key === 'POST /mock-supabase/auth/v1/logout') return route.fulfill({ status: 204 })
    if (key === 'GET /mock-supabase/rest/v1/student_profiles') return data(active ? baseProfile : null)
    if (key === 'GET /mock-supabase/rest/v1/learning_goals') return data(goal)
    if (key === 'GET /mock-supabase/rest/v1/learning_sessions') return data([], { 'content-range': '*/0' })
    if (key === 'GET /mock-supabase/rest/v1/topic_progress') return data([], { 'content-range': '*/0' })
    if (key === 'GET /mock-supabase/rest/v1/teacher_notes') return data([{ id: 'public-note', profile_id: profileId, content: 'Anh thấy em tiến bộ rồi!', visibility: 'student', created_at: now, updated_at: now }], { 'content-range': '0-0/1' })
    if (key === 'GET /mock-supabase/rest/v1/student_surveys') return data(survey)
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
  })
  return { suspend() { active = false } }
}

test('học sinh đăng nhập, xem dữ liệu riêng, trạng thái trống và bị chặn khi tạm khóa', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const mock = await mockStudent(page)
  await page.goto('/student/login')
  await expect(page.getByRole('heading', { name: 'Chào em, vào lớp nào!' })).toBeVisible()
  await page.getByLabel('Email').fill('student@example.test')
  await page.getByLabel('Mật khẩu').fill('only-a-mock-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: /Chào Hạt Dẻ/ })).toBeVisible()
  await expect(page.getByText('Chưa có dữ liệu học tập thực tế.')).toBeVisible()
  await expect(page.getByText('Anh thấy em tiến bộ rồi!')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: 'test-results/student-320.png', fullPage: true })
  await page.getByRole('link', { name: 'Tiến độ', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Chưa có dữ liệu thực tế' })).toBeVisible()
  await page.getByRole('link', { name: 'Học tập' }).click()
  await expect(page.getByText('Anh đang chuẩn bị bài học cho em rồi, quay lại sau nhé =)))')).toBeVisible()
  await page.getByRole('link', { name: 'Cá nhân' }).click()
  await expect(page.getByText('Muốn học cùng anh.')).toBeVisible()
  mock.suspend()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Chưa vào được góc học tập' })).toBeVisible()
  await expect(page.getByText('Muốn học cùng anh.')).toHaveCount(0)
  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  await expect(page.getByRole('heading', { name: 'Chào em, vào lớp nào!' })).toBeVisible()
})

test('Admin duyệt khảo sát, mở hồ sơ và gửi lời mời có xác nhận đồng ý', async ({ page }) => {
  const { user, session } = authSession(adminId, 'admin@example.test')
  let approved = false
  let invited = false
  let displayNickname = 'Hạt Dẻ'
  let savedGoal = { ...goal }
  await page.route('**/api/student-invitations', async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>
    expect(body).toEqual({ profileId, email: 'student@example.test', consentConfirmed: true })
    invited = true
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'sent', delivery: 'invitation' }) })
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
      const profile = { ...baseProfile, nickname: displayNickname, status: 'pending', auth_user_id: null, invite_email: invited ? 'student@example.test' : null, consent_confirmed_at: invited ? now : null, invite_sent_at: invited ? now : null, activated_at: null, joined_at: null }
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
  await expect(page.getByRole('heading', { name: 'Admin Dashboard' })).toBeVisible()
  await page.getByRole('button', { name: 'Duyệt học sinh' }).click()
  await expect(page.getByRole('heading', { name: 'Hạt Dẻ' })).toBeVisible()
  await page.screenshot({ path: 'test-results/admin-v2-detail.png', fullPage: true })
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByLabel('Email nhận lời mời').fill('student@example.test')
  await page.getByRole('checkbox', { name: /Anh xác nhận/ }).check()
  await page.getByRole('button', { name: 'Gửi lời mời' }).click()
  await expect(page.getByText('Đã gửi email mời hoặc email đặt lại mật khẩu.')).toBeVisible()
  expect(invited).toBe(true)
  await expect(page.getByLabel('Email nhận lời mời')).toHaveAttribute('readonly', '')
  await page.getByLabel('Nickname').fill('Hạt Dẻ Mới')
  await page.getByRole('button', { name: 'Lưu hồ sơ' }).click()
  await expect(page.getByText('Đã cập nhật hồ sơ.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Hạt Dẻ Mới' })).toBeVisible()
  expect(survey.nickname).toBe('Hạt Dẻ')
  await page.getByRole('button', { name: 'Lộ trình', exact: true }).click()
  await page.getByLabel('Mục tiêu ngắn hạn').fill('Ôn phương trình trong tuần này')
  await page.getByRole('button', { name: 'Lưu mục tiêu' }).click()
  await expect(page.getByText('Đã lưu mục tiêu học tập.')).toBeVisible()
  expect(savedGoal.short_term_goal).toBe('Ôn phương trình trong tuần này')
  await page.getByRole('button', { name: 'Nhận xét', exact: true }).click()
  await page.getByLabel('Nội dung').fill('Nhận xét cần được giữ nếu mạng lỗi')
  await page.getByRole('button', { name: 'Lưu nhận xét' }).click()
  await expect(page.getByLabel('Nội dung')).toHaveValue('Nhận xét cần được giữ nếu mạng lỗi')
})

test('học sinh yêu cầu email khôi phục mật khẩu', async ({ page }) => {
  let requested = false
  await page.route('**/mock-supabase/auth/v1/recover**', async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>
    expect(body.email).toBe('student@example.test')
    expect(new URL(route.request().url()).searchParams.get('redirect_to'))
      .toBe('http://127.0.0.1:5174/student/set-password')
    requested = true
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
  })
  await page.goto('/student/reset-password')
  await page.getByLabel('Email').fill('student@example.test')
  await page.getByRole('button', { name: 'Gửi liên kết' }).click()
  await expect(page.getByText(/Nếu email có tài khoản K12/)).toBeVisible()
  expect(requested).toBe(true)
})

test('liên kết email hợp lệ cho học sinh tự đặt mật khẩu', async ({ page }) => {
  const { session } = authSession(studentId, 'student@example.test')
  await mockStudent(page)
  let requested = false
  await page.route('**/api/student-password', async (route) => {
    expect(route.request().postDataJSON()).toEqual({ password: 'new-private-password' })
    requested = true
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'active' }) })
  })
  const hash = new URLSearchParams({ access_token: session.access_token, refresh_token: session.refresh_token,
    token_type: 'bearer', expires_in: '3600', type: 'invite' })
  await page.goto(`/student/set-password#${hash}`)
  await expect(page.getByRole('heading', { name: 'Đặt mật khẩu của em' })).toBeVisible()
  await page.getByLabel('Mật khẩu mới').fill('new-private-password')
  await page.getByLabel('Nhập lại mật khẩu').fill('new-private-password')
  await page.getByRole('button', { name: 'Lưu mật khẩu và vào lớp' }).click()
  await expect(page.getByRole('heading', { name: /Chào Hạt Dẻ/ })).toBeVisible()
  expect(requested).toBe(true)
})
