import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const sql = async (path) => readFile(new URL(path, import.meta.url), 'utf8')
const db = await PGlite.create()
const admin = '11111111-1111-4111-8111-111111111111'
const studentA = '22222222-2222-4222-8222-222222222222'
const studentB = '33333333-3333-4333-8333-333333333333'
const sessionA = '44444444-4444-4444-8444-444444444444'
const sessionB = '55555555-5555-4555-8555-555555555555'
let phase = 'setup'

async function as(role, userId, sessionId, action) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId ?? ''])
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: userId, session_id: sessionId })])
  await db.exec(`set role ${role}`)
  try { return await action() } finally { await db.exec('reset role') }
}
async function reject(action, code) {
  await assert.rejects(action, (error) => !code || error.code === code)
}
async function one(query, params = []) { return (await db.query(query, params)).rows[0] }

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
    insert into auth.users(id,email,email_confirmed_at) values
      ('${admin}','teacher@example.test',now()),
      ('${studentA}','synthetic-a@example.test',now()),
      ('${studentB}','synthetic-b@example.test',now());
    insert into auth.sessions(id,user_id) values
      ('${sessionA}','${studentA}'),('${sessionB}','${studentB}');
  `)
  await db.exec(await sql('../supabase/schema.sql'))
  await db.exec(await sql('../supabase/migrations/20261130000001_student_management_v2.sql'))
  await db.exec(await sql('../supabase/migrations/20261208000002_student_username_auth.sql'))
  await db.exec(await sql('../supabase/migrations/20261209000003_student_link_nonce.sql'))
  phase = 'V3 migration'
  await db.exec(await sql('../supabase/migrations/20261209000004_learning_platform.sql'))
  await db.exec(await sql('../supabase/migrations/20261209000005_learning_exercises.sql'))
  await db.exec(await sql('../supabase/migrations/20261209000006_lesson_progress.sql'))
  await db.exec(await sql('../supabase/migrations/20261209000007_true_false_questions.sql'))
  await db.exec(await sql('../supabase/migrations/20261209000008_learning_package_approval.sql'))
  const survey = await one(`insert into public.student_surveys
    (nickname,daily_study_minutes,math_score,available_days,schedule_undecided,weak_math_topics)
    values ('Học sinh khảo sát',15,6,array['thu-2'],false,array['Căn thức']) returning id`)
  await db.exec(`insert into public.admin_users(user_id) values ('${admin}');`)
  const profileA = await one(`insert into public.student_profiles
    (auth_user_id,survey_id,nickname,status,baseline_math_score,baseline_daily_minutes,
     username,activated_at,joined_at)
    values ($1,$2,'Bạn A','active',6,15,'student_a',now(),now()) returning id`, [studentA, survey.id])
  const profileB = await one(`insert into public.student_profiles
    (auth_user_id,nickname,status,baseline_daily_minutes,username,activated_at,joined_at)
    values ($1,'Bạn B','active',10,'student_b',now(),now()) returning id`, [studentB])

  phase = 'content permission and publication'
  await reject(() => as('authenticated', studentA, sessionA, () =>
    db.query(`insert into public.learning_topics(code,title) values ('A1','Phương trình')`)), '42501')
  const topic = await as('authenticated', admin, null, () =>
    one(`insert into public.learning_topics(code,title,summary)
      values ('A1','Phương trình','Lập phương trình và kiểm tra điều kiện') returning id`))
  const lesson = await as('authenticated', admin, null, () =>
    one(`insert into public.learning_lessons(topic_id,title,body)
      values ($1,'Lập phương trình','Đặt ẩn và thử nghiệm.') returning id`, [topic.id]))
  const card = await as('authenticated', admin, null, () =>
    one(`insert into public.learning_flashcards(lesson_id,front,back)
      values ($1,'Bước đầu là gì?','Đặt ẩn có điều kiện.') returning id`, [lesson.id]))
  await as('authenticated', studentA, sessionA, async () => {
    assert.equal((await one('select count(*)::int as n from public.learning_topics')).n, 0)
    assert.equal((await one('select count(*)::int as n from public.learning_lessons')).n, 0)
  })
  await as('authenticated', admin, null, async () => {
    await db.query(`update public.learning_topics set status='published' where id=$1`, [topic.id])
    await db.query(`update public.learning_lessons set status='published' where id=$1`, [lesson.id])
    await db.query(`update public.learning_flashcards set status='published' where id=$1`, [card.id])
  })
  await as('authenticated', studentA, sessionA, async () => {
    assert.equal((await one('select count(*)::int as n from public.learning_topics')).n, 1)
    assert.equal((await one('select count(*)::int as n from public.learning_lessons')).n, 1)
    assert.equal((await one('select count(*)::int as n from public.learning_flashcards')).n, 1)
    assert.ok((await one('select public.review_flashcard($1,$2) as next', [card.id, 'review'])).next)
    assert.equal((await one('select recall_level from public.flashcard_reviews')).recall_level, 'review')
  })
  phase = 'lesson progress isolation'
  await as('authenticated', studentA, sessionA, async () => {
    assert.equal((await one('select count(*)::int as n from public.lesson_progress')).n, 0)
    await reject(() => db.query("select public.set_lesson_progress($1,'completed')", [lesson.id]), '22023')
    await db.query("select public.set_lesson_progress($1,'in_progress')", [lesson.id])
    assert.equal((await one('select status from public.lesson_progress')).status, 'in_progress')
    await db.query("select public.set_lesson_progress($1,'completed')", [lesson.id])
    assert.ok((await one('select completed_at from public.lesson_progress')).completed_at)
    await db.query("select public.set_lesson_progress($1,'review')", [lesson.id])
    assert.equal((await one('select status from public.lesson_progress')).status, 'review')
    await reject(() => db.query("update public.lesson_progress set status='completed'"), '42501')
    await reject(() => db.query("select public.set_lesson_progress($1,'invalid')", [lesson.id]), '22023')
  })
  await as('authenticated', studentB, sessionB, async () => {
    assert.equal((await one('select count(*)::int as n from public.flashcard_reviews')).n, 0)
    assert.equal((await one('select count(*)::int as n from public.lesson_progress')).n, 0)
  })

  const question = await as('authenticated', admin, null, () =>
    one(`insert into public.learning_questions(topic_id,lesson_id,stem,options,difficulty)
      values ($1,$2,'Giải phương trình 2x + 3 = 9',
        '["1","2","3","4"]'::jsonb,'CB') returning id`, [topic.id, lesson.id]))
  await as('authenticated', admin, null, () =>
    db.query(`insert into public.learning_question_keys(question_id,correct_index,explanation)
      values ($1,2,'Trừ 3 hai vế rồi chia 2, được x = 3.')`, [question.id]))
  const quiz = await as('authenticated', admin, null, () =>
    one(`insert into public.learning_quizzes(topic_id,title,recommended_minutes)
      values ($1,'Luyện phương trình',10) returning id`, [topic.id]))
  await as('authenticated', admin, null, () =>
    db.query(`insert into public.learning_quiz_items(quiz_id,question_id,position)
      values ($1,$2,1)`, [quiz.id, question.id]))
  await reject(() => as('authenticated', studentA, sessionA, () =>
    db.query('select public.admin_publish_question($1)', [question.id])), '42501')
  await reject(() => as('authenticated', admin, null, () =>
    db.query('select public.admin_publish_quiz($1)', [quiz.id])))
  await as('authenticated', admin, null, async () => {
    await db.query('select public.admin_publish_question($1)', [question.id])
    await db.query('select public.admin_publish_quiz($1)', [quiz.id])
  })
  await reject(() => as('authenticated', admin, null, () =>
    db.query(`update public.learning_questions set stem='Đề đã bị sửa' where id=$1`, [question.id])))
  await reject(() => as('authenticated', admin, null, () =>
    db.query(`update public.learning_question_keys set correct_index=1 where question_id=$1`, [question.id])))
  await reject(() => as('authenticated', admin, null, () =>
    db.query(`delete from public.learning_quiz_items where quiz_id=$1`, [quiz.id])))
  await as('authenticated', studentA, sessionA, async () => {
    assert.equal((await one('select count(*)::int as n from public.learning_questions')).n, 1)
    assert.equal((await one('select count(*)::int as n from public.learning_question_keys')).n, 0)
  })

  phase = 'quiz scoring and mistakes'
  const attemptA = await as('authenticated', studentA, sessionA, () =>
    one('select public.start_learning_quiz($1) as id', [quiz.id]))
  const sameAttempt = await as('authenticated', studentA, sessionA, () =>
    one('select public.start_learning_quiz($1) as id', [quiz.id]))
  assert.equal(attemptA.id, sameAttempt.id)
  await reject(() => as('authenticated', studentA, sessionA, () =>
    db.query('select * from public.learning_quiz_review($1)', [attemptA.id])), '42501')
  await reject(() => as('authenticated', studentB, sessionB, () =>
    db.query('select public.submit_learning_quiz($1,$2::jsonb)',
      [attemptA.id, JSON.stringify({ [question.id]: 2 })])), '42501')
  const first = await as('authenticated', studentA, sessionA, () =>
    one('select public.submit_learning_quiz($1,$2::jsonb) as result',
      [attemptA.id, JSON.stringify({ [question.id]: 1 })]))
  assert.equal(Number(first.result.score), 0)
  assert.equal(first.result.correct, 0)
  const repeated = await as('authenticated', studentA, sessionA, () =>
    one('select public.submit_learning_quiz($1,$2::jsonb) as result',
      [attemptA.id, JSON.stringify({ [question.id]: 2 })]))
  assert.equal(repeated.result.alreadySubmitted, true)
  assert.equal(Number(repeated.result.score), 0)
  const review = await as('authenticated', studentA, sessionA, () =>
    one('select * from public.learning_quiz_review($1)', [attemptA.id]))
  assert.equal(review.correct_index, 2)
  assert.equal(review.is_correct, false)
  await reject(() => as('authenticated', studentB, sessionB, () =>
    db.query('select * from public.learning_quiz_review($1)', [attemptA.id])), '42501')
  await reject(() => as('authenticated', studentA, sessionA, () =>
    db.query('update public.learning_attempts set score=10 where id=$1', [attemptA.id])), '42501')
  assert.equal((await one('select wrong_count from public.student_mistakes where profile_id=$1', [profileA.id])).wrong_count, 1)
  assert.equal((await as('authenticated', studentA, sessionA, () =>
    one('select * from public.learning_mistake_review($1)', [question.id]))).correct_index, 2)
  assert.equal((await as('authenticated', studentB, sessionB, () =>
    one('select count(*)::int as n from public.learning_mistake_review($1)', [question.id]))).n, 0)
  const attemptAgain = await as('authenticated', studentA, sessionA, () =>
    one('select public.start_learning_quiz($1) as id', [quiz.id]))
  assert.notEqual(attemptAgain.id, attemptA.id)
  const second = await as('authenticated', studentA, sessionA, () =>
    one('select public.submit_learning_quiz($1,$2::jsonb) as result',
      [attemptAgain.id, JSON.stringify({ [question.id]: 2 })]))
  assert.equal(Number(second.result.score), 10)
  assert.ok((await one('select improved_at from public.student_mistakes where profile_id=$1', [profileA.id])).improved_at)

  phase = 'true false grading and answer gate'
  const tf = await as('authenticated', admin, null, () =>
    one(`insert into public.learning_questions(topic_id,lesson_id,stem,options,question_type,difficulty)
      values ($1,$2,'Mệnh đề 2 + 2 = 4 là đúng.', '["Đúng","Sai"]'::jsonb,'true_false','CB') returning id`, [topic.id, lesson.id]))
  await as('authenticated', admin, null, () =>
    db.query(`insert into public.learning_question_keys(question_id,correct_index,explanation)
      values ($1,2,'Tính trực tiếp 2 cộng 2 được 4, nên mệnh đề là đúng.')`, [tf.id]))
  await reject(() => as('authenticated', admin, null, () =>
    db.query('select public.admin_publish_question($1)', [tf.id])))
  await as('authenticated', admin, null, async () => {
    await db.query('update public.learning_question_keys set correct_index=0 where question_id=$1', [tf.id])
    await db.query('select public.admin_publish_question($1)', [tf.id])
  })
  await reject(() => as('authenticated', admin, null, () =>
    db.query("update public.learning_questions set question_type='multiple_choice' where id=$1", [tf.id])))
  const tfQuiz = await as('authenticated', admin, null, async () => {
    const row = await one(`insert into public.learning_quizzes(topic_id,title,recommended_minutes)
      values ($1,'Kiểm tra Đúng Sai',10) returning id`, [topic.id])
    await db.query('insert into public.learning_quiz_items(quiz_id,question_id,position) values ($1,$2,1)', [row.id, tf.id])
    await db.query('select public.admin_publish_quiz($1)', [row.id])
    return row
  })
  const tfAttempt = await as('authenticated', studentA, sessionA, () =>
    one('select public.start_learning_quiz($1) as id', [tfQuiz.id]))
  await as('authenticated', studentA, sessionA, async () => {
    const visible = await one('select question_type, options from public.learning_questions where id=$1', [tf.id])
    assert.equal(visible.question_type, 'true_false')
    assert.deepEqual(visible.options, ['Đúng', 'Sai'])
    assert.equal((await one('select count(*)::int as n from public.learning_question_keys')).n, 0)
  })
  await reject(() => as('authenticated', studentA, sessionA, () =>
    db.query('select * from public.learning_quiz_review($1)', [tfAttempt.id])), '42501')
  await reject(() => as('authenticated', studentA, sessionA, () =>
    db.query('select public.submit_learning_quiz($1,$2::jsonb)',
      [tfAttempt.id, JSON.stringify({ [tf.id]: 2 })])))
  assert.equal((await one('select status from public.learning_attempts where id=$1', [tfAttempt.id])).status, 'in_progress')
  const tfResult = await as('authenticated', studentA, sessionA, () =>
    one('select public.submit_learning_quiz($1,$2::jsonb) as result',
      [tfAttempt.id, JSON.stringify({ [tf.id]: 0 })]))
  assert.equal(Number(tfResult.result.score), 10)
  assert.equal((await as('authenticated', studentA, sessionA, () =>
    one('select * from public.learning_quiz_review($1)', [tfAttempt.id]))).correct_index, 0)

  phase = 'manual exercise and solution gate'
  const exercise = await as('authenticated', admin, null, () =>
    one(`insert into public.learning_exercises(lesson_id,title,problem,difficulty)
      values ($1,'Bài tập vận dụng','Tìm x biết 5x - 4 = 11. Trình bày từng bước.','TH') returning id`, [lesson.id]))
  await as('authenticated', admin, null, () =>
    db.query(`insert into public.learning_exercise_keys(exercise_id,solution)
      values ($1,'Cộng 4 hai vế được 5x = 15. Chia 5, x = 3. Thử lại: 15 - 4 = 11.')`, [exercise.id]))
  await as('authenticated', studentA, sessionA, async () => {
    assert.equal((await one('select count(*)::int as n from public.learning_exercises')).n, 0)
    assert.equal((await one('select count(*)::int as n from public.learning_exercise_keys')).n, 0)
  })
  await reject(() => as('authenticated', studentA, sessionA, () =>
    db.query('select public.admin_publish_exercise($1)', [exercise.id])), '42501')
  await as('authenticated', admin, null, () =>
    db.query('select public.admin_publish_exercise($1)', [exercise.id]))
  await reject(() => as('authenticated', admin, null, () =>
    db.query(`update public.learning_exercise_keys set solution='Sai lời giải' where exercise_id=$1`, [exercise.id])))
  const submissionRequest = 'abababab-abab-4aba-8aba-abababababab'
  const submittedExercise = await as('authenticated', studentA, sessionA, () =>
    one('select public.submit_learning_exercise($1,$2,$3) as id',
      [exercise.id, '5x = 15 nên x = 3.', submissionRequest]))
  const repeatedExercise = await as('authenticated', studentA, sessionA, () =>
    one('select public.submit_learning_exercise($1,$2,$3) as id',
      [exercise.id, 'Đáp án mới không thay bài đã nộp.', submissionRequest]))
  assert.equal(repeatedExercise.id, submittedExercise.id)
  await reject(() => as('authenticated', studentB, sessionB, () =>
    db.query('select public.submit_learning_exercise($1,$2,$3)',
      [exercise.id, 'Thử chiếm mã nộp.', submissionRequest])), '42501')
  assert.equal((await as('authenticated', studentB, sessionB, () =>
    one('select count(*)::int as n from public.learning_exercise_review($1)', [submittedExercise.id]))).n, 0)
  const exerciseReview = await as('authenticated', studentA, sessionA, () =>
    one('select * from public.learning_exercise_review($1)', [submittedExercise.id]))
  assert.match(exerciseReview.solution, /x = 3/)
  await reject(() => as('authenticated', studentA, sessionA, () =>
    db.query('update public.learning_exercise_submissions set score=10 where id=$1', [submittedExercise.id])), '42501')
  await reject(() => as('authenticated', studentA, sessionA, () =>
    db.query('select public.admin_grade_exercise($1,$2,$3)', [submittedExercise.id, 9, 'Tốt.'])), '42501')
  await as('authenticated', admin, null, () =>
    db.query('select public.admin_grade_exercise($1,$2,$3)', [submittedExercise.id, 9, 'Đúng. Cần ghi bước thử lại.']))
  assert.equal(Number((await as('authenticated', studentA, sessionA, () =>
    one('select score from public.learning_exercise_submissions where id=$1', [submittedExercise.id]))).score), 9)

  phase = 'atomic learning package approval'
  const packageTopic = await as('authenticated', admin, null, () => one(
    "insert into public.learning_topics(code,title) values ('B1','Chuyên đề kiểm thử') returning id"))
  const packageLesson = await as('authenticated', admin, null, () => one(
    "insert into public.learning_lessons(topic_id,title,body) values ($1,'Bài kiểm thử','Nội dung có lời giải rõ ràng.') returning id", [packageTopic.id]))
  const packageCard = await as('authenticated', admin, null, () => one(
    "insert into public.learning_flashcards(lesson_id,front,back) values ($1,'Câu hỏi kiểm thử?','Câu trả lời kiểm thử.') returning id", [packageLesson.id]))
  const packageQuestion = await as('authenticated', admin, null, () => one(
    `insert into public.learning_questions(topic_id,lesson_id,stem,options,difficulty,tags)
      values ($1,$2,'Giải 7x = 14','["1","2","3","4"]'::jsonb,'CB',array['Giải phương trình','b1-package-test/v3/q1']) returning id`, [packageTopic.id, packageLesson.id]))
  const packageExercise = await as('authenticated', admin, null, () => one(
    "insert into public.learning_exercises(lesson_id,title,problem,difficulty) values ($1,'Tự luận · e1','Giải phương trình 7x = 14.','CB') returning id", [packageLesson.id]))
  const packageQuiz = await as('authenticated', admin, null, () => one(
    "insert into public.learning_quizzes(topic_id,title,recommended_minutes) values ($1,'Bài kiểm thử',10) returning id", [packageTopic.id]))
  await as('authenticated', admin, null, () => db.query(
    'insert into public.learning_quiz_items(quiz_id,question_id,position) values ($1,$2,1)', [packageQuiz.id, packageQuestion.id]))
  const packagePayload = { id: 'b1-package-test', version: 1, status: 'draft', teacherApproved: false,
    topic: 'B1', title: 'Bài kiểm thử', verification: { status: 'independently_checked', teacherApproved: false },
    flashcards: [{ front: 'Câu hỏi kiểm thử?', back: 'Câu trả lời kiểm thử.' }],
    quiz: [{ id: 'q1', kind: 'Giải phương trình', stem: 'Giải 7x = 14', options: ['1', '2', '3', '4'], difficulty: 'CB',
      correct: 1, solution: 'Chia cả hai vế cho 7, x = 2.', errorPatterns: [] }],
    exercises: [{ id: 'e1', kind: 'Tự luận', problem: 'Giải phương trình 7x = 14.', difficulty: 'CB',
      steps: ['Chia hai vế cho 7 để được x = 2.'], answer: 'x = 2' }] }
  const manifest = await as('authenticated', admin, null, () => one(
    `insert into public.learning_draft_packages(package_key,version,topic_id,lesson_id,quiz_id,
      card_ids,question_ids,exercise_ids,lesson_body,preview_payload)
      values ('b1-package-test',1,$1,$2,$3,array[$4]::uuid[],array[$5]::uuid[],array[$6]::uuid[],$7,$8::jsonb)
      returning id`, [packageTopic.id, packageLesson.id, packageQuiz.id, packageCard.id,
      packageQuestion.id, packageExercise.id, 'Nội dung có lời giải rõ ràng.', JSON.stringify(packagePayload)]))
  await reject(() => as('authenticated', studentA, sessionA, () =>
    db.query('select public.admin_publish_learning_package($1)', [manifest.id])), '42501')
  await as('authenticated', studentA, sessionA, async () => {
    assert.equal((await one('select count(*)::int as n from public.learning_draft_packages')).n, 0)
  })
  await reject(() => as('authenticated', admin, null, () =>
    db.query('select public.admin_publish_learning_package($1)', [manifest.id])), '22023')
  assert.equal((await one('select status from public.learning_topics where id=$1', [packageTopic.id])).status, 'draft')
  assert.equal((await one('select status from public.learning_lessons where id=$1', [packageLesson.id])).status, 'draft')
  assert.equal((await one('select status from public.learning_flashcards where id=$1', [packageCard.id])).status, 'draft')
  await as('authenticated', admin, null, async () => {
    await db.query(`insert into public.learning_question_keys(question_id,correct_index,explanation)
      values ($1,1,'Chia cả hai vế cho 7, x = 2.')`, [packageQuestion.id])
    await db.query(`insert into public.learning_exercise_keys(exercise_id,solution)
      values ($1,$2)`, [packageExercise.id, 'Chia hai vế cho 7 để được x = 2.\nĐáp số: x = 2'])
  })
  await reject(() => as('authenticated', admin, null, () =>
    db.query('select public.admin_publish_learning_package($1)', [manifest.id])), '22023')
  const wrongPayload = { ...packagePayload, version: 2,
    quiz: [{ ...packagePayload.quiz[0], correct: 2 }] }
  const wrongManifest = await as('authenticated', admin, null, () => one(
    `insert into public.learning_draft_packages(package_key,version,topic_id,lesson_id,quiz_id,
      card_ids,question_ids,exercise_ids,lesson_body,preview_payload)
      values ('b1-package-test',2,$1,$2,$3,array[$4]::uuid[],array[$5]::uuid[],array[$6]::uuid[],$7,$8::jsonb)
      returning id`, [packageTopic.id, packageLesson.id, packageQuiz.id, packageCard.id,
      packageQuestion.id, packageExercise.id, 'Nội dung có lời giải rõ ràng.', JSON.stringify(wrongPayload)]))
  await reject(() => as('authenticated', admin, null, () =>
    db.query('select public.admin_publish_learning_package($1)', [wrongManifest.id])), '22023')
  assert.equal((await one('select status from public.learning_topics where id=$1', [packageTopic.id])).status, 'draft')
  await reject(() => as('authenticated', admin, null, () =>
    db.query("update public.learning_draft_packages set package_key='changed' where id=$1", [wrongManifest.id])), '42501')
  const readyPayload = { ...packagePayload, version: 3 }
  const readyManifest = await as('authenticated', admin, null, () => one(
    `insert into public.learning_draft_packages(package_key,version,topic_id,lesson_id,quiz_id,
      card_ids,question_ids,exercise_ids,lesson_body,preview_payload)
      values ('b1-package-test',3,$1,$2,$3,array[$4]::uuid[],array[$5]::uuid[],array[$6]::uuid[],$7,$8::jsonb)
      returning id`, [packageTopic.id, packageLesson.id, packageQuiz.id, packageCard.id,
      packageQuestion.id, packageExercise.id, 'Nội dung có lời giải rõ ràng.', JSON.stringify(readyPayload)]))
  await as('authenticated', admin, null, () =>
    db.query('select public.admin_publish_learning_package($1)', [readyManifest.id]))
  for (const [table, id] of [
    ['learning_topics', packageTopic.id], ['learning_lessons', packageLesson.id],
    ['learning_flashcards', packageCard.id], ['learning_questions', packageQuestion.id],
    ['learning_exercises', packageExercise.id], ['learning_quizzes', packageQuiz.id],
    ['learning_draft_packages', readyManifest.id],
  ]) assert.equal((await one(`select status from public.${table} where id=$1`, [id])).status, 'published')
  await reject(() => as('authenticated', admin, null, () =>
    db.query('select public.admin_publish_learning_package($1)', [readyManifest.id])), '22023')

  phase = 'assignment and suspension'
  await as('authenticated', admin, null, () =>
    db.query(`insert into public.learning_assignments(profile_id,quiz_id,teacher_note,created_by)
      values ($1,$2,'Làm khi rảnh nhé',$3)`, [profileA.id, quiz.id, admin]))
  await as('authenticated', studentB, sessionB, async () => {
    assert.equal((await one('select count(*)::int as n from public.learning_assignments')).n, 0)
    assert.equal((await one('select count(*)::int as n from public.learning_attempts')).n, 0)
    assert.equal((await one('select count(*)::int as n from public.student_mistakes')).n, 0)
  })
  await db.query(`update public.student_profiles set status='suspended' where id=$1`, [profileA.id])
  await as('authenticated', studentA, sessionA, async () => {
    assert.equal((await one('select count(*)::int as n from public.learning_topics')).n, 0)
    assert.equal((await one('select count(*)::int as n from public.learning_attempts')).n, 0)
    assert.equal((await one('select count(*)::int as n from public.learning_exercise_submissions')).n, 0)
    assert.equal((await one('select count(*)::int as n from public.lesson_progress')).n, 0)
    await reject(() => db.query('select public.start_learning_quiz($1)', [quiz.id]), '42501')
    await reject(() => db.query("select public.set_lesson_progress($1,'completed')", [lesson.id]), '42501')
  })
  assert.equal((await one('select count(*)::int as n from public.student_surveys where id=$1', [survey.id])).n, 1)
  assert.equal((await one('select count(*)::int as n from public.student_profiles where id=$1', [profileB.id])).n, 1)
  console.log('V3 schema: draft gate, key isolation, server scoring, idempotency, A/B RLS and mistake history passed')
} catch (error) {
  console.error(`V3 schema failed in phase: ${phase}`)
  throw error
} finally {
  await db.close()
}
