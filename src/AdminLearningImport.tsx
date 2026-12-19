import { useState, type ChangeEvent } from 'react'
import { LessonBody } from './components/MathText'
import { requireSupabase } from './lib/supabase'
import { lessonBodyOf, parseDraftPackage, type DraftPackage } from './lib/draft-import'

type Row = { id: string; [key: string]: unknown }
type Existing = {
  topics: Row[]; lessons: Row[]; cards: Row[]; questions: Row[]; questionKeys: { question_id: string }[];
  exercises: Row[]; exerciseKeys: { exercise_id: string }[]; quizzes: Row[];
  quizItems: { quiz_id: string; question_id: string; position: number }[]
}
type Preview = { pkg: DraftPackage; existing: Existing; topicId: string | null; lessonId: string | null;
  cardsNew: number; questionsNew: number; exercisesNew: number; quizNew: boolean; warnings: string[] }

const same = (a: unknown, b: unknown) => String(a ?? '').trim().toLocaleLowerCase('vi') === String(b ?? '').trim().toLocaleLowerCase('vi')
function checked<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data as T
}
function inserted(result: { data: { id: string } | null; error: { message: string } | null }): { id: string } {
  if (result.error) throw new Error(result.error.message)
  if (!result.data?.id) throw new Error('Cơ sở dữ liệu không trả ID mới.')
  return result.data
}
async function readExisting(): Promise<Existing> {
  const client = requireSupabase()
  const rows = await Promise.all([
    client.from('learning_topics').select('id,code,title'),
    client.from('learning_lessons').select('id,topic_id,title'),
    client.from('learning_flashcards').select('id,lesson_id,front'),
    client.from('learning_questions').select('id,topic_id,stem'),
    client.from('learning_question_keys').select('question_id'),
    client.from('learning_exercises').select('id,lesson_id,problem'),
    client.from('learning_exercise_keys').select('exercise_id'),
    client.from('learning_quizzes').select('id,topic_id,title,status'),
    client.from('learning_quiz_items').select('quiz_id,question_id,position'),
  ])
  return {
    topics: checked(rows[0]) as Row[], lessons: checked(rows[1]) as Row[], cards: checked(rows[2]) as Row[],
    questions: checked(rows[3]) as Row[], questionKeys: checked(rows[4]),
    exercises: checked(rows[5]) as Row[], exerciseKeys: checked(rows[6]),
    quizzes: checked(rows[7]) as Row[], quizItems: checked(rows[8]),
  }
}
function previewOf(pkg: DraftPackage, existing: Existing): Preview {
  const topicId = String(existing.topics.find((item) => same(item.code, pkg.topic))?.id ?? '') || null
  const lessonId = topicId ? String(existing.lessons.find((item) => item.topic_id === topicId && same(item.title, pkg.title))?.id ?? '') || null : null
  const cardsNew = lessonId ? pkg.flashcards.filter((card) => !existing.cards.some((item) => item.lesson_id === lessonId && same(item.front, card.front))).length : pkg.flashcards.length
  const questionsNew = topicId ? pkg.quiz.filter((question) => !existing.questions.some((item) => item.topic_id === topicId && same(item.stem, question.stem))).length : pkg.quiz.length
  const exercisesNew = lessonId ? pkg.exercises.filter((item) => !existing.exercises.some((row) => row.lesson_id === lessonId && same(row.problem, item.problem))).length : pkg.exercises.length
  const quizNew = !topicId || !existing.quizzes.some((item) => item.topic_id === topicId && same(item.title, pkg.title))
  const warnings = [
    ...(lessonId ? ['Bài giảng cùng tên đã có: giữ bản cũ, chỉ thêm mục chưa trùng.'] : []),
    ...(cardsNew < pkg.flashcards.length ? [`${pkg.flashcards.length - cardsNew} flashcard trùng mặt trước.`] : []),
    ...(questionsNew < pkg.quiz.length ? [`${pkg.quiz.length - questionsNew} câu hỏi trùng đề.`] : []),
    ...(exercisesNew < pkg.exercises.length ? [`${pkg.exercises.length - exercisesNew} bài tập trùng đề.`] : []),
    ...(!quizNew ? ['Bài trắc nghiệm cùng tên đã có: giữ bản cũ.'] : []),
  ]
  return { pkg, existing, topicId, lessonId, cardsNew, questionsNew, exercisesNew, quizNew, warnings }
}
function sourceNote(pkg: DraftPackage) {
  return pkg.sourceNotes.map((item) => `${item.id ?? item.url ?? 'Nguồn'}: ${item.scope ?? ''}`).join(' | ').slice(0, 1000)
}
function solutionOf(steps: string[], answer: string) { return `${steps.join('\n')}\nĐáp số: ${answer}` }

export default function AdminLearningImport({ onSaved }: { onSaved: () => Promise<void> }) {
  const [preview, setPreview] = useState<Preview | null>(null)
  const [busy, setBusy] = useState(false)
  const [allowSkip, setAllowSkip] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    setPreview(null); setAllowSkip(false); setError(''); setMessage('')
    const file = event.target.files?.[0]
    if (!file) return
    try {
      if (file.size > 1_000_000) throw new Error('Tệp JSON vượt giới hạn 1 MB.')
      const pkg = parseDraftPackage(await file.text())
      lessonBodyOf(pkg)
      setPreview(previewOf(pkg, await readExisting()))
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không đọc được tệp JSON.') }
  }

  async function save() {
    if (!preview || busy) return
    setBusy(true); setError(''); setMessage('')
    const client = requireSupabase()
    try {
      const current = previewOf(preview.pkg, await readExisting())
      if (current.warnings.length && !allowSkip) { setPreview(current); throw new Error('Có mục trùng. Kiểm tra và xác nhận bỏ qua trước khi lưu.') }
      const pkg = current.pkg
      let topicId = current.topicId
      if (!topicId) {
        const row = inserted(await client.from('learning_topics').insert({ code: pkg.topic, title: pkg.title,
          summary: pkg.objectives.join(' ').slice(0, 800), prerequisites: pkg.prerequisites }).select('id').single())
        topicId = row.id
      }
      let lessonId = current.lessonId
      if (!lessonId) {
        const row = inserted(await client.from('learning_lessons').insert({ topic_id: topicId, title: pkg.title,
          summary: pkg.objectives.join(' ').slice(0, 800), body: lessonBodyOf(pkg),
          estimated_minutes: 10 }).select('id').single())
        lessonId = row.id
      }
      let saved = 0
      for (const [index, card] of pkg.flashcards.entries()) {
        if (current.existing.cards.some((item) => item.lesson_id === lessonId && same(item.front, card.front))) continue
        checked(await client.from('learning_flashcards').insert({ lesson_id: lessonId, ...card, sort_order: index }))
        saved++
      }
      const questionIds: string[] = []
      for (const question of pkg.quiz) {
        const prior = current.existing.questions.find((item) => item.topic_id === topicId && same(item.stem, question.stem))
        if (prior) {
          if (!current.existing.questionKeys.some((key) => key.question_id === prior.id))
            checked(await client.from('learning_question_keys').insert({ question_id: prior.id,
              correct_index: question.correct, explanation: question.solution, source_note: sourceNote(pkg) }))
          questionIds.push(prior.id); continue
        }
        const row = inserted(await client.from('learning_questions').insert({ topic_id: topicId, lesson_id: lessonId,
          stem: question.stem, options: question.options, difficulty: question.difficulty,
          tags: [question.kind, `${pkg.id}/${question.id}`], estimated_seconds: 90 }).select('id').single())
        checked(await client.from('learning_question_keys').insert({ question_id: row.id,
          correct_index: question.correct, explanation: question.solution, source_note: sourceNote(pkg) }))
        questionIds.push(row.id); saved++
      }
      for (const exercise of pkg.exercises) {
        const prior = current.existing.exercises.find((item) => item.lesson_id === lessonId && same(item.problem, exercise.problem))
        if (prior) {
          if (!current.existing.exerciseKeys.some((key) => key.exercise_id === prior.id))
            checked(await client.from('learning_exercise_keys').insert({ exercise_id: prior.id,
              solution: solutionOf(exercise.steps, exercise.answer), source_note: sourceNote(pkg) }))
          continue
        }
        const row = inserted(await client.from('learning_exercises').insert({ lesson_id: lessonId,
          title: `${exercise.kind} · ${exercise.id}`.slice(0, 150), problem: exercise.problem,
          difficulty: exercise.difficulty }).select('id').single())
        checked(await client.from('learning_exercise_keys').insert({ exercise_id: row.id,
          solution: solutionOf(exercise.steps, exercise.answer), source_note: sourceNote(pkg) }))
        saved++
      }
      if (questionIds.length) {
        const priorQuiz = current.existing.quizzes.find((item) => item.topic_id === topicId && same(item.title, pkg.title))
        const minutes = pkg.practicePlans?.find((item) => item.minutes === 15)?.minutes ?? 10
        const quizId = priorQuiz?.id ?? inserted(await client.from('learning_quizzes').insert({ topic_id: topicId,
          title: pkg.title, recommended_minutes: minutes }).select('id').single()).id
        if (!priorQuiz) saved++
        const existingItems = current.existing.quizItems.filter((item) => item.quiz_id === quizId)
        const missing = questionIds.filter((id) => !existingItems.some((item) => item.question_id === id))
        if (missing.length && priorQuiz?.status === 'published')
          throw new Error('Bài luyện cùng tên đã xuất bản; không thể thêm câu vào bài này.')
        const nextPosition = existingItems.reduce((max, item) => Math.max(max, Number(item.position)), 0) + 1
        if (nextPosition + missing.length - 1 > 50) throw new Error('Bài luyện vượt 50 câu sau khi nhập.')
        if (missing.length) checked(await client.from('learning_quiz_items').insert(missing.map((questionId, index) => ({
          quiz_id: quizId, question_id: questionId, position: nextPosition + index,
        }))))
      }
      await onSaved()
      setPreview(previewOf(pkg, await readExisting()))
      setMessage(`Đã lưu ${saved} mục mới dưới dạng nháp. Giáo viên cần xem lại và duyệt riêng.`)
    } catch (cause) {
      setError(`${cause instanceof Error ? cause.message : 'Chưa lưu được.'} Nếu quá trình dừng giữa chừng, tải lại tệp để xem mục đã lưu và tiếp tục.`)
    } finally { setBusy(false) }
  }

  return <section className="v2-panel"><h2>Nhập gói JSON vào bản nháp</h2>
    <p>Chọn gói học liệu nguyên bản đã kiểm chứng. Hệ thống chỉ lưu bản nháp; giáo viên xem lại và duyệt từng mục sau.</p>
    <label>File JSON (tối đa 1 MB)<input type="file" accept=".json,application/json" onChange={(event) => { void choose(event) }} /></label>
    {error && <p role="alert" className="v2-message v2-message-error">{error}</p>}
    {message && <p role="status" className="v2-message">{message}</p>}
    {preview && <div className="admin-learning-preview"><h3>Xem trước: {preview.pkg.title}</h3>
      <p>Mã gói {preview.pkg.id}, phiên bản {preview.pkg.version}, chuyên đề {preview.pkg.topic}. Kiểm chứng độc lập: {preview.pkg.verification.status}. Chưa duyệt.</p>
      <p>Nguồn: {sourceNote(preview.pkg)}</p>
      <ul><li>Bài giảng: {preview.lessonId ? 'đã có' : '1 mới'}</li>
        <li>Flashcard: {preview.cardsNew}/{preview.pkg.flashcards.length} mới</li>
        <li>Trắc nghiệm: {preview.questionsNew}/{preview.pkg.quiz.length} câu mới; bộ câu {preview.quizNew ? 'mới' : 'đã có'}</li>
        <li>Tự luận: {preview.exercisesNew}/{preview.pkg.exercises.length} bài mới</li></ul>
      {preview.warnings.length > 0 && <><h4>Phát hiện trùng</h4><ul>{preview.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
        <label><input type="checkbox" checked={allowSkip} onChange={(event) => setAllowSkip(event.target.checked)} /> Tôi đã xem và đồng ý bỏ qua mục trùng.</label></>}
      <h4>Bài giảng</h4><LessonBody body={lessonBodyOf(preview.pkg)} />
      <details><summary>Xem trước câu hỏi và đáp án (chỉ Admin)</summary>
        <ol>{preview.pkg.quiz.map((item) => <li key={item.id}><strong>{item.id} · {item.stem}</strong>
          <p>Đúng: {item.options[item.correct]}. {item.solution}</p></li>)}</ol></details>
      <button type="button" className="admin-primary" disabled={busy || (preview.warnings.length > 0 && !allowSkip)} onClick={() => { void save() }}>
        {busy ? 'Đang lưu bản nháp...' : 'Lưu các mục mới dưới dạng nháp'}</button></div>}
  </section>
}
