import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import accounts from '../api/student-accounts'
import changePassword from '../api/student-password'
import { studentEmail } from '../src/lib/student-identity'

const url = process.env.API_URL
const anonKey = process.env.ANON_KEY
const serviceKey = process.env.SERVICE_ROLE_KEY
if (!url || !anonKey || !serviceKey || !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
  throw new Error('Chỉ chạy V3 với Supabase Local và dữ liệu giả.')
}
process.env.SUPABASE_URL = url
process.env.SUPABASE_SECRET_KEY = serviceKey
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = anonKey
process.env.K12_ALLOW_LOCAL_SUPABASE = '1'
const authOptions = { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
const service = createClient(url, serviceKey, { auth: authOptions })
const client = () => createClient(url, anonKey, { auth: authOptions })
const request = (path: string, token: string, body: unknown) => new Request(`http://127.0.0.1:54321/api/${path}`, {
  method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

async function studentAccount(adminToken: string, profileId: string, username: string) {
  const created = await accounts.fetch(request('student-accounts', adminToken, {
    action: 'create', profileId, username, consentConfirmed: true,
  }))
  assert.equal(created.status, 200, JSON.stringify(await created.clone().json()))
  const temporary = (await created.json()).password as string
  const first = client()
  const { data: firstLogin, error: loginError } = await first.auth.signInWithPassword({
    email: studentEmail(username), password: temporary,
  })
  assert.ifError(loginError)
  const ownPassword = `Own-${randomBytes(14).toString('base64url')}aA1!`
  const changed = await changePassword.fetch(request('student-password', firstLogin.session!.access_token, {
    currentPassword: temporary, password: ownPassword,
  }))
  assert.equal(changed.status, 200, JSON.stringify(await changed.clone().json()))
  const student = client()
  const { data: login, error: secondError } = await student.auth.signInWithPassword({
    email: studentEmail(username), password: ownPassword,
  })
  assert.ifError(secondError)
  return { student, userId: login.user!.id }
}

test('Supabase Local V3: duyệt học liệu, đáp án riêng, chấm điểm và RLS', async () => {
  const suffix = randomBytes(3).toString('hex')
  const adminEmail = `content-teacher-${suffix}@example.test`
  const adminPassword = `LocalTeacher-${randomBytes(12).toString('base64url')}aA1!`
  const { data: adminCreated, error: adminError } = await service.auth.admin.createUser({
    email: adminEmail, password: adminPassword, email_confirm: true,
  })
  assert.ifError(adminError)
  assert.ifError((await service.from('admin_users').insert({ user_id: adminCreated.user!.id })).error)
  const teacher = client()
  const { data: teacherLogin, error: teacherError } = await teacher.auth.signInWithPassword({
    email: adminEmail, password: adminPassword,
  })
  assert.ifError(teacherError)
  const teacherToken = teacherLogin.session!.access_token
  const { data: profileA, error: profileAError } = await teacher.rpc('admin_create_student_manual', {
    p_nickname: `Bạn A ${suffix}`, p_minutes: 10,
  })
  assert.ifError(profileAError)
  const { data: profileB, error: profileBError } = await teacher.rpc('admin_create_student_manual', {
    p_nickname: `Bạn B ${suffix}`, p_minutes: 15,
  })
  assert.ifError(profileBError)
  const a = await studentAccount(teacherToken, profileA, `study_a_${suffix}`)
  const b = await studentAccount(teacherToken, profileB, `study_b_${suffix}`)

  const { data: topic, error: topicError } = await teacher.from('learning_topics').insert({
    code: `T${suffix.toUpperCase()}`, title: 'Phương trình bậc nhất', summary: 'Luyện giải phương trình.',
  }).select('id').single()
  assert.ifError(topicError)
  assert.equal((await a.student.from('learning_topics').select('id')).data?.length, 0)
  const { data: lesson, error: lessonError } = await teacher.from('learning_lessons').insert({
    topic_id: topic!.id, title: 'Giải phương trình cơ bản', body: 'Đặt ẩn rồi thử nghiệm.',
  }).select('id').single()
  assert.ifError(lessonError)
  const { data: card, error: cardError } = await teacher.from('learning_flashcards').insert({
    lesson_id: lesson!.id, front: 'Bước cuối của lời giải?', back: 'Thử nghiệm và ghi đáp số.',
  }).select('id').single()
  assert.ifError(cardError)
  assert.ifError((await teacher.from('learning_topics').update({ status: 'published' }).eq('id', topic!.id)).error)
  assert.ifError((await teacher.from('learning_lessons').update({ status: 'published' }).eq('id', lesson!.id)).error)
  assert.ifError((await teacher.from('learning_flashcards').update({ status: 'published' }).eq('id', card!.id)).error)
  assert.equal((await a.student.from('learning_lessons').select('id').eq('id', lesson!.id)).data?.length, 1)
  assert.equal((await a.student.from('lesson_progress').select('lesson_id')).data?.length, 0)
  assert.ok((await a.student.rpc('set_lesson_progress', { p_lesson_id: lesson!.id, p_status: 'completed' })).error)
  assert.ifError((await a.student.rpc('set_lesson_progress', { p_lesson_id: lesson!.id, p_status: 'in_progress' })).error)
  assert.equal((await a.student.from('lesson_progress').select('status').eq('lesson_id', lesson!.id).single()).data?.status, 'in_progress')
  assert.equal((await b.student.from('lesson_progress').select('lesson_id')).data?.length, 0)
  assert.ok((await a.student.from('lesson_progress').update({ status: 'completed' }).eq('lesson_id', lesson!.id)).error)
  assert.ifError((await a.student.rpc('set_lesson_progress', { p_lesson_id: lesson!.id, p_status: 'completed' })).error)
  assert.ifError((await a.student.rpc('set_lesson_progress', { p_lesson_id: lesson!.id, p_status: 'review' })).error)
  assert.equal((await a.student.from('lesson_progress').select('status').eq('lesson_id', lesson!.id).single()).data?.status, 'review')
  assert.ifError((await a.student.rpc('review_flashcard', {
    p_card_id: card!.id, p_level: 'review',
  })).error)
  assert.equal((await b.student.from('flashcard_reviews').select('card_id')).data?.length, 0)

  const { data: question, error: questionError } = await teacher.from('learning_questions').insert({
    topic_id: topic!.id, lesson_id: lesson!.id, stem: 'Giải phương trình 3x = 6',
    options: ['1', '2', '3', '4'], difficulty: 'CB',
  }).select('id').single()
  assert.ifError(questionError)
  assert.ifError((await teacher.from('learning_question_keys').insert({
    question_id: question!.id, correct_index: 1,
    explanation: 'Chia cả hai vế cho 3, ta được x = 2.',
    source_note: 'Câu giả chỉ dùng trong CI.',
  })).error)
  const { data: quiz, error: quizError } = await teacher.from('learning_quizzes').insert({
    topic_id: topic!.id, title: 'Luyện phương trình', recommended_minutes: 10,
  }).select('id').single()
  assert.ifError(quizError)
  assert.ifError((await teacher.from('learning_quiz_items').insert({
    quiz_id: quiz!.id, question_id: question!.id, position: 1,
  })).error)
  assert.ok((await teacher.rpc('admin_publish_quiz', { p_quiz_id: quiz!.id })).error)
  assert.ifError((await teacher.rpc('admin_publish_question', { p_question_id: question!.id })).error)
  assert.ifError((await teacher.rpc('admin_publish_quiz', { p_quiz_id: quiz!.id })).error)
  assert.equal((await a.student.from('learning_questions').select('id').eq('id', question!.id)).data?.length, 1)
  assert.equal((await a.student.from('learning_question_keys').select('correct_index')).data?.length, 0)
  assert.ok((await teacher.from('learning_questions').update({ stem: 'Sửa đề đã xuất bản' }).eq('id', question!.id)).error)

  const { data: attemptId, error: startError } = await a.student.rpc('start_learning_quiz', { p_quiz_id: quiz!.id })
  assert.ifError(startError)
  assert.ok((await a.student.rpc('learning_quiz_review', { p_attempt_id: attemptId })).error)
  assert.ok((await b.student.rpc('learning_quiz_review', { p_attempt_id: attemptId })).error)
  const { data: score, error: submitError } = await a.student.rpc('submit_learning_quiz', {
    p_attempt_id: attemptId, p_answers: { [question!.id]: 0 },
  })
  assert.ifError(submitError)
  assert.equal(Number(score.score), 0)
  const { data: repeated, error: repeatError } = await a.student.rpc('submit_learning_quiz', {
    p_attempt_id: attemptId, p_answers: { [question!.id]: 1 },
  })
  assert.ifError(repeatError)
  assert.equal(repeated.alreadySubmitted, true)
  assert.equal(Number(repeated.score), 0)
  assert.equal((await a.student.rpc('learning_quiz_review', { p_attempt_id: attemptId })).data?.[0].correct_index, 1)
  assert.ok((await a.student.from('learning_attempts').update({ score: 10 }).eq('id', attemptId)).error)
  assert.equal((await b.student.from('learning_attempts').select('id')).data?.length, 0)
  assert.equal((await a.student.from('student_mistakes').select('question_id')).data?.length, 1)
  assert.equal((await b.student.rpc('learning_mistake_review', { p_question_id: question!.id })).data?.length, 0)

  const { data: trueFalse, error: trueFalseError } = await teacher.from('learning_questions').insert({
    topic_id: topic!.id, lesson_id: lesson!.id, stem: 'Mệnh đề 2 + 2 = 4 là đúng.',
    options: ['Đúng', 'Sai'], question_type: 'true_false', difficulty: 'CB',
  }).select('id').single()
  assert.ifError(trueFalseError)
  assert.ifError((await teacher.from('learning_question_keys').insert({
    question_id: trueFalse!.id, correct_index: 0,
    explanation: 'Tính trực tiếp hai cộng hai được bốn, nên mệnh đề đúng.',
  })).error)
  assert.ifError((await teacher.rpc('admin_publish_question', { p_question_id: trueFalse!.id })).error)
  const { data: trueFalseQuiz, error: trueFalseQuizError } = await teacher.from('learning_quizzes').insert({
    topic_id: topic!.id, title: 'Nhận định đúng sai', recommended_minutes: 10,
  }).select('id').single()
  assert.ifError(trueFalseQuizError)
  assert.ifError((await teacher.from('learning_quiz_items').insert({
    quiz_id: trueFalseQuiz!.id, question_id: trueFalse!.id, position: 1,
  })).error)
  assert.ifError((await teacher.rpc('admin_publish_quiz', { p_quiz_id: trueFalseQuiz!.id })).error)
  assert.deepEqual((await a.student.from('learning_questions').select('question_type,options').eq('id', trueFalse!.id).single()).data?.options, ['Đúng', 'Sai'])
  assert.equal((await a.student.from('learning_question_keys').select('correct_index')).data?.length, 0)
  const { data: trueFalseAttempt, error: trueFalseStartError } = await a.student.rpc('start_learning_quiz', { p_quiz_id: trueFalseQuiz!.id })
  assert.ifError(trueFalseStartError)
  assert.ok((await a.student.rpc('learning_quiz_review', { p_attempt_id: trueFalseAttempt })).error)
  assert.ok((await a.student.rpc('submit_learning_quiz', { p_attempt_id: trueFalseAttempt, p_answers: { [trueFalse!.id]: 2 } })).error)
  const { data: trueFalseResult, error: trueFalseSubmitError } = await a.student.rpc('submit_learning_quiz', {
    p_attempt_id: trueFalseAttempt, p_answers: { [trueFalse!.id]: 0 },
  })
  assert.ifError(trueFalseSubmitError)
  assert.equal(Number(trueFalseResult.score), 10)
  assert.equal((await a.student.rpc('learning_quiz_review', { p_attempt_id: trueFalseAttempt })).data?.[0].correct_index, 0)
  assert.ok((await b.student.rpc('learning_quiz_review', { p_attempt_id: trueFalseAttempt })).error)

  assert.ifError((await teacher.from('learning_assignments').insert({
    profile_id: profileA, quiz_id: quiz!.id, teacher_note: 'Làm khi rảnh nhé',
  })).error)
  assert.equal((await a.student.from('learning_assignments').select('id')).data?.length, 1)
  assert.equal((await b.student.from('learning_assignments').select('id')).data?.length, 0)

  const { data: exercise, error: exerciseError } = await teacher.from('learning_exercises').insert({
    lesson_id: lesson!.id, title: 'Bài tự luận ngắn',
    problem: 'Tìm x biết 5x - 4 = 11. Trình bày từng bước.', difficulty: 'TH',
  }).select('id').single()
  assert.ifError(exerciseError)
  assert.ifError((await teacher.from('learning_exercise_keys').insert({
    exercise_id: exercise!.id,
    solution: 'Cộng 4 hai vế được 5x = 15. Chia 5 được x = 3. Thử lại: 15 - 4 = 11.',
  })).error)
  assert.equal((await a.student.from('learning_exercises').select('id').eq('id', exercise!.id)).data?.length, 0)
  assert.ifError((await teacher.rpc('admin_publish_exercise', { p_exercise_id: exercise!.id })).error)
  assert.equal((await a.student.from('learning_exercises').select('id').eq('id', exercise!.id)).data?.length, 1)
  assert.equal((await a.student.from('learning_exercise_keys').select('solution')).data?.length, 0)
  const requestId = randomUUID()
  const { data: submissionId, error: exerciseSubmitError } = await a.student.rpc('submit_learning_exercise', {
    p_exercise_id: exercise!.id, p_answer: '5x = 15 nên x = 3.', p_request_id: requestId,
  })
  assert.ifError(exerciseSubmitError)
  const { data: repeatedId, error: repeatExerciseError } = await a.student.rpc('submit_learning_exercise', {
    p_exercise_id: exercise!.id, p_answer: 'Không thay được bài đã nộp.', p_request_id: requestId,
  })
  assert.ifError(repeatExerciseError)
  assert.equal(repeatedId, submissionId)
  assert.equal((await b.student.rpc('learning_exercise_review', { p_submission_id: submissionId })).data?.length, 0)
  const { data: exerciseReview, error: reviewError } = await a.student.rpc('learning_exercise_review', {
    p_submission_id: submissionId,
  })
  assert.ifError(reviewError)
  assert.match(exerciseReview[0].solution, /x = 3/)
  assert.ok((await a.student.from('learning_exercise_submissions').update({ score: 10 }).eq('id', submissionId)).error)
  assert.ok((await a.student.rpc('admin_grade_exercise', {
    p_submission_id: submissionId, p_score: 10, p_feedback: 'Tốt.',
  })).error)
  assert.ifError((await teacher.rpc('admin_grade_exercise', {
    p_submission_id: submissionId, p_score: 9, p_feedback: 'Đúng, nhớ thử lại nghiệm.',
  })).error)
  assert.equal(Number((await a.student.from('learning_exercise_submissions')
    .select('score').eq('id', submissionId).single()).data?.score), 9)

  const { data: shortAnswer, error: shortAnswerError } = await teacher.from('learning_exercises').insert({
    lesson_id: lesson!.id, title: 'Trả lời ngắn', problem: 'Tính nghiệm của 2x + 1 = 5.',
    difficulty: 'CB', response_type: 'short_answer',
  }).select('id').single()
  assert.ifError(shortAnswerError)
  assert.ifError((await teacher.from('learning_exercise_keys').insert({
    exercise_id: shortAnswer!.id, solution: 'Trừ 1 rồi chia 2, ta được x = 2.',
  })).error)
  assert.ifError((await teacher.rpc('admin_publish_exercise', { p_exercise_id: shortAnswer!.id })).error)
  assert.equal((await a.student.from('learning_exercises').select('response_type').eq('id', shortAnswer!.id).single()).data?.response_type, 'short_answer')
  assert.ok((await a.student.rpc('submit_learning_exercise', {
    p_exercise_id: shortAnswer!.id, p_answer: 'x'.repeat(301), p_request_id: randomUUID(),
  })).error)
  const { data: shortSubmissionId, error: shortSubmitError } = await a.student.rpc('submit_learning_exercise', {
    p_exercise_id: shortAnswer!.id, p_answer: 'x = 2', p_request_id: randomUUID(),
  })
  assert.ifError(shortSubmitError)
  assert.equal((await a.student.from('learning_exercise_submissions').select('score').eq('id', shortSubmissionId).single()).data?.score, null)
  assert.match((await a.student.rpc('learning_exercise_review', { p_submission_id: shortSubmissionId })).data?.[0].solution, /x = 2/)
  assert.ifError((await teacher.rpc('admin_grade_exercise', {
    p_submission_id: shortSubmissionId, p_score: 8, p_feedback: 'Đúng kết quả.',
  })).error)

  const packageKey = `ci-${suffix}`
  const packageTitle = 'Bài kiểm thử gói'
  const packageCode = `P${suffix.toUpperCase()}`
  const { data: packageTopic, error: packageTopicError } = await teacher.from('learning_topics').insert({
    code: packageCode, title: packageTitle,
  }).select('id').single()
  assert.ifError(packageTopicError)
  const { data: packageLesson, error: packageLessonError } = await teacher.from('learning_lessons').insert({
    topic_id: packageTopic!.id, title: packageTitle, summary: 'Kiểm thử nội dung.', body: 'Nội dung kiểm thử.',
  }).select('id').single()
  assert.ifError(packageLessonError)
  const { data: packageCard, error: packageCardError } = await teacher.from('learning_flashcards').insert({
    lesson_id: packageLesson!.id, front: 'Một cộng hai?', back: 'Ba.',
  }).select('id').single()
  assert.ifError(packageCardError)
  const packageStem = 'Tính 1 + 2 bằng bao nhiêu?'
  const packageOptions = ['1', '2', '3', '4']
  const packageExplanation = 'Cộng một với hai ta được ba.'
  const { data: packageQuestion, error: packageQuestionError } = await teacher.from('learning_questions').insert({
    topic_id: packageTopic!.id, lesson_id: packageLesson!.id, stem: packageStem,
    options: packageOptions, question_type: 'multiple_choice', difficulty: 'CB', estimated_seconds: 90,
    tags: ['Tính', `${packageKey}/v1/q1`],
  }).select('id').single()
  assert.ifError(packageQuestionError)
  assert.ifError((await teacher.from('learning_question_keys').insert({
    question_id: packageQuestion!.id, correct_index: 2, explanation: packageExplanation,
  })).error)
  const packageProblem = 'Tính một cộng hai và nêu phép tính.'
  const packageStep = 'Cộng hai với một ta được ba.'
  const { data: packageExercise, error: packageExerciseError } = await teacher.from('learning_exercises').insert({
    lesson_id: packageLesson!.id, title: 'Tự luận · e1', problem: packageProblem,
    difficulty: 'CB', response_type: 'essay',
  }).select('id').single()
  assert.ifError(packageExerciseError)
  assert.ifError((await teacher.from('learning_exercise_keys').insert({
    exercise_id: packageExercise!.id, solution: `${packageStep}\nĐáp số: 3`,
  })).error)
  const { data: packageQuiz, error: packageQuizError } = await teacher.from('learning_quizzes').insert({
    topic_id: packageTopic!.id, title: packageTitle, recommended_minutes: 10, quiz_kind: 'practice',
  }).select('id').single()
  assert.ifError(packageQuizError)
  assert.ifError((await teacher.from('learning_quiz_items').insert({
    quiz_id: packageQuiz!.id, question_id: packageQuestion!.id, position: 1,
  })).error)
  const packagePreview = { id: packageKey, version: 1, status: 'draft', teacherApproved: false,
    topic: packageCode, title: packageTitle, objectives: ['Kiểm thử nội dung.'], sourceNotes: [],
    verification: { status: 'independently_checked', teacherApproved: false },
    flashcards: [{ front: 'Một cộng hai?', back: 'Ba.' }],
    quiz: [{ id: 'q1', kind: 'Tính', stem: packageStem, options: packageOptions,
      difficulty: 'CB', correct: 2, solution: packageExplanation, errorPatterns: [] }],
    exercises: [{ id: 'e1', kind: 'Tự luận', problem: packageProblem,
      difficulty: 'CB', steps: [packageStep], answer: '3' }],
  }
  const { data: packageManifest, error: manifestError } = await teacher.from('learning_draft_packages').insert({
    package_key: packageKey, version: 1, topic_id: packageTopic!.id, lesson_id: packageLesson!.id,
    quiz_id: packageQuiz!.id, card_ids: [packageCard!.id], question_ids: [packageQuestion!.id],
    exercise_ids: [packageExercise!.id], lesson_body: 'Nội dung kiểm thử.', preview_payload: packagePreview,
  }).select('id').single()
  assert.ifError(manifestError)
  assert.equal((await a.student.from('learning_draft_packages').select('id')).data?.length, 0)
  assert.ok((await a.student.rpc('admin_publish_learning_package', { p_package_id: packageManifest!.id })).error)
  assert.ifError((await teacher.rpc('admin_publish_learning_package', { p_package_id: packageManifest!.id })).error)
  assert.equal((await a.student.from('learning_lessons').select('id').eq('id', packageLesson!.id)).data?.length, 1)
  assert.equal((await a.student.from('learning_question_keys').select('correct_index')).data?.length, 0)

  assert.ifError((await teacher.rpc('admin_set_student_status', {
    p_profile_id: profileA, p_status: 'suspended',
  })).error)
  assert.equal((await a.student.from('learning_topics').select('id')).data?.length, 0)
  assert.equal((await a.student.from('learning_attempts').select('id')).data?.length, 0)
  assert.equal((await a.student.from('learning_exercise_submissions').select('id')).data?.length, 0)
  assert.equal((await a.student.from('lesson_progress').select('lesson_id')).data?.length, 0)
  assert.ok((await a.student.rpc('start_learning_quiz', { p_quiz_id: quiz!.id })).error)
  assert.ok((await a.student.rpc('set_lesson_progress', { p_lesson_id: lesson!.id, p_status: 'completed' })).error)
})
