import { expect, test } from '@playwright/test'

const adminId = '11111111-1111-4111-8111-111111111111'
const topicId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const lessonId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const questionId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const exerciseId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const now = '2026-12-09T08:00:00Z'

test('CMS chỉ cho duyệt câu hỏi và bài tập sau khi lưu đúng bản vừa kiểm chứng', async ({ page }) => {
  const user = { id: adminId, aud: 'authenticated', role: 'authenticated', email: 'admin@example.test',
    app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {},
    created_at: now, updated_at: now, email_confirmed_at: now }
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify({ sub: adminId, role: 'authenticated',
    exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
  const session = { access_token: `${header}.${payload}.signature`, refresh_token: 'mock-refresh',
    token_type: 'bearer', expires_in: 3600, user }
  const topic = { id: topicId, code: 'A1', title: 'Phương trình', summary: '',
    prerequisites: [], sort_order: 0, status: 'published' }
  const lesson = { id: lessonId, topic_id: topicId, title: 'Giải phương trình', summary: '',
    body: 'Giải và thử lại.', estimated_minutes: 10, sort_order: 0, status: 'published' }
  let question = { id: questionId, topic_id: topicId, lesson_id: lessonId,
    stem: 'Giải 2x = 8.', options: ['x=2', 'x=3', 'x=4', 'x=5'],
    question_type: 'multiple_choice', difficulty: 'CB', estimated_seconds: 90,
    tags: ['a1-lesson-01/v1/q1'], status: 'draft' }
  let questionKey = { question_id: questionId, correct_index: 2,
    explanation: 'Chia hai vế cho 2 được x = 4; thử 2·4 = 8.', source_note: 'Câu giả cho test.' }
  let exercise = { id: exerciseId, lesson_id: lessonId, title: 'Giải ngắn',
    problem: 'Tìm x biết 3x + 2 = 11. Viết các bước giải.',
    response_type: 'essay', difficulty: 'TH', status: 'draft' }
  let exerciseKey = { exercise_id: exerciseId,
    solution: 'Trừ 2 hai vế được 3x = 9; chia 3 được x = 3; thử 3·3 + 2 = 11.',
    source_note: 'Bài giả cho test.' }
  const published: string[] = []
  const assigned: Array<{ profile_id: string; quiz_id: string }> = []
  const students = [
    { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', student_code: 'K12-TEST-1', nickname: 'Em Một', status: 'active' },
    { id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', student_code: 'K12-TEST-2', nickname: 'Em Hai', status: 'active' },
  ]
  const quiz = { id: '99999999-9999-4999-8999-999999999999', topic_id: topicId,
    title: 'Bài luyện nhóm', quiz_kind: 'practice', recommended_minutes: 10, status: 'published' }
  await page.route('**/mock-supabase/**', (route) => {
    const request = route.request()
    const key = `${request.method()} ${new URL(request.url()).pathname}`
    const data = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
      route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) })
    if (key === 'POST /mock-supabase/auth/v1/token') return data(session)
    if (key === 'GET /mock-supabase/auth/v1/user') return data({ user })
    if (key === 'GET /mock-supabase/rest/v1/admin_users') return data({ user_id: adminId })
    if (key === 'GET /mock-supabase/rest/v1/survey_settings') return data({
      id: 1, is_open: false, closed_message: 'Đang đóng', updated_at: now,
    })
    if (key === 'GET /mock-supabase/rest/v1/student_profiles') return data(students, 200, { 'content-range': '0-1/2' })
    const table = key.replace('GET /mock-supabase/rest/v1/', '')
    const rows: Record<string, unknown[]> = {
      learning_topics: [topic], learning_lessons: [lesson], learning_flashcards: [],
      learning_questions: [question], learning_question_keys: [questionKey],
      learning_quizzes: [quiz], learning_quiz_items: [], learning_assignments: assigned,
      learning_draft_packages: [],
      learning_exercises: [exercise], learning_exercise_keys: [exerciseKey],
    }
    if (request.method() === 'GET' && table in rows) return data(rows[table])
    if (key === 'PATCH /mock-supabase/rest/v1/learning_questions') {
      question = { ...question, ...request.postDataJSON() as typeof question }
      return data([])
    }
    if (key === 'POST /mock-supabase/rest/v1/learning_question_keys') {
      questionKey = { ...questionKey, ...request.postDataJSON() as typeof questionKey }
      return data([])
    }
    if (key === 'PATCH /mock-supabase/rest/v1/learning_exercises') {
      exercise = { ...exercise, ...request.postDataJSON() as typeof exercise }
      return data([])
    }
    if (key === 'POST /mock-supabase/rest/v1/learning_exercise_keys') {
      exerciseKey = { ...exerciseKey, ...request.postDataJSON() as typeof exerciseKey }
      return data([])
    }
    if (key === 'POST /mock-supabase/rest/v1/learning_assignments') {
      assigned.push(...request.postDataJSON() as typeof assigned)
      return data([])
    }
    if (key === 'POST /mock-supabase/rest/v1/rpc/admin_publish_question') {
      published.push('question')
      question.status = 'published'
      return data(null)
    }
    if (key === 'POST /mock-supabase/rest/v1/rpc/admin_publish_exercise') {
      published.push('exercise')
      exercise.status = 'published'
      return data(null)
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
  })
  await page.goto('/admin/content')
  await page.getByLabel('Email').fill('admin@example.test')
  await page.getByLabel('Mật khẩu').fill('mock-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Biên soạn và giao bài' })).toBeVisible()

  await page.getByRole('tab', { name: 'Câu hỏi' }).click()
  await page.getByRole('button', { name: 'Sửa/duyệt' }).click()
  const questionCheck = page.getByRole('checkbox', { name: /Tôi đã giải lại/ })
  const publishQuestion = page.getByRole('button', { name: 'Duyệt câu hỏi' })
  await expect(questionCheck).toBeEnabled()
  await page.getByLabel('Đề bài').fill('Tìm x biết 2x = 8.')
  await expect(questionCheck).toBeDisabled()
  await expect(publishQuestion).toBeDisabled()
  await page.getByRole('button', { name: 'Lưu nháp' }).click()
  await expect(questionCheck).toBeEnabled()
  await questionCheck.check()
  await page.getByRole('textbox', { name: 'Lựa chọn 1', exact: true }).fill('x=1')
  await expect(questionCheck).not.toBeChecked()
  await expect(publishQuestion).toBeDisabled()
  await page.getByRole('button', { name: 'Lưu nháp' }).click()
  await questionCheck.check()
  await publishQuestion.click()
  await expect.poll(() => published).toEqual(['question'])

  await page.getByRole('tab', { name: 'Trắc nghiệm' }).click()
  const assessment = { assessments: [{ id: 'a1-final', title: 'Bài cuối chuyên đề A1', kind: 'topic_review',
    minutes: 20, topic: 'A1', items: [{ packageId: 'a1-lesson-01', questionIds: ['q1'], exerciseIds: [] }],
    reviewFocus: ['Phương trình'] }] }
  await page.getByLabel('Tệp cấu trúc đánh giá').setInputFiles({
    name: 'assessment.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(assessment)),
  })
  await expect(page.getByText('1 câu đã duyệt trong 1 câu tham chiếu.')).toBeVisible()
  await page.getByRole('button', { name: 'Điền vào mẫu bài nháp' }).click()
  await expect(page.getByLabel('Tên bài')).toHaveValue('Bài cuối chuyên đề A1')
  await expect(page.getByLabel('Loại bài')).toHaveValue('topic_test')
  await expect(page.getByLabel('Thời lượng gợi ý')).toHaveValue('20')
  await expect(page.getByRole('checkbox', { name: /Tìm x biết 2x = 8/ })).toBeChecked()

  await page.getByRole('tab', { name: 'Bài tập' }).click()
  await page.getByRole('button', { name: 'Sửa/duyệt' }).click()
  const exerciseCheck = page.getByRole('checkbox', { name: /Tôi đã kiểm tra điều kiện/ })
  const publishExercise = page.getByRole('button', { name: 'Duyệt bài tập' })
  await expect(exerciseCheck).toBeEnabled()
  await page.getByLabel('Lời giải tham khảo').fill('Trừ 2 được 3x = 9; vậy x = 3; thử lại 3·3+2=11.')
  await expect(exerciseCheck).toBeDisabled()
  await expect(publishExercise).toBeDisabled()
  await page.getByRole('button', { name: 'Lưu nháp' }).click()
  await expect(exerciseCheck).toBeEnabled()
  await exerciseCheck.check()
  await publishExercise.click()
  await expect.poll(() => published).toEqual(['question', 'exercise'])

  await page.getByRole('tab', { name: 'Giao bài' }).click()
  await page.getByLabel('Giao cho').selectOption('group')
  await page.getByRole('checkbox', { name: /K12-TEST-1/ }).check()
  await page.getByRole('checkbox', { name: /K12-TEST-2/ }).check()
  await page.getByLabel('Bài luyện tập đã duyệt').selectOption(quiz.id)
  await page.getByRole('button', { name: 'Giao bài', exact: true }).click()
  await expect.poll(() => assigned.map((item) => item.profile_id).sort()).toEqual(students.map((item) => item.id).sort())
  expect(assigned.every((item) => item.quiz_id === quiz.id)).toBe(true)

  const draft = {
    id: 'test-a1-preview', version: 1, status: 'draft', teacherApproved: false,
    topic: 'A1', title: 'Bài xem trước', objectives: ['Giải và kiểm tra nghiệm.'], prerequisites: ['Phép cộng'],
    sourceNotes: [{ id: 'S01', scope: 'Tham khảo phân dạng; dữ liệu kiểm thử tự viết.' }],
    lesson: [{ heading: 'Thử nghiệm', body: 'Giải $x+2=5$ rồi thay lại để kiểm tra.' }],
    examples: [], commonErrors: [], flashcards: [{ front: 'Nghiệm là gì?', back: 'Giá trị làm phương trình đúng.' }],
    quiz: [{ id: 'q1', kind: 'Giải phương trình', difficulty: 'CB', stem: 'Tìm $x$ biết $x+2=5$.',
      options: ['$x=1$', '$x=2$', '$x=3$', '$x=4$'], correct: 2,
      solution: 'Trừ 2 hai vế được $x=3$; thử $3+2=5$.' }],
    exercises: [{ id: 'e1', kind: 'Tự luận', difficulty: 'TH', problem: 'Giải $x+3=7$ và thử lại.',
      steps: ['Trừ 3 hai vế được $x=4$.'], answer: '$x=4$' }],
    verification: { status: 'independently_checked', teacherApproved: false },
  }
  await page.getByRole('tab', { name: 'Nhập JSON' }).click()
  await page.locator('input[type="file"]').setInputFiles({ name: 'k12-test.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(draft)) })
  await expect(page.getByRole('heading', { name: 'Xem trước: Bài xem trước' })).toBeVisible()
  await page.getByText('Xem toàn bộ câu hỏi, lựa chọn và lời giải').click()
  await page.getByText('Xem toàn bộ bài tự luận và lời giải').click()
  await expect(page.locator('.admin-learning-preview .katex').first()).toBeVisible()
  await expect(page.getByText('Trừ 3 hai vế được', { exact: false })).toBeVisible()

  await page.getByRole('tab', { name: 'Câu hỏi' }).click()
  await page.getByLabel('Loại câu hỏi').selectOption('true_false')
  await expect(page.getByLabel('Lựa chọn 1')).toHaveCount(0)
  await expect(page.getByLabel('Đáp án đúng').locator('option')).toHaveCount(2)
})
