import { useEffect, useState } from 'react'
import { requireSupabase } from './lib/supabase'
import type { ExerciseSubmission, LearningAttempt, LearningAssignment, LearningQuestion, LearningQuiz, StudentMistake } from './lib/learning-api'

function dateLabel(value: string | null) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(value))
}

export default function AdminStudentPractice({ profileId }: { profileId: string }) {
  const [attempts, setAttempts] = useState<LearningAttempt[]>([])
  const [mistakes, setMistakes] = useState<StudentMistake[]>([])
  const [assignments, setAssignments] = useState<LearningAssignment[]>([])
  const [quizzes, setQuizzes] = useState<LearningQuiz[]>([])
  const [questions, setQuestions] = useState<LearningQuestion[]>([])
  const [exerciseSubmissions, setExerciseSubmissions] = useState<ExerciseSubmission[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    async function load() {
      const client = requireSupabase()
      const [attemptRows, mistakeRows, assignmentRows, quizRows, exerciseRows] = await Promise.all([
        client.from('learning_attempts').select('*').eq('profile_id', profileId).order('started_at', { ascending: false }),
        client.from('student_mistakes').select('*').eq('profile_id', profileId).order('last_wrong_at', { ascending: false }),
        client.from('learning_assignments').select('*').eq('profile_id', profileId).order('created_at', { ascending: false }),
        client.from('learning_quizzes').select('id,topic_id,title,recommended_minutes'),
        client.from('learning_exercise_submissions').select('id,profile_id,exercise_id,answer_text,submitted_at,score,teacher_feedback').eq('profile_id', profileId).order('submitted_at', { ascending: false }),
      ])
      for (const response of [attemptRows, mistakeRows, assignmentRows, quizRows, exerciseRows]) if (response.error) throw response.error
      const mistakeData = (mistakeRows.data ?? []) as StudentMistake[]
      const questionRows = mistakeData.length ? await client.from('learning_questions')
        .select('id,topic_id,stem,options,difficulty').in('id', mistakeData.map((row) => row.question_id))
        : { data: [], error: null }
      if (questionRows.error) throw questionRows.error
      if (!active) return
      setAttempts((attemptRows.data ?? []) as LearningAttempt[])
      setMistakes(mistakeData)
      setAssignments((assignmentRows.data ?? []) as LearningAssignment[])
      setQuizzes((quizRows.data ?? []) as LearningQuiz[])
      setQuestions((questionRows.data ?? []) as LearningQuestion[])
      setExerciseSubmissions((exerciseRows.data ?? []) as ExerciseSubmission[])
      setLoading(false)
    }
    void load().catch((cause) => { if (active) { setError(cause instanceof Error ? cause.message : 'Chưa tải được kết quả.'); setLoading(false) } })
    return () => { active = false }
  }, [profileId])
  if (loading) return <section className="v2-panel"><h2>Đang tải kết quả bài luyện...</h2></section>
  if (error) return <section className="v2-panel"><h2>Kết quả bài luyện</h2><p className="v2-message v2-message-error">{error}</p></section>
  const submitted = attempts.filter((attempt) => attempt.status === 'submitted')
  const answered = submitted.reduce((sum, attempt) => sum + (attempt.total_count ?? 0), 0)
  const correct = submitted.reduce((sum, attempt) => sum + (attempt.correct_count ?? 0), 0)
  const title = (quizId: string) => quizzes.find((quiz) => quiz.id === quizId)?.title ?? 'Bài luyện đã lưu'
  return <><div className="v2-stats-grid">
    <div className="v2-stat"><span>Lần nộp bài</span><strong>{submitted.length}</strong></div>
    <div className="v2-stat"><span>Câu đã chấm</span><strong>{answered}</strong></div>
    <div className="v2-stat"><span>Độ chính xác thực tế</span><strong>{answered ? `${Math.round(correct * 100 / answered)}%` : '—'}</strong></div>
    <div className="v2-stat"><span>Câu từng sai</span><strong>{mistakes.length}</strong></div>
    <div className="v2-stat"><span>Bài tự luận đã nộp</span><strong>{exerciseSubmissions.length}</strong></div>
  </div><div className="v2-detail-grid"><section className="v2-panel"><h2>Bài đã giao</h2>
    {assignments.length ? <ul className="v2-simple-list">{assignments.map((item) => <li key={item.id}><strong>{title(item.quiz_id)}</strong><span>{submitted.some((attempt) => attempt.quiz_id === item.quiz_id) ? 'Đã nộp' : 'Chưa nộp'} · {item.due_at ? `Hạn gợi ý ${dateLabel(item.due_at)}` : 'Không đặt hạn'}</span></li>)}</ul>
      : <p className="v2-empty">Chưa giao bài trên hệ thống.</p>}
  </section><section className="v2-panel"><h2>Lịch sử trắc nghiệm</h2>
    {submitted.length ? <ul className="v2-simple-list">{submitted.map((attempt) => <li key={attempt.id}><strong>{title(attempt.quiz_id)}</strong><span>{attempt.score}/10 · {attempt.correct_count}/{attempt.total_count} đúng · {dateLabel(attempt.submitted_at)}</span></li>)}</ul>
      : <p className="v2-empty">Chưa có bài được nộp. Không lấy điểm khảo sát làm điểm luyện tập.</p>}
  </section></div><section className="v2-panel"><h2>Bài tập tự luận</h2>
    {exerciseSubmissions.length ? <ul className="v2-simple-list">{exerciseSubmissions.map((item) => <li key={item.id}><strong>Nộp {dateLabel(item.submitted_at)}</strong><span>{item.score === null ? 'Chờ anh chấm' : `${item.score}/10`}{item.teacher_feedback ? ` · ${item.teacher_feedback}` : ''}</span></li>)}</ul>
      : <p className="v2-empty">Chưa nộp bài tự luận.</p>}
  </section><section className="v2-panel"><h2>Lỗi sai cần ôn</h2>
    {mistakes.length ? <ul className="v2-simple-list">{mistakes.map((item) => <li key={item.question_id}><strong>{questions.find((question) => question.id === item.question_id)?.stem ?? 'Câu hỏi đã lưu'}</strong><span>Sai {item.wrong_count} lần · {item.improved_at ? 'Đã cải thiện' : `Ôn từ ${dateLabel(item.next_review_at)}`}</span></li>)}</ul>
      : <p className="v2-empty">Chưa có câu sai trong bài đã nộp.</p>}
  </section></>
}
