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

async function mockStudent(page: Page, initialState: 'active' | 'change_password' = 'active', learning = false, practice = false) {
  const { user, session } = authSession(studentId, technicalEmail)
  let state: 'active' | 'change_password' | 'blocked' = initialState
  let quizSubmitted = false
  let exerciseSubmitted = false
  let lessonStatus: 'in_progress' | 'completed' | 'review' | null = null
  let submittedAnswers: Record<string, number> | null = null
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
    if (!learning && key === 'GET /mock-supabase/rest/v1/learning_attempts') return data(practice ? [{
      id: 'practice-attempt', profile_id: profileId, status: 'submitted', score: 7.5,
      correct_count: 3, total_count: 4, submitted_at: now,
    }] : [])
    if (!learning && key === 'GET /mock-supabase/rest/v1/learning_exercise_submissions') return data(practice ? [{
      id: 'practice-exercise', profile_id: profileId, score: 8,
    }] : [])
    if (!learning && key === 'GET /mock-supabase/rest/v1/student_mistakes') return data(practice ? [{
      question_id: 'practice-mistake', profile_id: profileId, improved_at: null,
    }] : [])
    if (learning) {
      const topic = { id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', code: 'A1', title: 'Phương trình', summary: 'Luyện phương trình.', prerequisites: [], sort_order: 1 }
      const lesson = { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', topic_id: topic.id, title: 'Phương trình cơ bản', summary: 'Bài đầu tiên', body: '## Cách làm\nGiải $3x=6$ bằng cách chia hai vế cho 3.', estimated_minutes: 10, sort_order: 1 }
      const card = { id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', lesson_id: lesson.id, front: 'Nghiệm của $3x=6$?', back: '$x=2$, vì chia hai vế cho 3.', sort_order: 1 }
      const exercise = { id: '66666666-6666-4666-8666-666666666666', lesson_id: lesson.id, title: 'Tự luận ngắn', problem: 'Tìm x biết $5x-4=11$. Trình bày từng bước.', response_type: 'essay', difficulty: 'TH' }
      const question = { id: '99999999-9999-4999-8999-999999999999', topic_id: topic.id, stem: 'Giải $3x=6$', options: ['$x=1$', '$x=2$', '$x=3$', '$x=4$'], question_type: 'multiple_choice', difficulty: 'CB' }
      const quiz = { id: '88888888-8888-4888-8888-888888888888', topic_id: topic.id, title: 'Luyện nhanh A1', quiz_kind: 'practice', recommended_minutes: 10 }
      if (key === 'GET /mock-supabase/rest/v1/learning_topics') return data([topic])
      if (key === 'GET /mock-supabase/rest/v1/learning_lessons') return data([lesson])
      if (key === 'GET /mock-supabase/rest/v1/lesson_progress') return data(lessonStatus ? [{
        profile_id: profileId, lesson_id: lesson.id, status: lessonStatus,
        started_at: now, completed_at: lessonStatus === 'completed' ? now : null, updated_at: now,
      }] : [])
      if (key === 'POST /mock-supabase/rest/v1/rpc/set_lesson_progress') {
        lessonStatus = (request.postDataJSON() as { p_status: typeof lessonStatus }).p_status
        return data(null)
      }
      if (key === 'GET /mock-supabase/rest/v1/learning_flashcards') return data([card])
      if (key === 'GET /mock-supabase/rest/v1/learning_exercises') return data([exercise])
      if (key === 'GET /mock-supabase/rest/v1/learning_exercise_submissions') return data(exerciseSubmitted ? [{
        id: '55555555-5555-4555-8555-555555555555', profile_id: profileId,
        exercise_id: exercise.id, answer_text: '5x=15 nên x=3.', submitted_at: now,
        score: null, teacher_feedback: null,
      }] : [])
      if (key === 'GET /mock-supabase/rest/v1/learning_quizzes') return data([quiz])
      if (key === 'GET /mock-supabase/rest/v1/learning_assignments') return data([])
      if (key === 'GET /mock-supabase/rest/v1/learning_attempts') return data([])
      if (key === 'GET /mock-supabase/rest/v1/student_mistakes') return data([])
      if (key === 'GET /mock-supabase/rest/v1/flashcard_reviews') return data([])
      if (key === 'GET /mock-supabase/rest/v1/learning_quiz_items') return data([{ question_id: question.id, position: 1 }])
      if (key === 'GET /mock-supabase/rest/v1/learning_questions') return data([question])
      if (key === 'POST /mock-supabase/rest/v1/rpc/start_learning_quiz') return data('77777777-7777-4777-8777-777777777777')
      if (key === 'POST /mock-supabase/rest/v1/rpc/submit_learning_quiz') {
        submittedAnswers = (request.postDataJSON() as { p_answers: Record<string, number> }).p_answers
        quizSubmitted = true
        return data({ score: 0, correct: 0, total: 1, alreadySubmitted: false })
      }
      if (key === 'POST /mock-supabase/rest/v1/rpc/learning_quiz_review') {
        if (!quizSubmitted) return route.fulfill({ status: 403, contentType: 'application/json', body: '{}' })
        return data([{ question_id: question.id, stem: question.stem, options: question.options,
          selected_index: 0, correct_index: 1, explanation: 'Chia cả hai vế cho 3, được x = 2.', is_correct: false }])
      }
      if (key === 'POST /mock-supabase/rest/v1/rpc/review_flashcard') return data('2026-12-12T00:00:00Z')
      if (key === 'POST /mock-supabase/rest/v1/rpc/submit_learning_exercise') {
        exerciseSubmitted = true
        return data('55555555-5555-4555-8555-555555555555')
      }
      if (key === 'POST /mock-supabase/rest/v1/rpc/learning_exercise_review') {
        if (!exerciseSubmitted) return route.fulfill({ status: 403, contentType: 'application/json', body: '{}' })
        return data([{ problem: exercise.problem, answer_text: '5x=15 nên x=3.',
          solution: 'Cộng 4 hai vế rồi chia 5, được x = 3.', score: null,
          teacher_feedback: null, submitted_at: now }])
      }
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
  })
  return { tokenBodies, get submittedAnswers() { return submittedAnswers }, suspend() { state = 'blocked' } }
}

test('học sinh học bài, làm bài tập và chỉ thấy lời giải sau khi nộp', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const mock = await mockStudent(page, 'active', true)
  await page.goto('/student/login')
  await page.getByLabel('Tên đăng nhập').fill('hat_de')
  await page.getByLabel('Mật khẩu').fill('only-a-mock-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await page.getByRole('link', { name: 'Học tập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Phương trình cơ bản' })).toBeVisible()
  await expect(page.getByText('Trạng thái: Chưa học.')).toBeVisible()
  await page.getByRole('button', { name: 'Bắt đầu học' }).click()
  await expect(page.getByText('Trạng thái: Đang học.')).toBeVisible()
  await page.getByRole('button', { name: 'Đánh dấu đã học' }).click()
  await expect(page.getByText('Trạng thái: Đã hoàn thành.')).toBeVisible()
  await expect(page.locator('.katex').first()).toBeVisible()
  await page.getByRole('tab', { name: 'Flashcard' }).click()
  await page.getByRole('button', { name: /Nghiệm của/ }).click()
  await expect(page.getByText('MẶT SAU · LỜI GIẢI')).toBeVisible()
  await page.getByRole('tab', { name: 'Bài tập' }).click()
  await expect(page.getByText('Cộng 4 hai vế rồi chia 5, được x = 3.')).toHaveCount(0)
  await page.getByLabel('Bài làm của em').fill('5x=15 nên x=3.')
  await page.getByRole('button', { name: 'Nộp bài và xem lời giải tham khảo' }).click()
  await expect(page.getByText('Cộng 4 hai vế rồi chia 5, được x = 3.')).toBeVisible()
  await page.getByRole('tab', { name: 'Trắc nghiệm' }).click()
  await page.getByRole('button', { name: /Luyện nhanh A1/ }).click()
  await expect(page.getByText('Chia cả hai vế cho 3, được x = 2.')).toHaveCount(0)
  await page.getByRole('radio').first().check()
  await page.getByRole('button', { name: 'Nộp bài và xem lời giải' }).click()
  await expect(page.getByText('Em đạt 0/10')).toBeVisible()
  await expect(page.getByText('Chia cả hai vế cho 3, được x = 2.')).toBeVisible()
  expect(mock.submittedAnswers).toEqual({ '99999999-9999-4999-8999-999999999999': 0 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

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
  await expect(page.getByText('Chưa có buổi học được anh ghi nhận. Điểm tự đánh giá trong khảo sát không được tính thành tiến độ.')).toBeVisible()
  await expect(page.getByText('Anh thấy em tiến bộ rồi!')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByRole('link', { name: 'Cá nhân' }).click()
  await expect(page.getByText('Muốn học cùng anh.')).toBeVisible()
  mock.suspend()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Chưa vào được góc học tập' })).toBeVisible()
  await expect(page.getByText('Muốn học cùng anh.')).toHaveCount(0)
})

test('tiến độ tách kết quả bài đã nộp khỏi thời gian học do giáo viên ghi', async ({ page }) => {
  await mockStudent(page, 'active', false, true)
  await page.goto('/student/login')
  await page.getByLabel('Tên đăng nhập').fill('hat_de')
  await page.getByLabel('Mật khẩu').fill('only-a-mock-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await page.getByRole('link', { name: 'Tiến độ', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Bài đã làm trên website' })).toBeVisible()
  await expect(page.getByText('3/4')).toBeVisible()
  await expect(page.getByText('7.5/10')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Chưa có buổi học được ghi nhận' })).toBeVisible()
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
