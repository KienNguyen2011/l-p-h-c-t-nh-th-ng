import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { LessonBody } from './components/MathText'
import AdminExercises from './AdminExercises'
import AdminExerciseGrading from './AdminExerciseGrading'
import AdminLearningImport from './AdminLearningImport'
import { requireSupabase } from './lib/supabase'
import { listStudentProfiles, type StudentProfileRow } from './lib/student-api'
import { quizKindLabels, type LearningFlashcard, type LearningLesson, type LearningQuestion, type LearningQuiz, type LearningTopic, type QuizKind } from './lib/learning-api'
import { parseAssessmentBlueprints, resolveAssessmentQuestions, type AssessmentBlueprint } from './lib/assessment-blueprint'
import './admin-learning.css'

type Status = 'draft' | 'published' | 'retired'
type Topic = LearningTopic & { status: Status }
type Lesson = LearningLesson & { status: Status }
type Card = LearningFlashcard & { status: Status }
type Question = LearningQuestion & { lesson_id: string | null; estimated_seconds: number; tags: string[]; status: Status }
type Key = { question_id: string; correct_index: number; explanation: string; source_note: string }
type Quiz = LearningQuiz & { status: Status }
type QuizItem = { quiz_id: string; question_id: string; position: number }
type Assignment = { id: string; profile_id: string; quiz_id: string; due_at: string | null; teacher_note: string }
type Catalog = { topics: Topic[]; lessons: Lesson[]; cards: Card[]; questions: Question[];
  keys: Key[]; quizzes: Quiz[]; quizItems: QuizItem[]; assignments: Assignment[]; profiles: StudentProfileRow[] }
type Tab = 'topics' | 'lessons' | 'cards' | 'questions' | 'quizzes' | 'exercises' | 'assignments' | 'grading' | 'import'

async function loadCatalog(): Promise<Catalog> {
  const client = requireSupabase()
  const [topics, lessons, cards, questions, keys, quizzes, quizItems, assignments, profiles] = await Promise.all([
    client.from('learning_topics').select('*').order('sort_order').order('code'),
    client.from('learning_lessons').select('*').order('sort_order'),
    client.from('learning_flashcards').select('*').order('sort_order'),
    client.from('learning_questions').select('*').order('created_at', { ascending: false }),
    client.from('learning_question_keys').select('*'),
    client.from('learning_quizzes').select('*').order('created_at', { ascending: false }),
    client.from('learning_quiz_items').select('*').order('position'),
    client.from('learning_assignments').select('*').order('created_at', { ascending: false }),
    listStudentProfiles(),
  ])
  for (const response of [topics, lessons, cards, questions, keys, quizzes, quizItems, assignments]) {
    if (response.error) throw response.error
  }
  return {
    topics: (topics.data ?? []) as Topic[], lessons: (lessons.data ?? []) as Lesson[],
    cards: (cards.data ?? []) as Card[], questions: (questions.data ?? []) as Question[],
    keys: (keys.data ?? []) as Key[], quizzes: (quizzes.data ?? []) as Quiz[],
    quizItems: (quizItems.data ?? []) as QuizItem[], assignments: (assignments.data ?? []) as Assignment[],
    profiles,
  }
}

function check(error: { message: string } | null) { if (error) throw new Error(error.message) }

export default function AdminLearning() {
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [tab, setTab] = useState<Tab>('topics')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [topicCode, setTopicCode] = useState('')
  const [topicTitle, setTopicTitle] = useState('')
  const [topicSummary, setTopicSummary] = useState('')
  const [lessonId, setLessonId] = useState('')
  const [lessonTopic, setLessonTopic] = useState('')
  const [lessonTitle, setLessonTitle] = useState('')
  const [lessonSummary, setLessonSummary] = useState('')
  const [lessonBody, setLessonBody] = useState('')
  const [lessonMinutes, setLessonMinutes] = useState(10)
  const [cardId, setCardId] = useState('')
  const [cardLesson, setCardLesson] = useState('')
  const [cardFront, setCardFront] = useState('')
  const [cardBack, setCardBack] = useState('')
  const [questionId, setQuestionId] = useState('')
  const [questionTopic, setQuestionTopic] = useState('')
  const [questionLesson, setQuestionLesson] = useState('')
  const [questionStem, setQuestionStem] = useState('')
  const [questionType, setQuestionType] = useState<'multiple_choice' | 'true_false'>('multiple_choice')
  const [options, setOptions] = useState(['', '', '', ''])
  const [correctIndex, setCorrectIndex] = useState(0)
  const [explanation, setExplanation] = useState('')
  const [sourceNote, setSourceNote] = useState('')
  const [difficulty, setDifficulty] = useState<'CB' | 'TH' | 'VD' | 'NC'>('CB')
  const [mathVerified, setMathVerified] = useState(false)
  const [quizTopic, setQuizTopic] = useState('')
  const [quizTitle, setQuizTitle] = useState('')
  const [quizKind, setQuizKind] = useState<QuizKind>('practice')
  const [quizMinutes, setQuizMinutes] = useState<10 | 15 | 20>(10)
  const [quizQuestionIds, setQuizQuestionIds] = useState<string[]>([])
  const [assessmentBlueprints, setAssessmentBlueprints] = useState<AssessmentBlueprint[]>([])
  const [assessmentId, setAssessmentId] = useState('')
  const [assignmentProfile, setAssignmentProfile] = useState('')
  const [assignmentAudience, setAssignmentAudience] = useState<'one' | 'group' | 'all'>('one')
  const [assignmentGroup, setAssignmentGroup] = useState<string[]>([])
  const [assignmentQuiz, setAssignmentQuiz] = useState('')
  const [assignmentDue, setAssignmentDue] = useState('')
  const [assignmentNote, setAssignmentNote] = useState('')

  const reload = useCallback(async () => setCatalog(await loadCatalog()), [])
  useEffect(() => { void reload().catch((cause) => setError(cause instanceof Error ? cause.message : 'Chưa tải được học liệu.')) }, [reload])
  async function run(task: () => Promise<void>, message: string) {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try { await task(); await reload(); setNotice(message) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa lưu được. Anh thử lại nhé.') }
    finally { setBusy(false) }
  }

  async function chooseAssessmentFile(event: ChangeEvent<HTMLInputElement>) {
    setAssessmentBlueprints([]); setAssessmentId(''); setError(''); setNotice('')
    const file = event.target.files?.[0]
    if (!file) return
    try {
      if (file.size > 100_000) throw new Error('Tệp đánh giá vượt giới hạn 100 KB.')
      const assessments = parseAssessmentBlueprints(JSON.parse(await file.text()) as unknown)
      setAssessmentBlueprints(assessments); setAssessmentId(assessments[0].id)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không đọc được tệp đánh giá.') }
  }

  function editLesson(lesson: Lesson) {
    setTab('lessons'); setLessonId(lesson.id); setLessonTopic(lesson.topic_id)
    setLessonTitle(lesson.title); setLessonSummary(lesson.summary)
    setLessonBody(lesson.body); setLessonMinutes(lesson.estimated_minutes)
  }
  function editCard(card: Card) {
    setTab('cards'); setCardId(card.id); setCardLesson(card.lesson_id)
    setCardFront(card.front); setCardBack(card.back)
  }
  function editQuestion(question: Question) {
    const key = catalog?.keys.find((item) => item.question_id === question.id)
    setTab('questions'); setQuestionId(question.id); setQuestionTopic(question.topic_id)
    setQuestionLesson(question.lesson_id ?? ''); setQuestionStem(question.stem)
    setQuestionType(question.question_type); setOptions(question.question_type === 'true_false' ? ['Đúng', 'Sai', '', ''] : question.options); setDifficulty(question.difficulty)
    setCorrectIndex(key?.correct_index ?? 0); setExplanation(key?.explanation ?? '')
    setSourceNote(key?.source_note ?? ''); setMathVerified(false)
  }

  async function saveQuestion() {
    const normalized = questionType === 'true_false' ? ['Đúng', 'Sai'] : options.map((option) => option.trim())
    if (normalized.some((option) => !option) || new Set(normalized.map((option) => option.toLocaleLowerCase('vi'))).size !== normalized.length) {
      throw new Error('Các lựa chọn phải khác nhau và không được để trống.')
    }
    if (correctIndex >= normalized.length) throw new Error('Đáp án đúng không hợp lệ.')
    if (questionLesson && catalog?.lessons.find((lesson) => lesson.id === questionLesson)?.topic_id !== questionTopic) {
      throw new Error('Bài học và câu hỏi phải cùng chuyên đề.')
    }
    const client = requireSupabase()
    const payload = { topic_id: questionTopic, lesson_id: questionLesson || null,
      stem: questionStem.trim(), options: normalized, question_type: questionType, difficulty, estimated_seconds: 90,
      tags: questionId ? (catalog?.questions.find((item) => item.id === questionId)?.tags ?? []) : [] }
    let id = questionId
    if (id) {
      check((await client.from('learning_questions').update(payload).eq('id', id)).error)
    } else {
      const { data, error: insertError } = await client.from('learning_questions').insert(payload).select('id').single()
      check(insertError)
      id = data!.id
      setQuestionId(id)
    }
    check((await client.from('learning_question_keys').upsert({
      question_id: id, correct_index: correctIndex,
      explanation: explanation.trim(), source_note: sourceNote.trim(),
    }, { onConflict: 'question_id' })).error)
    setQuestionId(id)
    setMathVerified(false)
  }

  const savedQuestion = catalog?.questions.find((item) => item.id === questionId)
  const savedQuestionKey = catalog?.keys.find((item) => item.question_id === questionId)
  const questionNeedsSave = !savedQuestion || !savedQuestionKey ||
    savedQuestion.topic_id !== questionTopic || (savedQuestion.lesson_id ?? '') !== questionLesson ||
    savedQuestion.stem !== questionStem.trim() || savedQuestion.difficulty !== difficulty || savedQuestion.question_type !== questionType ||
    savedQuestion.options.length !== (questionType === 'true_false' ? 2 : 4) ||
    savedQuestion.options.some((value, index) => value !== (questionType === 'true_false' ? ['Đúng', 'Sai'][index] : options[index].trim())) ||
    savedQuestionKey.correct_index !== correctIndex ||
    savedQuestionKey.explanation !== explanation.trim() ||
    savedQuestionKey.source_note !== sourceNote.trim()

  const selectedAssessment = assessmentBlueprints.find((item) => item.id === assessmentId)
  const assessmentResolution = selectedAssessment && catalog
    ? resolveAssessmentQuestions(selectedAssessment, catalog.topics, catalog.questions) : null

  if (!catalog) return <section className="v2-panel"><h1>Học liệu Toán 9</h1><p>{error || 'Đang tải...'}</p></section>
  return <div className="admin-learning"><div className="v2-page-heading"><span className="v2-kicker">KHO HỌC LIỆU K12</span><h1>Biên soạn và giao bài</h1>
    <p>Bản nháp chỉ Admin thấy. Câu hỏi cần giải lại, kiểm tra đáp án và lời giải trước khi xuất bản. Đáp án được lưu riêng, không đưa vào Git.</p></div>
    {error && <div className="v2-message v2-message-error" role="alert">{error}</div>}
    {notice && <div className="v2-message" role="status">{notice}</div>}
    <div className="admin-learning-tabs" role="tablist" aria-label="Quản lý học liệu">
      {([['topics', 'Chuyên đề'], ['lessons', 'Bài giảng'], ['cards', 'Flashcard'], ['questions', 'Câu hỏi'], ['quizzes', 'Trắc nghiệm'], ['exercises', 'Bài tập'], ['assignments', 'Giao bài'], ['grading', 'Chấm bài'], ['import', 'Nhập JSON']] as const).map(([id, label]) =>
        <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setError(''); setNotice('') }}>{label}</button>)}
    </div>

    {tab === 'exercises' && <AdminExercises />}
    {tab === 'grading' && <AdminExerciseGrading />}
    {tab === 'import' && <AdminLearningImport onSaved={reload} />}

    {tab === 'topics' && <div className="admin-learning-grid"><section className="v2-panel"><h2>Tạo chuyên đề nháp</h2>
      <form className="v2-stack-form" onSubmit={(event: FormEvent) => { event.preventDefault(); void run(async () => {
        check((await requireSupabase().from('learning_topics').insert({ code: topicCode.trim().toUpperCase(), title: topicTitle.trim(), summary: topicSummary.trim() })).error)
        setTopicCode(''); setTopicTitle(''); setTopicSummary('')
      }, 'Đã tạo chuyên đề nháp.') }}>
        <label>Mã chuyên đề<input required pattern="[A-Za-z][A-Za-z0-9]{1,7}" value={topicCode} onChange={(event) => setTopicCode(event.target.value)} placeholder="A1" /></label>
        <label>Tên chuyên đề<input required value={topicTitle} onChange={(event) => setTopicTitle(event.target.value)} /></label>
        <label>Mô tả<textarea value={topicSummary} onChange={(event) => setTopicSummary(event.target.value)} /></label>
        <button className="admin-primary" disabled={busy} type="submit">Lưu nháp</button>
      </form></section><section className="v2-panel"><h2>Danh sách chuyên đề</h2>
        <ul className="admin-learning-list">{catalog.topics.map((topic) => <li key={topic.id}><div><strong>{topic.code} · {topic.title}</strong><small>{topic.status} · {catalog.lessons.filter((lesson) => lesson.topic_id === topic.id).length} bài học</small></div>
          {topic.status === 'draft' && <button type="button" className="admin-secondary" disabled={busy} onClick={() => void run(async () => {
            check((await requireSupabase().from('learning_topics').update({ status: 'published' }).eq('id', topic.id)).error)
          }, 'Đã xuất bản chuyên đề.')}>Duyệt chuyên đề</button>}</li>)}</ul>
      </section></div>}

    {tab === 'lessons' && <div className="admin-learning-grid"><section className="v2-panel"><h2>{lessonId ? 'Sửa bài giảng nháp' : 'Tạo bài giảng nháp'}</h2>
      <form className="v2-stack-form" onSubmit={(event: FormEvent) => { event.preventDefault(); void run(async () => {
        const payload = { topic_id: lessonTopic, title: lessonTitle.trim(), summary: lessonSummary.trim(), body: lessonBody.trim(), estimated_minutes: lessonMinutes }
        check(lessonId ? (await requireSupabase().from('learning_lessons').update(payload).eq('id', lessonId)).error
          : (await requireSupabase().from('learning_lessons').insert(payload)).error)
        setLessonId(''); setLessonTitle(''); setLessonSummary(''); setLessonBody('')
      }, 'Đã lưu bài giảng nháp.') }}>
        <label>Chuyên đề<select required value={lessonTopic} onChange={(event) => setLessonTopic(event.target.value)}><option value="">Chọn chuyên đề</option>{catalog.topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.code} · {topic.title}</option>)}</select></label>
        <label>Tiêu đề<input required value={lessonTitle} onChange={(event) => setLessonTitle(event.target.value)} /></label>
        <label>Tóm tắt<textarea value={lessonSummary} onChange={(event) => setLessonSummary(event.target.value)} /></label>
        <label>Nội dung ngắn<textarea rows={12} required value={lessonBody} onChange={(event) => setLessonBody(event.target.value)} placeholder="## Ý chính\nViết bằng lời của K12. Công thức đặt trong $...$ hoặc $$...$$." /></label>
        <label>Phút dự kiến<input type="number" min={3} max={30} value={lessonMinutes} onChange={(event) => setLessonMinutes(Number(event.target.value))} /></label>
        <div className="admin-learning-actions"><button className="admin-primary" disabled={busy} type="submit">Lưu nháp</button>{lessonId && <button type="button" className="admin-secondary" onClick={() => { setLessonId(''); setLessonTitle(''); setLessonSummary(''); setLessonBody('') }}>Hủy sửa</button>}</div>
      </form>{lessonBody && <div className="admin-learning-preview"><h3>Xem trước</h3><LessonBody body={lessonBody} /></div>}</section>
      <section className="v2-panel"><h2>Bài giảng</h2><ul className="admin-learning-list">{catalog.lessons.map((lesson) => <li key={lesson.id}><div><strong>{lesson.title}</strong><small>{catalog.topics.find((topic) => topic.id === lesson.topic_id)?.code} · {lesson.status}</small></div>
        {lesson.status === 'draft' && <div className="admin-learning-actions"><button type="button" className="admin-secondary" onClick={() => editLesson(lesson)}>Sửa</button><button type="button" className="admin-secondary" disabled={busy || !lesson.body.trim()} onClick={() => void run(async () => {
          check((await requireSupabase().from('learning_lessons').update({ status: 'published' }).eq('id', lesson.id)).error)
        }, 'Đã duyệt bài giảng.')}>Duyệt</button></div>}</li>)}</ul></section></div>}

    {tab === 'cards' && <div className="admin-learning-grid"><section className="v2-panel"><h2>{cardId ? 'Sửa flashcard nháp' : 'Tạo flashcard nháp'}</h2>
      <form className="v2-stack-form" onSubmit={(event: FormEvent) => { event.preventDefault(); void run(async () => {
        const payload = { lesson_id: cardLesson, front: cardFront.trim(), back: cardBack.trim() }
        check(cardId ? (await requireSupabase().from('learning_flashcards').update(payload).eq('id', cardId)).error
          : (await requireSupabase().from('learning_flashcards').insert(payload)).error)
        setCardId(''); setCardFront(''); setCardBack('')
      }, 'Đã lưu flashcard nháp.') }}>
        <label>Bài học<select required value={cardLesson} onChange={(event) => setCardLesson(event.target.value)}><option value="">Chọn bài học</option>{catalog.lessons.map((lesson) => <option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}</select></label>
        <label>Mặt trước<textarea required value={cardFront} onChange={(event) => setCardFront(event.target.value)} /></label>
        <label>Mặt sau, điều kiện và lỗi thường gặp<textarea required rows={5} value={cardBack} onChange={(event) => setCardBack(event.target.value)} /></label>
        <button className="admin-primary" disabled={busy} type="submit">Lưu nháp</button>
      </form></section><section className="v2-panel"><h2>Flashcard</h2><ul className="admin-learning-list">{catalog.cards.map((card) => <li key={card.id}><div><strong>{card.front}</strong><small>{catalog.lessons.find((lesson) => lesson.id === card.lesson_id)?.title} · {card.status}</small></div>
        {card.status === 'draft' && <div className="admin-learning-actions"><button type="button" className="admin-secondary" onClick={() => editCard(card)}>Sửa</button><button type="button" className="admin-secondary" disabled={busy} onClick={() => void run(async () => {
          check((await requireSupabase().from('learning_flashcards').update({ status: 'published' }).eq('id', card.id)).error)
        }, 'Đã duyệt flashcard.')}>Duyệt</button></div>}</li>)}</ul></section></div>}

    {tab === 'questions' && <div className="admin-learning-grid"><section className="v2-panel"><h2>{questionId ? 'Sửa câu hỏi nháp' : 'Tạo câu hỏi nháp'}</h2>
      <form className="v2-stack-form" onSubmit={(event: FormEvent) => { event.preventDefault(); void run(saveQuestion, 'Đã lưu câu hỏi và lời giải ở trạng thái nháp.') }}>
        <label>Chuyên đề<select required value={questionTopic} onChange={(event) => { setQuestionTopic(event.target.value); setQuestionLesson(''); setMathVerified(false) }}><option value="">Chọn chuyên đề</option>{catalog.topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.code} · {topic.title}</option>)}</select></label>
        <label>Bài học liên quan<select value={questionLesson} onChange={(event) => { setQuestionLesson(event.target.value); setMathVerified(false) }}><option value="">Chưa gắn bài học</option>{catalog.lessons.filter((lesson) => lesson.topic_id === questionTopic).map((lesson) => <option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}</select></label>
        <label>Đề bài<textarea required rows={4} value={questionStem} onChange={(event) => { setQuestionStem(event.target.value); setMathVerified(false) }} /></label>
        <label>Loại câu hỏi<select value={questionType} onChange={(event) => { setQuestionType(event.target.value as typeof questionType); setCorrectIndex(0); setMathVerified(false) }}><option value="multiple_choice">Trắc nghiệm 4 lựa chọn</option><option value="true_false">Đúng/Sai</option></select></label>
        {questionType === 'multiple_choice' ? options.map((option, index) => <label key={index}>Lựa chọn {index + 1}<input required value={option} onChange={(event) => { setOptions((current) => current.map((value, at) => at === index ? event.target.value : value)); setMathVerified(false) }} /></label>) : <p>Học sinh sẽ chọn Đúng hoặc Sai cho mệnh đề trong đề bài.</p>}
        <label>Đáp án đúng<select value={correctIndex} onChange={(event) => { setCorrectIndex(Number(event.target.value)); setMathVerified(false) }}>{(questionType === 'true_false' ? [0, 1] : [0, 1, 2, 3]).map((index) => <option key={index} value={index}>{questionType === 'true_false' ? ['Đúng', 'Sai'][index] : `Lựa chọn ${index + 1}`}</option>)}</select></label>
        <label>Mức độ<select value={difficulty} onChange={(event) => { setDifficulty(event.target.value as typeof difficulty); setMathVerified(false) }}><option>CB</option><option>TH</option><option>VD</option><option>NC</option></select></label>
        <label>Lời giải độc lập<textarea required rows={6} value={explanation} onChange={(event) => { setExplanation(event.target.value); setMathVerified(false) }} /></label>
        <label>Ghi chú nguồn tham khảo nội bộ<textarea value={sourceNote} onChange={(event) => { setSourceNote(event.target.value); setMathVerified(false) }} placeholder="Ví dụ: S02, chủ đề toán chữ số; đề và số liệu tự biên soạn" /></label>
        <button className="admin-primary" disabled={busy} type="submit">Lưu nháp</button>
      </form>{questionId && <div className="admin-learning-approval">{questionNeedsSave && <p>Lưu nháp sau khi sửa rồi mới xác nhận kiểm chứng.</p>}<label><input type="checkbox" checked={mathVerified} disabled={busy || questionNeedsSave} onChange={(event) => setMathVerified(event.target.checked)} /> Tôi đã giải lại, kiểm tra đáp án, điều kiện và lời giải.</label>
        <button type="button" className="admin-primary" disabled={busy || questionNeedsSave || !mathVerified || savedQuestion?.status !== 'draft'} onClick={() => void run(async () => {
          check((await requireSupabase().rpc('admin_publish_question', { p_question_id: questionId })).error)
          setMathVerified(false); setQuestionId('')
        }, 'Đã duyệt câu hỏi. Nội dung và đáp án không còn sửa trực tiếp.')}>Duyệt câu hỏi</button></div>}</section>
      <section className="v2-panel"><h2>Ngân hàng câu hỏi</h2><ul className="admin-learning-list">{catalog.questions.map((question) => <li key={question.id}><div><strong>{question.stem}</strong><small>{catalog.topics.find((topic) => topic.id === question.topic_id)?.code} · {question.question_type === 'true_false' ? 'Đúng/Sai' : '4 lựa chọn'} · {question.difficulty} · {question.status}</small></div>
        {question.status === 'draft' && <button type="button" className="admin-secondary" onClick={() => editQuestion(question)}>Sửa/duyệt</button>}</li>)}</ul></section></div>}

    {tab === 'quizzes' && <section className="v2-panel"><h2>Chuẩn bị bài đánh giá từ bản nháp JSON</h2>
      <p>Chỉ dùng câu hỏi đã được giáo viên duyệt. Tệp này điền sẵn mẫu bên dưới; giáo viên xem lại rồi mới lưu bản nháp.</p>
      <label>Tệp cấu trúc đánh giá<input type="file" accept=".json,application/json" onChange={(event) => void chooseAssessmentFile(event)} /></label>
      {assessmentBlueprints.length > 0 && <div className="v2-stack-form"><label>Chọn bài đánh giá<select value={assessmentId} onChange={(event) => setAssessmentId(event.target.value)}>
        {assessmentBlueprints.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        {selectedAssessment && assessmentResolution && <><p>{selectedAssessment.topic} · {selectedAssessment.minutes} phút · {assessmentResolution.ids.length} câu đã duyệt trong {selectedAssessment.items.reduce((total, item) => total + item.questionIds.length, 0)} câu tham chiếu.</p>
          {selectedAssessment.reviewFocus.length > 0 && <p>Trọng tâm: {selectedAssessment.reviewFocus.join('; ')}.</p>}
          {selectedAssessment.items.some((item) => item.exerciseIds.length) && <p>Đề còn tham chiếu bài tự luận; phần này cần giao riêng ở tab Bài tập.</p>}
          {assessmentResolution.missing.length > 0 && <p role="alert">Chưa thể điền mẫu: {assessmentResolution.missing.join(', ')}. Hãy duyệt đủ gói học liệu trước.</p>}
          <button type="button" className="admin-secondary" disabled={assessmentResolution.missing.length > 0} onClick={() => {
            setQuizTopic(assessmentResolution.topicId ?? ''); setQuizTitle(selectedAssessment.title)
            setQuizKind(selectedAssessment.kind); setQuizMinutes(selectedAssessment.minutes)
            setQuizQuestionIds(assessmentResolution.ids); setNotice('Đã điền mẫu bài đánh giá. Anh kiểm tra lại rồi lưu bản nháp.')
          }}>Điền vào mẫu bài nháp</button></>}
      </div>}</section>}

    {tab === 'quizzes' && <div className="admin-learning-grid"><section className="v2-panel"><h2>Tạo bài luyện tập nháp</h2>
      <form className="v2-stack-form" onSubmit={(event: FormEvent) => { event.preventDefault(); void run(async () => {
        if (!quizQuestionIds.length) throw new Error('Chọn ít nhất một câu đã duyệt.')
        const client = requireSupabase()
        const { data, error: insertError } = await client.from('learning_quizzes').insert({
          topic_id: quizTopic, title: quizTitle.trim(), quiz_kind: quizKind, recommended_minutes: quizMinutes,
        }).select('id').single()
        check(insertError)
        check((await client.from('learning_quiz_items').insert(quizQuestionIds.map((id, index) => ({
          quiz_id: data!.id, question_id: id, position: index + 1,
        })))).error)
        setQuizTitle(''); setQuizQuestionIds([])
      }, 'Đã tạo bài luyện tập nháp. Kiểm tra lần cuối rồi duyệt.') }}>
        <label>Chuyên đề<select required value={quizTopic} onChange={(event) => { setQuizTopic(event.target.value); setQuizQuestionIds([]) }}><option value="">Chọn chuyên đề</option>{catalog.topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.code} · {topic.title}</option>)}</select></label>
        <label>Tên bài<input required value={quizTitle} onChange={(event) => setQuizTitle(event.target.value)} /></label>
        <label>Loại bài<select value={quizKind} onChange={(event) => setQuizKind(event.target.value as QuizKind)}>{(Object.keys(quizKindLabels) as QuizKind[]).map((kind) => <option key={kind} value={kind}>{quizKindLabels[kind]}</option>)}</select></label>
        <label>Thời lượng gợi ý<select value={quizMinutes} onChange={(event) => setQuizMinutes(Number(event.target.value) as 10 | 15 | 20)}><option value={10}>10 phút</option><option value={15}>15 phút</option><option value={20}>20 phút</option></select></label>
        <fieldset className="admin-learning-choices"><legend>Câu đã duyệt</legend>{catalog.questions.filter((question) => question.topic_id === quizTopic && question.status === 'published').map((question) =>
          <label key={question.id}><input type="checkbox" checked={quizQuestionIds.includes(question.id)} onChange={(event) => setQuizQuestionIds((current) => event.target.checked ? [...current, question.id] : current.filter((id) => id !== question.id))} /> {question.stem}</label>)}
          {!catalog.questions.some((question) => question.topic_id === quizTopic && question.status === 'published') && <p>Chưa có câu đã duyệt trong chuyên đề.</p>}</fieldset>
        <button className="admin-primary" disabled={busy || !quizQuestionIds.length} type="submit">Lưu bài nháp</button>
      </form></section><section className="v2-panel"><h2>Bài luyện tập</h2><ul className="admin-learning-list">{catalog.quizzes.map((quiz) => <li key={quiz.id}><div><strong>{quiz.title}</strong><small>{quizKindLabels[quiz.quiz_kind]} · {quiz.recommended_minutes} phút · {catalog.quizItems.filter((item) => item.quiz_id === quiz.id).length} câu · {quiz.status}</small></div>
        {quiz.status === 'draft' && <button type="button" className="admin-secondary" disabled={busy} onClick={() => void run(async () => {
          check((await requireSupabase().rpc('admin_publish_quiz', { p_quiz_id: quiz.id })).error)
        }, 'Đã xuất bản bài luyện tập. Câu hỏi và đáp án đã được khóa phiên bản.')}>Duyệt bài</button>}</li>)}</ul></section></div>}

    {tab === 'assignments' && <div className="admin-learning-grid"><section className="v2-panel"><h2>Giao bài cho học sinh</h2>
      <form className="v2-stack-form" onSubmit={(event: FormEvent) => { event.preventDefault(); void run(async () => {
        const client = requireSupabase()
        const activeIds = new Set(catalog.profiles.filter((profile) => profile.status === 'active').map((profile) => profile.id))
        const requested = assignmentAudience === 'all' ? [...activeIds]
          : assignmentAudience === 'group' ? assignmentGroup : [assignmentProfile]
        const recipients = [...new Set(requested)].filter((id) => activeIds.has(id))
        if (!recipients.length) throw new Error('Chọn ít nhất một học sinh đang hoạt động.')
        const remaining = recipients.filter((id) => !catalog.assignments.some((item) => item.profile_id === id && item.quiz_id === assignmentQuiz))
        if (!remaining.length) throw new Error('Bài này đã được giao cho tất cả học sinh đã chọn.')
        const { data: userData } = await client.auth.getUser()
        check((await client.from('learning_assignments').insert(remaining.map((profileId) => ({
          profile_id: profileId, quiz_id: assignmentQuiz,
          due_at: assignmentDue ? new Date(assignmentDue).toISOString() : null,
          teacher_note: assignmentNote.trim(), created_by: userData.user?.id ?? null,
        })))).error)
        setAssignmentNote(''); setAssignmentDue('')
      }, 'Đã giao bài; học sinh sẽ thấy trong góc học tập.') }}>
        <label>Giao cho<select value={assignmentAudience} onChange={(event) => setAssignmentAudience(event.target.value as typeof assignmentAudience)}>
          <option value="one">Một học sinh</option><option value="group">Một nhóm</option><option value="all">Toàn bộ lớp đang hoạt động</option>
        </select></label>
        {assignmentAudience === 'one' && <label>Học sinh<select required value={assignmentProfile} onChange={(event) => setAssignmentProfile(event.target.value)}><option value="">Chọn học sinh</option>{catalog.profiles.filter((profile) => profile.status === 'active').map((profile) => <option key={profile.id} value={profile.id}>{profile.student_code} · {profile.nickname}</option>)}</select></label>}
        {assignmentAudience === 'group' && <fieldset className="admin-learning-choices"><legend>Chọn học sinh trong nhóm</legend>
          {catalog.profiles.filter((profile) => profile.status === 'active').map((profile) => <label key={profile.id}>
            <input type="checkbox" checked={assignmentGroup.includes(profile.id)} onChange={(event) => setAssignmentGroup((current) =>
              event.target.checked ? [...current, profile.id] : current.filter((id) => id !== profile.id))} /> {profile.student_code} · {profile.nickname}
          </label>)}</fieldset>}
        {assignmentAudience === 'all' && <p>Sẽ giao cho {catalog.profiles.filter((profile) => profile.status === 'active').length} học sinh đang hoạt động; bài đã giao trước đó được giữ nguyên.</p>}
        <label>Bài luyện tập đã duyệt<select required value={assignmentQuiz} onChange={(event) => setAssignmentQuiz(event.target.value)}><option value="">Chọn bài</option>{catalog.quizzes.filter((quiz) => quiz.status === 'published').map((quiz) => <option key={quiz.id} value={quiz.id}>{quizKindLabels[quiz.quiz_kind]} · {quiz.title} · {quiz.recommended_minutes} phút</option>)}</select></label>
        <label>Hạn gợi ý (có thể bỏ trống)<input type="datetime-local" value={assignmentDue} onChange={(event) => setAssignmentDue(event.target.value)} /></label>
        <label>Lời nhắn của anh<textarea value={assignmentNote} onChange={(event) => setAssignmentNote(event.target.value)} /></label>
        <button className="admin-primary" disabled={busy} type="submit">Giao bài</button>
      </form></section><section className="v2-panel"><h2>Bài đã giao</h2><ul className="admin-learning-list">{catalog.assignments.map((item) => <li key={item.id}><div><strong>{catalog.profiles.find((profile) => profile.id === item.profile_id)?.nickname ?? 'Học sinh'} · {catalog.quizzes.find((quiz) => quiz.id === item.quiz_id)?.title ?? 'Bài luyện'}</strong><small>{item.due_at ? `Hạn gợi ý: ${new Date(item.due_at).toLocaleDateString('vi-VN')}` : 'Không đặt hạn'}</small></div></li>)}</ul></section></div>}
  </div>
}
