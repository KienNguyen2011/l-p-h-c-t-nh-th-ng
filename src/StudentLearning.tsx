import { useCallback, useEffect, useMemo, useState } from 'react'
import { BookOpen, CircleCheck, RotateCcw } from 'lucide-react'
import { learningPlanByMinutes } from './config/learning-plan.config'
import { LessonBody, MathText } from './components/MathText'
import {
  getLearningCatalog, getMistakeReview, getQuizQuestions, getQuizReview,
  reviewFlashcard, startLearningQuiz, submitLearningQuiz,
  type LearningQuestion, type MistakeReview, type QuizResult, type QuizReview,
} from './lib/learning-api'
import type { StudentBundle } from './lib/student-api'
import './student-learning.css'

type Catalog = Awaited<ReturnType<typeof getLearningCatalog>>
type LearningTab = 'lessons' | 'flashcards' | 'quizzes' | 'mistakes'

function dateLabel(value: string | null) {
  if (!value) return 'Chưa có lịch'
  return new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(value))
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
  const topicQuizzes = catalog?.quizzes.filter((quiz) => quiz.topic_id === selectedTopic?.id) ?? []
  const assignedQuizIds = new Set(catalog?.assignments.map((assignment) => assignment.quiz_id) ?? [])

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

  if (!catalog) return <section className="student-panel"><h2>Góc học tập</h2><p>{error || 'Đang tải bài học đã duyệt...'}</p></section>

  return <>
    <div className="student-page-heading"><span className="student-kicker">GÓC HỌC TẬP K12</span>
      <h1>Học từng chút một, em nhé</h1>
      <p>Bài học và câu hỏi ở đây đã được anh duyệt. Em có thể học thêm ngoài thời lượng gợi ý.</p>
    </div>
    <section className="student-panel"><h2>Khung {minutes} phút hôm nay</h2>
      <div className="student-plan"><div className="student-stat"><span>Lý thuyết</span><strong>{plan.theory} phút</strong></div><div className="student-stat"><span>Trắc nghiệm</span><strong>{plan.quiz} phút</strong></div><div className="student-stat"><span>Bài tập</span><strong>{plan.exercise} phút</strong></div><div className="student-stat"><span>Tổng kết</span><strong>{plan.review} phút</strong></div></div>
      <p>Đây là gợi ý, không phải đồng hồ bắt buộc. Thời gian mở trang không được tính là giờ học.</p>
    </section>
    {error && <div className="student-notice student-notice-error" role="alert">{error}</div>}
    {notice && <div className="student-notice" role="status">{notice}</div>}
    {!catalog.topics.length ? <section className="student-panel student-coming-soon"><BookOpen size={36} /><h2>Chưa có bài được duyệt</h2><p>Anh đang kiểm chứng học liệu. Khi bài đầu tiên được duyệt, nó sẽ xuất hiện ở đây.</p></section> : <>
      <div className="learning-tabs" role="tablist" aria-label="Góc học tập">
        {([['lessons', 'Bài học'], ['flashcards', 'Flashcard'], ['quizzes', 'Luyện tập'], ['mistakes', 'Lỗi sai']] as const).map(([id, label]) =>
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setError(''); setNotice('') }}>{label}</button>)}
      </div>
      {tab !== 'mistakes' && <div className="learning-topic-picker" aria-label="Chuyên đề">{catalog.topics.map((topic) =>
        <button type="button" key={topic.id} aria-pressed={selectedTopic?.id === topic.id}
          onClick={() => { setTopicId(topic.id); setLessonId(''); setCardId(''); setCardFlipped(false); setQuizId(''); setAttemptId(''); setResult(null) }}>
          <strong>{topic.code}</strong> {topic.title}</button>)}</div>}

      {tab === 'lessons' && <div className="student-grid"><section className="student-panel">
        <h2>{selectedTopic?.title}</h2><p>{selectedTopic?.summary}</p>
        {topicLessons.length ? <ul className="learning-item-list">{topicLessons.map((lesson) =>
          <li key={lesson.id}><button type="button" aria-current={selectedLesson?.id === lesson.id ? 'true' : undefined}
            onClick={() => setLessonId(lesson.id)}>{lesson.title}<small>{lesson.estimated_minutes} phút · Bài học</small></button></li>)}</ul>
          : <p>Chuyên đề này chưa có bài học được duyệt.</p>}
      </section><section className="student-panel">{selectedLesson ? <>
        <span className="student-kicker">BÀI HỌC</span><h2>{selectedLesson.title}</h2><p>{selectedLesson.summary}</p>
        <LessonBody body={selectedLesson.body} />
        {lessonCards.length > 0 && <button className="learning-primary" type="button" onClick={() => setTab('flashcards')}>Ôn bằng flashcard →</button>}
      </> : <p>Chọn bài học để bắt đầu nhé.</p>}</section></div>}

      {tab === 'flashcards' && <div className="student-grid"><section className="student-panel"><h2>Chọn bài học</h2>
        {topicLessons.length ? <ul className="learning-item-list">{topicLessons.map((lesson) => <li key={lesson.id}>
          <button type="button" aria-current={selectedLesson?.id === lesson.id ? 'true' : undefined}
            onClick={() => { setLessonId(lesson.id); setCardId(''); setCardFlipped(false) }}>{lesson.title}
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

      {tab === 'quizzes' && <div className="student-panel"><h2>Luyện tập {selectedTopic?.title}</h2>
        {!attemptId ? <>{catalog.assignments.filter((assignment) => topicQuizzes.some((quiz) => quiz.id === assignment.quiz_id)).length > 0 &&
          <p>Phần được anh giao có dấu “Anh giao”. Em vẫn có thể luyện thêm bài khác.</p>}
          {topicQuizzes.length ? <ul className="learning-item-list">{topicQuizzes.map((quiz) => {
            const last = catalog.attempts.find((attempt) => attempt.quiz_id === quiz.id && attempt.status === 'submitted')
            return <li key={quiz.id}><button type="button" disabled={busy} onClick={() => void beginQuiz(quiz.id)}>
              <span>{quiz.title} {assignedQuizIds.has(quiz.id) && <b>· Anh giao</b>}</span>
              <small>{quiz.recommended_minutes} phút dự kiến{last ? ` · Lần gần nhất ${last.score}/10` : ''}</small>
            </button></li>
          })}</ul> : <p>Chuyên đề này chưa có bài luyện tập đã duyệt.</p>}
        </> : <><button type="button" className="learning-back" onClick={() => { setAttemptId(''); setQuizId(''); setQuestions([]); setResult(null); setReview([]) }}>← Danh sách bài luyện tập</button>
          <h3>{catalog.quizzes.find((quiz) => quiz.id === quizId)?.title}</h3>
          {result ? <><div className="learning-score" role="status"><CircleCheck size={24} /> Em đạt {result.score}/10 · {result.correct}/{result.total} câu đúng</div>
            <p>Đáp án và lời giải chỉ hiện sau khi em đã nộp toàn bộ bài.</p>
            {review.map((item, index) => <QuestionReview key={item.question_id} item={item} number={index + 1} />)}
            <button className="learning-primary" type="button" disabled={busy} onClick={() => void beginQuiz(quizId)}><RotateCcw size={16} /> Luyện lại bài này</button>
          </> : <><p>Chọn một đáp án cho mỗi câu. Em có thể bỏ qua câu khó rồi nộp bài.</p>
            {questions.map((question, index) => <fieldset className="learning-question" key={question.id}>
              <legend>Câu {index + 1} · {question.difficulty}</legend><p><MathText text={question.stem} /></p>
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
