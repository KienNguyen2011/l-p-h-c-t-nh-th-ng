import { useEffect, useState } from 'react'
import { requireSupabase } from './lib/supabase'

type Practice = {
  quizCount: number
  totalQuestionCount: number
  correctCount: number
  latestScore: number | null
  exerciseCount: number
  gradedExerciseCount: number
  openMistakeCount: number
}

export default function StudentPracticeSummary({ profileId }: { profileId: string }) {
  const [practice, setPractice] = useState<Practice | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    async function load() {
      const client = requireSupabase()
      const [attempts, exercises, mistakes] = await Promise.all([
        client.from('learning_attempts').select('id,score,correct_count,total_count,submitted_at')
          .eq('profile_id', profileId).eq('status', 'submitted')
          .order('submitted_at', { ascending: false }),
        client.from('learning_exercise_submissions').select('id,score')
          .eq('profile_id', profileId),
        client.from('student_mistakes').select('question_id,improved_at')
          .eq('profile_id', profileId),
      ])
      for (const response of [attempts, exercises, mistakes]) if (response.error) throw response.error
      if (!active) return
      const quizRows = attempts.data ?? []
      const exerciseRows = exercises.data ?? []
      const mistakeRows = mistakes.data ?? []
      setPractice({
        quizCount: quizRows.length,
        totalQuestionCount: quizRows.reduce((sum, row) => sum + Number(row.total_count ?? 0), 0),
        correctCount: quizRows.reduce((sum, row) => sum + Number(row.correct_count ?? 0), 0),
        latestScore: quizRows.length && quizRows[0].score !== null ? Number(quizRows[0].score) : null,
        exerciseCount: exerciseRows.length,
        gradedExerciseCount: exerciseRows.filter((row) => row.score !== null).length,
        openMistakeCount: mistakeRows.filter((row) => row.improved_at === null).length,
      })
    }
    void load().catch(() => { if (active) setError('Chưa tải được kết quả bài đã nộp. Em thử tải lại trang nhé.') })
    return () => { active = false }
  }, [profileId])

  return <section className="student-panel"><h2>Bài đã làm trên website</h2>
    {error ? <p role="alert">{error}</p> : !practice ? <p>Đang tải kết quả bài đã nộp...</p>
      : !practice.quizCount && !practice.exerciseCount ? <p>Em chưa nộp bài nào trên website. Khi có bài được duyệt, kết quả sẽ hiện ở đây.</p>
        : <><div className="student-stats">
          <div className="student-stat"><span>Bài trắc nghiệm</span><strong>{practice.quizCount}</strong></div>
          <div className="student-stat"><span>Đúng / tổng câu</span><strong>{practice.correctCount}/{practice.totalQuestionCount}</strong></div>
          <div className="student-stat"><span>Điểm gần nhất</span><strong>{practice.latestScore === null ? '—' : `${practice.latestScore}/10`}</strong></div>
          <div className="student-stat"><span>Bài tự luận đã nộp</span><strong>{practice.exerciseCount}</strong></div>
          <div className="student-stat"><span>Bài tự luận đã chấm</span><strong>{practice.gradedExerciseCount}</strong></div>
          <div className="student-stat"><span>Câu từng sai cần ôn</span><strong>{practice.openMistakeCount}</strong></div>
        </div><p className="student-footnote">Đây là bài em đã nộp, tách khỏi điểm tự đánh giá khảo sát và thời gian học được anh ghi nhận.</p>
          <a href="/student/learning">Xem bài và lỗi sai →</a></>}
  </section>
}
