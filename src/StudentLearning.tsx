import { useCallback, useEffect, useMemo, useState } from 'react'
import { BookOpen, CircleCheck, RotateCcw } from 'lucide-react'
import { learningPlanByMinutes } from './config/learning-plan.config'
import { LessonBody, MathText } from './components/MathText'
import {
  exerciseResponseLabels, getExerciseReview, getLearningCatalog, getMistakeReview, getQuizQuestions, getQuizReview,
  quizKindLabels, reviewFlashcard, setLessonProgress, startLearningQuiz, submitLearningExercise, submitLearningQuiz,
  type ExerciseReview, type LearningQuestion, type LessonProgress, type MistakeReview, type QuizResult, type QuizReview,
} from './lib/learning-api'
import type { StudentBundle } from './lib/student-api'
import './student-learning.css'

type Catalog = Awaited<ReturnType<typeof getLearningCatalog>>
type LearningTab = 'lessons' | 'flashcards' | 'exercises' | 'quizzes' | 'mistakes'

function dateLabel(value: string | null) {
  if (!value) return 'Chưa có lịch'
  return new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(value))
}

const lessonStatusLabel: Record<LessonProgress['status'], string> = {
  in_progress: 'Đang học', completed: 'Đã hoàn thành', review: 'Cần ôn lại',
}

function QuestionReview({ item, number }: { item: QuizReview; number: number }) {
  return <article className="learning-question learning-question-result">
    <h3>Câu {number} · {item.is_correct ? 'Đúng rồi!' : 'Cần ôn lại'}</h3>
    <p><MathText text={item.stem} /></p>
    <p>Em chọn: {item.selected_index === null ? 'Chưa chọn' : <MathText text={item.options[item.selected_index]} />}</p>
    <p>Đáp án: <strong><MathText text={item.options[item.correct_index]} /></strong></p>
    <div className="learning-explanation"><MathText text={item.explanation} /></div>
  </article>
}

export default function StudentLearning({ bundle }: { bundle: StudentBundle }) {
  const profileId = bundle.profile.id
  const minutes = bundle.goal?.target_minutes ?? bundle.profile.baseline_daily_minutes
  const plan = learningPlanByMinutes[minutes]
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [tab, setTab] = useState<LearningTab>('lessons')
  const [topicId, setTopicId] = useState('')
  const [lessonId, setLessonId] = useState('')
  const [cardId, setCardId] = useState('')
  const [cardFlipped, setCardFlipped] = useState(false)
  const [exerciseId, setExerciseId] = useState('')
  const [exerciseAnswer, setExerciseAnswer] = useState('')
  const [exerciseRequestId, setExerciseRequestId] = useState(() => crypto.randomUUID())
  const [exerciseReview, setExerciseReview] = useState<ExerciseReview | null>(null)
  const [quizId, setQuizId] = useState('')
  const [attemptId, setAttemptId] = useState('')
  const [questions, setQuestions] = useState<LearningQuestion[]>([])
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [result, setResult] = useState<QuizResult | null>(null)
  const [review, setReview] = useState<QuizReview[]>([])
  const [mistake, setMistake] = useState<{ id: string; data: MistakeReview } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const reload = useCallback(async () => setCatalog(await getLearningCatalog(profileId)), [profileId])
  useEffect(() => { void reload().catch(() => setError('Chưa tải được kho học tập. Em thử tải lại trang nhé.')) }, [reload])

  const selectedTopic = catalog?.topics.find((topic) => topic.id === topicId) ?? catalog?.topics[0]
  const topicLessons = useMemo(() => catalog?.lessons.filter((lesson) => lesson.topic_id === selectedTopic?.id) ?? [], [catalog, selectedTopic?.id])
  const selectedLesson = topicLessons.find((lesson) => lesson.id === lessonId) ?? topicLessons[0]
  const lessonCards = catalog?.cards.filter((card) => card.lesson_id === selectedLesson?.id) ?? []
  const selectedCard = lessonCards.find((card) => card.id === cardId) ?? lessonCards[0]
  const lessonExercises = catalog?.exercises.filter((exercise) => exercise.lesson_id === selectedLesson?.id) ?? []
  const selectedExercise = lessonExercises.find((exercise) => exercise.id === exerciseId) ?? lessonExercises[0]
  const topicQuizzes = catalog?.quizzes.filter((quiz) => quiz.topic_id === selectedTopic?.id) ?? []
  const assignedQuizIds = new Set(catalog?.assignments.map((assignment) => assignment.quiz_id) ?? [])
  const currentLessonProgress = catalog?.lessonProgress.find((item) => item.lesson_id === selectedLesson?.id)
  const resumeProgress = catalog?.lessonProgress
    .filter((item) => item.status === 'in_progress' || item.status === 'review')
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .find((item) => catalog.lessons.some((lesson) => lesson.id === item.lesson_id))

  async function markLesson(nextLessonId: string, status: LessonProgress['status']) {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      await setLessonProgress(nextLessonId, status)
      await reload()
      setNotice(status === 'completed' ? 'Đã ghi nhận em học xong bài này. Đây chưa phải điểm kiểm tra.'
        : status === 'review' ? 'Đã lưu bài cần ôn lại.' : 'Đã lưu bài em bắt đầu học.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa lưu được tiến độ bài học.') }
    finally { setBusy(false) }
  }

  async function beginQuiz(nextQuizId: string) {
    setBusy(true); setError(''); setNotice('')
    try {
      const nextQuestions = await getQuizQuestions(nextQuizId)
      const nextAttemptId = await startLearningQuiz(nextQuizId)
      setQuizId(nextQuizId); setAttemptId(nextAttemptId); setQuestions(nextQuestions)
      setAnswers({}); setResult(null); setReview([])
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa mở được bài luyện tập.') }
    finally { setBusy(false) }
  }

  async function submitQuiz() {
    if (!attemptId || busy) return
    setBusy(true); setError('')
    try {
      const submitted = await submitLearningQuiz(attemptId, answers)
      setResult(submitted)
      setReview(await getQuizReview(attemptId))
      await reload()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa nộp được bài. Em thử lại nhé.') }
    finally { setBusy(false) }
  }

  async function markCard(level: 'again' | 'review' | 'remembered') {
    if (!selectedCard || busy) return
    setBusy(true); setError('')
    try {
      await reviewFlashcard(selectedCard.id, level)
      await reload()
      setNotice('Anh đã lưu mức em tự đánh giá. Kết quả này chưa phải điểm kiểm tra nhé.')
      const index = lessonCards.findIndex((card) => card.id === selectedCard.id)
      setCardId(lessonCards[index + 1]?.id ?? selectedCard.id)
      setCardFlipped(false)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa lưu được flashcard.') }
    finally { setBusy(false) }
  }

  async function openMistake(questionId: string) {
    setBusy(true); setError('')
    try {
      const data = await getMistakeReview(questionId)
      if (!data) throw new Error('Chưa có lỗi sai đã nộp cho câu này.')
      setMistake({ id: questionId, data })
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa tải được lời giải.') }
    finally { setBusy(false) }
  }

  async function submitExercise() {
    if (!selectedExercise || !exerciseAnswer.trim() || busy) return
    setBusy(true); setError('')
    try {
      const id = await submitLearningExercise(selectedExercise.id, exerciseAnswer, exerciseRequestId)
      const reviewed = await getExerciseReview(id)
      if (!reviewed) throw new Error('Bài đã nộp nhưng chưa tải được lời giải. Em mở lại bài đã nộp nhé.')
      setExerciseReview(reviewed)
      setExerciseAnswer(''); setExerciseRequestId(crypto.randomUUID())
      await reload()
      setNotice('Đã lưu bài làm. Giáo viên sẽ chấm và nhận xét khi có thời gian nhé.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa nộp được bài tập.') }
    finally { setBusy(false) }
  }

  async function openExerciseSubmission(submissionId: string) {
    setBusy(true); setError('')
    try { setExerciseReview(await getExerciseReview(submissionId)) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa tải được bài đã nộp.') }
    finally { setBusy(false) }
  }

  if (!catalog) return <section className="student-panel"><h2>Góc học tập</h2><p>{error || 'Đang tải bài học đã duyệt...'}</p></section>

  return <>
    <div className="student-page-heading"><span className="student-kicker">GÓC HỌC TẬP K12</span>
      <h1>Vào học giữ chuỗi</h1>
      <p>Nếu có nội dung hay câu hỏi nào bị sai thì báo lại lên anh, ngoài ra em có thể học thêm ngoài thời lượng gợi ý</p>
    </div>
    <section className="student-panel"><h2>Khung {minutes} phút hôm nay</h2>
      <div className="student-plan"><div className="student-stat"><span>Lý thuyết</span><strong>{plan.theory} phút</strong></div><div className="student-stat"><span>Trắc nghiệm</span><strong>{plan.quiz} phút</strong></div><div className="student-stat"><span>Bài tập</span><strong>{plan.exercise} phút</strong></div><div className="student-stat"><span>Tổng kết</span><strong>{plan.review} phút</strong></div></div>
      <p>Đây là gợi ý, không phải đồng hồ bắt buộc. Thời gian mở trang không được tính là giờ học.</p>
    </section>
    {resumeProgress && (() => {
      const lesson = catalog.lessons.find((item) => item.id === resumeProgress.lesson_id)
      if (!lesson) return null
      return <section className="student-panel"><h2>{resumeProgress.status === 'review' ? 'Ôn lại bài đã đánh dấu' : 'Tiếp tục bài đang học'}</h2>
        <button className="learning-primary" type="button" onClick={() => {
          setTab('lessons'); setTopicId(lesson.topic_id); setLessonId(lesson.id)
          requestAnimationFrame(() => document.getElementById('learning-lessons')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
        }}>
          {lesson.title} · {lessonStatusLabel[resumeProgress.status]} →</button></section>
    })()}
    {catalog.assignments.some((assignment) => catalog.quizzes.some((quiz) => quiz.id === assignment.quiz_id)) &&
      <section className="student-panel"><h2>Bài anh giao</h2><ul className="learning-item-list">
        {catalog.assignments.map((assignment) => {
          const quiz = catalog.quizzes.find((item) => item.id === assignment.quiz_id)
          if (!quiz) return null
          const completed = catalog.attempts.some((attempt) => attempt.quiz_id === quiz.id && attempt.status === 'submitted')
          return <li key={assignment.id}><button type="button" disabled={busy} onClick={() => { setTab('quizzes'); setTopicId(quiz.topic_id); void beginQuiz(quiz.id) }}>
            {quiz.title}<small>{quiz.recommended_minutes} phút gợi ý · {completed ? 'Đã nộp, có thể luyện lại' : 'Chưa nộp'}
              {assignment.due_at ? ` · Hạn gợi ý ${dateLabel(assignment.due_at)}` : ''}</small>
            {assignment.teacher_note && <small>Lời anh: {assignment.teacher_note}</small>}</button></li>
        })}</ul></section>}
    {error && <div className="student-notice student-notice-error" role="alert">{error}</div>}
    {notice && <div className="student-notice" role="status">{notice}</div>}
    {!catalog.topics.length ? <section className="student-panel student-coming-soon"><BookOpen size={36} /><h2>Chưa có bài được duyệt</h2><p>Anh đang kiểm chứng học liệu. Khi bài đầu tiên được duyệt, nó sẽ xuất hiện ở đây.</p></section> : <>
      <div className="learning-tabs" role="tablist" aria-label="Góc học tập">
        {([['lessons', 'Bài học'], ['flashcards', 'Flashcard'], ['exercises', 'Bài tập'], ['quizzes', 'Trắc nghiệm'], ['mistakes', 'Lỗi sai']] as const).map(([id, label]) =>
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setError(''); setNotice('') }}>{label}</button>)}
      </div>
      {tab !== 'mistakes' && <div className="learning-topic-picker" aria-label="Chuyên đề">{catalog.topics.map((topic) =>
        <button type="button" key={topic.id} aria-pressed={selectedTopic?.id === topic.id}
          onClick={() => { setTopicId(topic.id); setLessonId(''); setCardId(''); setCardFlipped(false); setExerciseId(''); setExerciseReview(null); setQuizId(''); setAttemptId(''); setResult(null) }}>
          <strong>{topic.code}</strong> {topic.title}</button>)}</div>}

      {tab === 'lessons' && <div className="student-grid" id="learning-lessons"><section className="student-panel">
        <h2>{selectedTopic?.title}</h2><p>{selectedTopic?.summary}</p>
        {topicLessons.length ? <ul className="learning-item-list">{topicLessons.map((lesson) =>
          <li key={lesson.id}><button type="button" aria-current={selectedLesson?.id === lesson.id ? 'true' : undefined}
            onClick={() => { setLessonId(lesson.id); setExerciseId(''); setExerciseReview(null) }}>{lesson.title}<small>{lesson.estimated_minutes} phút · {(() => {
              const progress = catalog.lessonProgress.find((item) => item.lesson_id === lesson.id)
              return progress ? lessonStatusLabel[progress.status] : 'Chưa học'
            })()}</small></button></li>)}</ul>
          : <p>Chuyên đề này chưa có bài học được duyệt.</p>}
      </section><section className="student-panel">{selectedLesson ? <>
        <span className="student-kicker">BÀI HỌC</span><h2>{selectedLesson.title}</h2><p>{selectedLesson.summary}</p>
        <p className="learning-lesson-status">Trạng thái: {currentLessonProgress ? lessonStatusLabel[currentLessonProgress.status] : 'Chưa học'}. Em tự đánh dấu sau khi học; đây không phải điểm.</p>
        <LessonBody body={selectedLesson.body} />
        <div className="learning-lesson-actions">
          {currentLessonProgress?.status !== 'in_progress' && <button type="button" disabled={busy} onClick={() => void markLesson(selectedLesson.id, 'in_progress')}>{currentLessonProgress ? 'Học lại' : 'Bắt đầu học'}</button>}
          {currentLessonProgress && currentLessonProgress.status !== 'completed' && <button type="button" disabled={busy} onClick={() => void markLesson(selectedLesson.id, 'completed')}>Đánh dấu đã học</button>}
          {currentLessonProgress && currentLessonProgress.status !== 'review' && <button type="button" disabled={busy} onClick={() => void markLesson(selectedLesson.id, 'review')}>Cần ôn lại</button>}
        </div>
        {lessonCards.length > 0 && <button className="learning-primary" type="button" onClick={() => setTab('flashcards')}>Ôn bằng flashcard →</button>}
        {lessonExercises.length > 0 && <button className="learning-primary" type="button" onClick={() => setTab('exercises')}>Làm bài tập →</button>}
      </> : <p>Chọn bài học để bắt đầu nhé.</p>}</section></div>}

      {tab === 'flashcards' && <div className="student-grid"><section className="student-panel"><h2>Chọn bài học</h2>
        {topicLessons.length ? <ul className="learning-item-list">{topicLessons.map((lesson) => <li key={lesson.id}>
          <button type="button" aria-current={selectedLesson?.id === lesson.id ? 'true' : undefined}
            onClick={() => { setLessonId(lesson.id); setCardId(''); setCardFlipped(false); setExerciseId(''); setExerciseReview(null) }}>{lesson.title}
            <small>{catalog.cards.filter((card) => card.lesson_id === lesson.id).length} thẻ</small></button></li>)}</ul>
          : <p>Chưa có bài học.</p>}
      </section><section className="student-panel"><h2>Flashcard</h2>{selectedCard ? <>
        <p>Thẻ {lessonCards.findIndex((card) => card.id === selectedCard.id) + 1}/{lessonCards.length}. Nghĩ thử trước khi lật nhé.</p>
        <button type="button" className="learning-card" onClick={() => setCardFlipped((value) => !value)}>
          <span>{cardFlipped ? 'MẶT SAU · LỜI GIẢI' : 'MẶT TRƯỚC · CÂU HỎI'}</span>
          <strong><MathText text={cardFlipped ? selectedCard.back : selectedCard.front} /></strong>
          <small>Chạm để {cardFlipped ? 'xem câu hỏi' : 'xem đáp án'}</small>
        </button>
        {cardFlipped && <div className="learning-card-actions">
          <button disabled={busy} type="button" onClick={() => void markCard('again')}>Chưa nhớ</button>
          <button disabled={busy} type="button" onClick={() => void markCard('review')}>Cần ôn</button>
          <button disabled={busy} type="button" onClick={() => void markCard('remembered')}>Đã nhớ</button>
        </div>}
        <p className="student-footnote">Đánh dấu này chỉ lên lịch ôn lại, không tự nâng điểm năng lực.</p>
      </> : <p>Bài học này chưa có flashcard được duyệt.</p>}</section></div>}

      {tab === 'exercises' && <div className="student-grid"><section className="student-panel"><h2>Bài tập {selectedTopic?.title}</h2>
        {topicLessons.map((lesson) => <div key={lesson.id}><h3>{lesson.title}</h3><ul className="learning-item-list">
          {catalog.exercises.filter((exercise) => exercise.lesson_id === lesson.id).map((exercise) => <li key={exercise.id}>
            <button type="button" aria-current={selectedExercise?.id === exercise.id ? 'true' : undefined}
              onClick={() => { setLessonId(lesson.id); setExerciseId(exercise.id); setExerciseReview(null); setExerciseAnswer(''); setExerciseRequestId(crypto.randomUUID()) }}>
              {exercise.title}<small>Mức {exercise.difficulty} · {exerciseResponseLabels[exercise.response_type]}</small></button></li>)}</ul></div>)}
        {!catalog.exercises.some((exercise) => topicLessons.some((lesson) => lesson.id === exercise.lesson_id)) && <p>Chưa có bài tập đã duyệt.</p>}
      </section><section className="student-panel">{selectedExercise ? <><span className="student-kicker">{selectedExercise.response_type === 'short_answer' ? 'TRẢ LỜI NGẮN' : 'BÀI TẬP TỰ LUẬN'}</span>
        <h2>{selectedExercise.title}</h2><p><MathText text={selectedExercise.problem} /></p>
        <label className="learning-answer-label">{selectedExercise.response_type === 'short_answer' ? 'Câu trả lời của em' : 'Bài làm của em'}
          {selectedExercise.response_type === 'short_answer'
            ? <input type="text" maxLength={300} value={exerciseAnswer} onChange={(event) => setExerciseAnswer(event.target.value)} placeholder="Viết đáp án ngắn, kèm đơn vị nếu cần." />
            : <textarea rows={8} maxLength={5000} value={exerciseAnswer} onChange={(event) => setExerciseAnswer(event.target.value)} placeholder="Viết từng bước và kiểm tra điều kiện." />}</label>
        <p className="student-footnote">Giáo viên sẽ xem và chấm tay. Điểm chưa có ngay sau khi nộp.</p>
        <button type="button" className="learning-primary" disabled={busy || !exerciseAnswer.trim()} onClick={() => void submitExercise()}>Nộp bài và xem lời giải tham khảo</button>
        {catalog.exerciseSubmissions.some((submission) => submission.exercise_id === selectedExercise.id) && <><h3>Bài em đã nộp</h3><ul className="learning-item-list">{catalog.exerciseSubmissions.filter((submission) => submission.exercise_id === selectedExercise.id).map((submission) =>
          <li key={submission.id}><button type="button" disabled={busy} onClick={() => void openExerciseSubmission(submission.id)}>
            {dateLabel(submission.submitted_at)}<small>{submission.score === null ? 'Chờ anh chấm' : `${submission.score}/10 · Đã nhận xét`}</small></button></li>)}</ul></>}
        {exerciseReview && <article className="learning-question learning-question-result"><h3>Bài đã nộp</h3>
          <p><strong>Em làm:</strong> <MathText text={exerciseReview.answer_text} /></p>
          <div className="learning-explanation"><strong>Lời giải tham khảo:</strong> <MathText text={exerciseReview.solution} /></div>
          <p>{exerciseReview.score === null ? 'Anh chưa chấm điểm bài này.' : `Điểm: ${exerciseReview.score}/10`}</p>
          {exerciseReview.teacher_feedback && <p><strong>Nhận xét của anh:</strong> {exerciseReview.teacher_feedback}</p>}
        </article>}
      </> : <p>Chọn bài tập đã duyệt để làm nhé.</p>}</section></div>}

      {tab === 'quizzes' && <div className="student-panel"><h2>Luyện tập {selectedTopic?.title}</h2>
        {!attemptId ? <>{catalog.assignments.filter((assignment) => topicQuizzes.some((quiz) => quiz.id === assignment.quiz_id)).length > 0 &&
          <p>Phần được anh giao có dấu “Anh giao”. Em vẫn có thể luyện thêm bài khác.</p>}
          {topicQuizzes.length ? <ul className="learning-item-list">{topicQuizzes.map((quiz) => {
            const last = catalog.attempts.find((attempt) => attempt.quiz_id === quiz.id && attempt.status === 'submitted')
            return <li key={quiz.id}><button type="button" disabled={busy} onClick={() => void beginQuiz(quiz.id)}>
              <span>{quiz.title} {assignedQuizIds.has(quiz.id) && <b>· Anh giao</b>}</span>
              <small>{quizKindLabels[quiz.quiz_kind]}</small>
              <small>{quiz.recommended_minutes} phút dự kiến{last ? ` · Lần gần nhất ${last.score}/10` : ''}</small>
            </button></li>
          })}</ul> : <p>Chuyên đề này chưa có bài luyện tập đã duyệt.</p>}
        </> : <><button type="button" className="learning-back" onClick={() => { setAttemptId(''); setQuizId(''); setQuestions([]); setResult(null); setReview([]) }}>← Danh sách bài luyện tập</button>
          <h3>{catalog.quizzes.find((quiz) => quiz.id === quizId)?.title}</h3>
          <p>{quizKindLabels[catalog.quizzes.find((quiz) => quiz.id === quizId)?.quiz_kind ?? 'practice']}</p>
          {result ? <><div className="learning-score" role="status"><CircleCheck size={24} /> Em đạt {result.score}/10 · {result.correct}/{result.total} câu đúng</div>
            <p>Đáp án và lời giải chỉ hiện sau khi em đã nộp toàn bộ bài.</p>
            {review.map((item, index) => <QuestionReview key={item.question_id} item={item} number={index + 1} />)}
            <button className="learning-primary" type="button" disabled={busy} onClick={() => void beginQuiz(quizId)}><RotateCcw size={16} /> Luyện lại bài này</button>
          </> : <><p>Chọn một đáp án cho mỗi câu. Em có thể bỏ qua câu khó rồi nộp bài.</p>
            {questions.map((question, index) => <fieldset className="learning-question" key={question.id}>
              <legend>Câu {index + 1} · {question.question_type === 'true_false' ? 'Đúng/Sai' : 'Chọn đáp án'} · {question.difficulty}</legend><p><MathText text={question.stem} /></p>
              {question.options.map((option, optionIndex) => <label key={optionIndex}>
                <input type="radio" name={`question-${question.id}`} checked={answers[question.id] === optionIndex}
                  onChange={() => setAnswers((current) => ({ ...current, [question.id]: optionIndex }))} />
                <span><MathText text={option} /></span></label>)}
            </fieldset>)}
            <button className="learning-primary" type="button" disabled={busy} onClick={() => void submitQuiz()}>{busy ? 'Đang nộp...' : 'Nộp bài và xem lời giải'}</button>
          </>}
        </>}
      </div>}

      {tab === 'mistakes' && <section className="student-panel"><h2>Sổ tay lỗi sai</h2>
        <p>Câu sai vẫn được giữ lại khi em làm đúng lần sau. Em có thể xem lời giải và ôn lại theo lịch gợi ý.</p>
        {catalog.mistakes.length ? <ul className="learning-item-list">{catalog.mistakes.map((item) => <li key={item.question_id}>
          <button type="button" disabled={busy} onClick={() => void openMistake(item.question_id)}>
            <span>Câu đã sai {item.wrong_count} lần {item.improved_at && <b>· Đã cải thiện</b>}</span>
            <small>{item.next_review_at ? `Ôn từ ${dateLabel(item.next_review_at)}` : 'Đã làm đúng sau lần sai'}</small>
          </button></li>)}</ul> : <p>Chưa có câu sai nào trong bài đã nộp. Oke, tiếp tục nâng trình nào em!</p>}
        {mistake && <article className="learning-question learning-question-result"><h3>Câu cần ôn</h3>
          <p><MathText text={mistake.data.stem} /></p>
          <p>Đáp án: <strong><MathText text={mistake.data.options[mistake.data.correct_index]} /></strong></p>
          <div className="learning-explanation"><MathText text={mistake.data.explanation} /></div>
        </article>}
      </section>}
    </>}
  </>
}
