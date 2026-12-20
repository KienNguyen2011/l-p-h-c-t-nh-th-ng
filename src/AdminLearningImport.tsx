import { useEffect, useState, type ChangeEvent } from 'react'
import { LessonBody, MathText } from './components/MathText'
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
type SavedPackage = { id: string; package_key: string; version: number; status: 'draft' | 'published'; lesson_body: string; preview_payload: DraftPackage }

const same = (a: unknown, b: unknown) => String(a ?? '').trim().toLocaleLowerCase('vi') === String(b ?? '').trim().toLocaleLowerCase('vi')
const topicTitles: Record<string, string> = {
  N0: 'Kiến thức nền tảng', A1: 'Phương trình và hệ phương trình',
  A2: 'Bất đẳng thức và bất phương trình', A3: 'Căn bậc hai và căn thức',
  A4: 'Rút gọn biểu thức', A5: 'Hàm số và đồ thị',
  A6: 'Phương trình bậc hai', A7: 'Hệ thức Viète',
  S1: 'Thống kê', S2: 'Xác suất',
}
function topicTitleOf(pkg: DraftPackage) { return topicTitles[pkg.topic] ?? pkg.title }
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
function questionExplanation(question: DraftPackage['quiz'][number]) {
  return question.errorPatterns.length ? `${question.solution}\nLỗi thường gặp: ${question.errorPatterns.join('; ')}` : question.solution
}

export default function AdminLearningImport({ onSaved }: { onSaved: () => Promise<void> }) {
  const [preview, setPreview] = useState<Preview | null>(null)
  const [busy, setBusy] = useState(false)
  const [savedPackages, setSavedPackages] = useState<SavedPackage[]>([])
  const [savedPackageId, setSavedPackageId] = useState('')
  const [reviewConfirmed, setReviewConfirmed] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function loadPackages() {
    const { data, error: loadError } = await requireSupabase().from('learning_draft_packages')
      .select('id,package_key,version,status,lesson_body,preview_payload').order('created_at', { ascending: false })
    if (loadError) throw loadError
    setSavedPackages((data ?? []) as SavedPackage[])
  }
  useEffect(() => { void loadPackages().catch(() => setError('Chưa tải được danh sách gói đã nhập.')) }, [])

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    setPreview(null); setSavedPackageId(''); setReviewConfirmed(false); setError(''); setMessage('')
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
      if (current.warnings.length) { setPreview(current); throw new Error('Gói có mục trùng, không thể duyệt trọn gói an toàn. Hãy tạo bản nháp mới với tên bài và câu hỏi khác.') }
      const pkg = current.pkg
      const { data: duplicate, error: duplicateError } = await client.from('learning_draft_packages')
        .select('id').eq('package_key', pkg.id).eq('version', pkg.version).maybeSingle()
      if (duplicateError) throw duplicateError
      if (duplicate) throw new Error('Phiên bản gói này đã được nhập. Hãy chọn gói trong danh sách để duyệt.')
      const priorQuiz = current.existing.quizzes.find((item) => item.topic_id === current.topicId && same(item.title, pkg.title))
      if (priorQuiz?.status === 'published' && pkg.quiz.some((question) => {
        const priorQuestion = current.existing.questions.find((item) => item.topic_id === current.topicId && same(item.stem, question.stem))
        return !priorQuestion || !current.existing.quizItems.some((item) => item.quiz_id === priorQuiz.id && item.question_id === priorQuestion.id)
      })) throw new Error('Bài luyện cùng tên đã xuất bản; hãy tạo gói mới để không sửa bài đã giao.')
      let topicId = current.topicId
      if (!topicId) {
        const row = inserted(await client.from('learning_topics').insert({ code: pkg.topic, title: topicTitleOf(pkg),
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
              correct_index: question.correct, explanation: questionExplanation(question), source_note: sourceNote(pkg) }))
          questionIds.push(prior.id); continue
        }
        const row = inserted(await client.from('learning_questions').insert({ topic_id: topicId, lesson_id: lessonId,
          stem: question.stem, options: question.options, question_type: 'multiple_choice', difficulty: question.difficulty,
          tags: [question.kind, `${pkg.id}/v${pkg.version}/${question.id}`],
          estimated_seconds: question.estimatedMinutes ? question.estimatedMinutes * 60 : 90 }).select('id').single())
        checked(await client.from('learning_question_keys').insert({ question_id: row.id,
          correct_index: question.correct, explanation: questionExplanation(question), source_note: sourceNote(pkg) }))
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
      let quizId: string | null = null
      if (questionIds.length) {
        const minutes = pkg.practicePlans?.find((item) => item.minutes === 15)?.minutes ?? 10
        quizId = String(priorQuiz?.id ?? inserted(await client.from('learning_quizzes').insert({ topic_id: topicId,
          title: pkg.title, recommended_minutes: minutes }).select('id').single()).id
        )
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
      const imported = await readExisting()
      const cardIds = pkg.flashcards.map((card) => imported.cards.find((item) => item.lesson_id === lessonId && same(item.front, card.front))?.id)
      const exerciseIds = pkg.exercises.map((exercise) => imported.exercises.find((item) => item.lesson_id === lessonId && same(item.problem, exercise.problem))?.id)
      if (cardIds.some((id) => !id) || exerciseIds.some((id) => !id)) throw new Error('Chưa tìm đủ mục đã nhập để tạo manifest.')
      const orderedQuestionIds = quizId ? imported.quizItems.filter((item) => item.quiz_id === quizId)
        .sort((a, b) => a.position - b.position).map((item) => item.question_id) : []
      if (orderedQuestionIds.length !== questionIds.length || questionIds.some((id) => !orderedQuestionIds.includes(id)))
        throw new Error('Bộ câu hỏi trong bài luyện khác gói JSON. Không tạo manifest.')
      const manifest = inserted(await client.from('learning_draft_packages').insert({
        package_key: pkg.id, version: pkg.version, topic_id: topicId, lesson_id: lessonId, quiz_id: quizId,
        card_ids: cardIds, question_ids: orderedQuestionIds, exercise_ids: exerciseIds,
        lesson_body: lessonBodyOf(pkg), preview_payload: pkg,
      }).select('id').single())
      await onSaved(); await loadPackages()
      setSavedPackageId(manifest.id); setReviewConfirmed(false)
      setPreview(previewOf(pkg, imported))
      setMessage(`Đã lưu ${saved} mục mới dưới dạng nháp và tạo gói chờ duyệt. Giáo viên cần xem lại toàn bộ trước khi xuất bản.`)
    } catch (cause) {
      setError(`${cause instanceof Error ? cause.message : 'Chưa lưu được.'} Nếu dừng giữa chừng trước khi tạo manifest, các mục vẫn là nháp. Admin cần kiểm tra và xử lý bản nháp dở trước khi nhập gói mới; hệ thống không tự nối tiếp.`)
    } finally { setBusy(false) }
  }

  async function openSaved(item: SavedPackage) {
    setBusy(true); setError(''); setMessage(''); setReviewConfirmed(false)
    try {
      const pkg = parseDraftPackage(JSON.stringify(item.preview_payload))
      if (item.lesson_body !== lessonBodyOf(pkg)) throw new Error('Bài giảng đã lưu không khớp gói xem trước. Không thể duyệt.')
      setPreview(previewOf(pkg, await readExisting()))
      setSavedPackageId(item.id)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa mở được gói.') }
    finally { setBusy(false) }
  }

  async function approve() {
    if (!savedPackageId || !reviewConfirmed || busy) return
    setBusy(true); setError(''); setMessage('')
    try {
      checked(await requireSupabase().rpc('admin_publish_learning_package', { p_package_id: savedPackageId }))
      await onSaved(); await loadPackages()
      setReviewConfirmed(false)
      setMessage('Đã duyệt và xuất bản trọn gói. Toàn bộ mục được ghi cùng một giao dịch.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa duyệt được gói. Không có mục nào được xuất bản từ lần thử này.') }
    finally { setBusy(false) }
  }

  return <section className="v2-panel"><h2>Nhập gói JSON vào bản nháp</h2>
    <p>Chọn gói học liệu nguyên bản đã kiểm chứng. Lưu vào bản nháp, xem toàn bộ nội dung rồi xác nhận duyệt cả gói.</p>
    <label>File JSON (tối đa 1 MB)<input type="file" accept=".json,application/json" onChange={(event) => { void choose(event) }} /></label>
    {savedPackages.length > 0 && <div><h3>Gói đã nhập</h3><ul>{savedPackages.map((item) => <li key={item.id}>
      <button type="button" disabled={busy} onClick={() => { void openSaved(item) }}>
        {item.package_key} · v{item.version} · {item.status === 'draft' ? 'Chờ duyệt' : 'Đã xuất bản'}
      </button></li>)}</ul></div>}
    {error && <p role="alert" className="v2-message v2-message-error">{error}</p>}
    {message && <p role="status" className="v2-message">{message}</p>}
    {preview && <div className="admin-learning-preview"><h3>Xem trước: {preview.pkg.title}</h3>
      <p>Mã gói {preview.pkg.id}, phiên bản {preview.pkg.version}, chuyên đề {preview.pkg.topic} · {String(preview.existing.topics.find((item) => item.id === preview.topicId)?.title ?? topicTitleOf(preview.pkg))}. Kiểm chứng độc lập: {preview.pkg.verification.status}. {savedPackages.find((item) => item.id === savedPackageId)?.status === 'published' ? 'Đã xuất bản.' : 'Chưa duyệt.'}</p>
      <p>Nguồn: {sourceNote(preview.pkg)}</p>
      <ul><li>Bài giảng: {preview.lessonId ? 'đã có' : '1 mới'}</li>
        <li>Flashcard: {preview.cardsNew}/{preview.pkg.flashcards.length} mới</li>
        <li>Trắc nghiệm: {preview.questionsNew}/{preview.pkg.quiz.length} câu mới; bộ câu {preview.quizNew ? 'mới' : 'đã có'}</li>
        <li>Tự luận: {preview.exercisesNew}/{preview.pkg.exercises.length} bài mới</li></ul>
      {!savedPackageId && preview.warnings.length > 0 && <><h4>Phát hiện trùng, không thể nhập gói</h4><ul>{preview.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></>}
      <h4>Bài giảng</h4><LessonBody body={lessonBodyOf(preview.pkg)} />
      <details><summary>Xem toàn bộ flashcard ({preview.pkg.flashcards.length})</summary><ol>
        {preview.pkg.flashcards.map((item, index) => <li key={index}><strong><MathText text={item.front} /></strong><p><MathText text={item.back} /></p></li>)}
      </ol></details>
      <details><summary>Xem toàn bộ câu hỏi, lựa chọn và lời giải ({preview.pkg.quiz.length}, chỉ Admin)</summary><ol>
        {preview.pkg.quiz.map((item) => <li key={item.id}><strong>{item.id} · <MathText text={item.stem} /></strong>
          <p>Dạng {item.kind}; mức {item.difficulty}.</p><ol type="A">{item.options.map((option, index) =>
            <li key={index}><MathText text={option} />{index === item.correct ? ' ✓' : ''}</li>)}</ol><p><MathText text={questionExplanation(item)} /></p>
          {item.estimatedMinutes && <p>Thời gian dự kiến: {item.estimatedMinutes} phút.</p>}</li>)}
      </ol></details>
      <details><summary>Xem toàn bộ bài tự luận và lời giải ({preview.pkg.exercises.length}, chỉ Admin)</summary><ol>
        {preview.pkg.exercises.map((item) => <li key={item.id}><strong>{item.id} · <MathText text={item.problem} /></strong>
          <p>Dạng {item.kind}; mức {item.difficulty}.</p><ol>{item.steps.map((step, index) => <li key={index}><MathText text={step} /></li>)}</ol>
          <p>Đáp số: <MathText text={item.answer} /></p></li>)}
      </ol></details>
      {preview.pkg.practicePlans?.length ? <details><summary>Gợi ý học 10/15/20 phút</summary><ul>
        {preview.pkg.practicePlans.map((plan) => <li key={plan.minutes}>{plan.minutes} phút: {plan.sequence}</li>)}
      </ul></details> : null}
      {savedPackageId ? <div className="admin-learning-approval">
        <label><input type="checkbox" checked={reviewConfirmed} disabled={busy || savedPackages.find((item) => item.id === savedPackageId)?.status === 'published'}
          onChange={(event) => setReviewConfirmed(event.target.checked)} /> Tôi đã đọc và kiểm tra lại bài giảng, từng câu hỏi, đáp án, lời giải và nguồn tham khảo của cả gói.</label>
        <button type="button" className="admin-primary" disabled={busy || !reviewConfirmed || savedPackages.find((item) => item.id === savedPackageId)?.status !== 'draft'}
          onClick={() => { void approve() }}>Duyệt và xuất bản trọn gói</button>
      </div> : <button type="button" className="admin-primary" disabled={busy || preview.warnings.length > 0} onClick={() => { void save() }}>
        {busy ? 'Đang lưu bản nháp...' : 'Lưu các mục mới dưới dạng nháp'}</button>}</div>}
  </section>
}
