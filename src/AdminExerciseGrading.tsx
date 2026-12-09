import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { MathText } from './components/MathText'
import { requireSupabase } from './lib/supabase'
import { listStudentProfiles, type StudentProfileRow } from './lib/student-api'

type Submission = { id: string; profile_id: string; exercise_id: string; answer_text: string;
  submitted_at: string; score: number | null; teacher_feedback: string | null }
type Exercise = { id: string; title: string; problem: string }
type Key = { exercise_id: string; solution: string }

export default function AdminExerciseGrading() {
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [keys, setKeys] = useState<Key[]>([])
  const [profiles, setProfiles] = useState<StudentProfileRow[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [score, setScore] = useState('')
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const reload = useCallback(async () => {
    const client = requireSupabase()
    const [submissionRows, exerciseRows, keyRows, profileRows] = await Promise.all([
      client.from('learning_exercise_submissions').select('*').order('submitted_at', { ascending: false }),
      client.from('learning_exercises').select('id,title,problem'),
      client.from('learning_exercise_keys').select('exercise_id,solution'),
      listStudentProfiles(),
    ])
    for (const response of [submissionRows, exerciseRows, keyRows]) if (response.error) throw response.error
    setSubmissions((submissionRows.data ?? []) as Submission[])
    setExercises((exerciseRows.data ?? []) as Exercise[])
    setKeys((keyRows.data ?? []) as Key[])
    setProfiles(profileRows)
    setLoading(false)
  }, [])
  useEffect(() => { void reload().catch((cause) => { setError(cause instanceof Error ? cause.message : 'Chưa tải được bài nộp.'); setLoading(false) }) }, [reload])
  const selected = submissions.find((item) => item.id === selectedId) ?? submissions.find((item) => item.score === null) ?? submissions[0]
  function choose(item: Submission) {
    setSelectedId(item.id); setScore(item.score === null ? '' : String(item.score))
    setFeedback(item.teacher_feedback ?? ''); setError(''); setNotice('')
  }
  async function grade(event: FormEvent) {
    event.preventDefault()
    if (!selected || busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      const { error: gradeError } = await requireSupabase().rpc('admin_grade_exercise', {
        p_submission_id: selected.id, p_score: Number(score), p_feedback: feedback.trim(),
      })
      if (gradeError) throw gradeError
      await reload()
      setNotice('Đã lưu điểm và nhận xét. Học sinh sẽ thấy trong bài đã nộp.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa chấm được bài.') }
    finally { setBusy(false) }
  }
  if (loading) return <section className="v2-panel"><h2>Đang tải bài nộp...</h2></section>
  return <div className="admin-learning-grid"><section className="v2-panel"><h2>Bài học sinh đã nộp</h2>
    <p>{submissions.filter((item) => item.score === null).length} bài chờ chấm. Bài tự luận chỉ có điểm khi anh chấm tay.</p>
    {submissions.length ? <ul className="admin-learning-list">{submissions.map((item) => <li key={item.id}><div>
      <strong>{profiles.find((profile) => profile.id === item.profile_id)?.nickname ?? 'Học sinh'} · {exercises.find((exercise) => exercise.id === item.exercise_id)?.title ?? 'Bài tập'}</strong>
      <small>{new Date(item.submitted_at).toLocaleDateString('vi-VN')} · {item.score === null ? 'Chờ chấm' : `${item.score}/10`}</small></div>
      <button type="button" className="admin-secondary" onClick={() => choose(item)}>Xem/chấm</button></li>)}</ul> : <p className="v2-empty">Chưa có bài tự luận được nộp.</p>}
  </section><section className="v2-panel">{selected ? <><h2>{exercises.find((item) => item.id === selected.exercise_id)?.title}</h2>
    {error && <div className="v2-message v2-message-error" role="alert">{error}</div>}{notice && <div className="v2-message" role="status">{notice}</div>}
    <h3>Đề bài</h3><p><MathText text={exercises.find((item) => item.id === selected.exercise_id)?.problem ?? ''} /></p>
    <h3>Bài học sinh làm</h3><p className="admin-learning-preview"><MathText text={selected.answer_text} /></p>
    <h3>Lời giải tham khảo</h3><p className="admin-learning-preview"><MathText text={keys.find((key) => key.exercise_id === selected.exercise_id)?.solution ?? ''} /></p>
    <form className="v2-stack-form" onSubmit={(event) => void grade(event)}>
      <label>Điểm / 10<input type="number" min={0} max={10} step={0.25} required value={score} onChange={(event) => setScore(event.target.value)} /></label>
      <label>Nhận xét gửi học sinh<textarea rows={5} maxLength={3000} value={feedback} onChange={(event) => setFeedback(event.target.value)} /></label>
      <button type="submit" className="admin-primary" disabled={busy}>Lưu điểm và nhận xét</button>
    </form></> : <p>Chọn bài để chấm nhé.</p>}</section></div>
}
