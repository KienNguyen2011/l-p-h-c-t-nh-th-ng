import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { MathText } from './components/MathText'
import { exerciseResponseLabels, type ExerciseResponseType } from './lib/learning-api'
import { requireSupabase } from './lib/supabase'

type Topic = { id: string; code: string; title: string; status: string }
type Lesson = { id: string; topic_id: string; title: string; status: string }
type Exercise = { id: string; lesson_id: string; title: string; problem: string; response_type: ExerciseResponseType; difficulty: 'CB' | 'TH' | 'VD' | 'NC'; status: string }
type Key = { exercise_id: string; solution: string; source_note: string }

export default function AdminExercises() {
  const [topics, setTopics] = useState<Topic[]>([])
  const [lessons, setLessons] = useState<Lesson[]>([])
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [keys, setKeys] = useState<Key[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [exerciseId, setExerciseId] = useState('')
  const [lessonId, setLessonId] = useState('')
  const [title, setTitle] = useState('')
  const [problem, setProblem] = useState('')
  const [solution, setSolution] = useState('')
  const [sourceNote, setSourceNote] = useState('')
  const [difficulty, setDifficulty] = useState<Exercise['difficulty']>('CB')
  const [responseType, setResponseType] = useState<ExerciseResponseType>('essay')
  const [verified, setVerified] = useState(false)
  const reload = useCallback(async () => {
    const client = requireSupabase()
    const [topicRows, lessonRows, exerciseRows, keyRows] = await Promise.all([
      client.from('learning_topics').select('id,code,title,status').order('code'),
      client.from('learning_lessons').select('id,topic_id,title,status').order('title'),
      client.from('learning_exercises').select('*').order('created_at', { ascending: false }),
      client.from('learning_exercise_keys').select('*'),
    ])
    for (const response of [topicRows, lessonRows, exerciseRows, keyRows]) if (response.error) throw response.error
    setTopics((topicRows.data ?? []) as Topic[])
    setLessons((lessonRows.data ?? []) as Lesson[])
    setExercises((exerciseRows.data ?? []) as Exercise[])
    setKeys((keyRows.data ?? []) as Key[])
    setLoading(false)
  }, [])
  useEffect(() => { void reload().catch((cause) => { setError(cause instanceof Error ? cause.message : 'Chưa tải được bài tập.'); setLoading(false) }) }, [reload])
  async function run(task: () => Promise<void>, message: string) {
    setBusy(true); setError(''); setNotice('')
    try { await task(); await reload(); setNotice(message) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa lưu được.') }
    finally { setBusy(false) }
  }
  function edit(exercise: Exercise) {
    const key = keys.find((item) => item.exercise_id === exercise.id)
    setExerciseId(exercise.id); setLessonId(exercise.lesson_id); setTitle(exercise.title)
    setProblem(exercise.problem); setSolution(key?.solution ?? '')
    setSourceNote(key?.source_note ?? ''); setDifficulty(exercise.difficulty); setResponseType(exercise.response_type); setVerified(false)
  }
  async function save() {
    const client = requireSupabase()
    const payload = { lesson_id: lessonId, title: title.trim(), problem: problem.trim(), response_type: responseType, difficulty }
    let id = exerciseId
    if (id) {
      const { error: updateError } = await client.from('learning_exercises').update(payload).eq('id', id)
      if (updateError) throw updateError
    } else {
      const { data, error: insertError } = await client.from('learning_exercises').insert(payload).select('id').single()
      if (insertError) throw insertError
      id = data.id
      setExerciseId(id)
    }
    const { error: keyError } = await client.from('learning_exercise_keys').upsert({
      exercise_id: id, solution: solution.trim(), source_note: sourceNote.trim(),
    }, { onConflict: 'exercise_id' })
    if (keyError) throw keyError
    setExerciseId(id)
    setVerified(false)
  }
  const savedExercise = exercises.find((item) => item.id === exerciseId)
  const savedKey = keys.find((item) => item.exercise_id === exerciseId)
  const exerciseNeedsSave = !savedExercise || !savedKey ||
    savedExercise.lesson_id !== lessonId || savedExercise.title !== title.trim() ||
    savedExercise.problem !== problem.trim() || savedExercise.difficulty !== difficulty ||
    savedExercise.response_type !== responseType ||
    savedKey.solution !== solution.trim() || savedKey.source_note !== sourceNote.trim()
  if (loading) return <section className="v2-panel"><h2>Đang tải bài tập...</h2></section>
  return <div className="admin-learning-grid"><section className="v2-panel"><h2>{exerciseId ? 'Sửa bài tập nháp' : 'Tạo bài tập nháp'}</h2>
    {error && <div className="v2-message v2-message-error" role="alert">{error}</div>}
    {notice && <div className="v2-message" role="status">{notice}</div>}
    <form className="v2-stack-form" onSubmit={(event: FormEvent) => { event.preventDefault(); void run(save, 'Đã lưu bài tập và lời giải ở trạng thái nháp.') }}>
      <label>Bài học<select required value={lessonId} onChange={(event) => { setLessonId(event.target.value); setVerified(false) }}><option value="">Chọn bài học</option>{lessons.map((lesson) => <option key={lesson.id} value={lesson.id}>
        {topics.find((topic) => topic.id === lesson.topic_id)?.code} · {lesson.title} ({lesson.status})</option>)}</select></label>
      <label>Tiêu đề<input required value={title} onChange={(event) => { setTitle(event.target.value); setVerified(false) }} /></label>
      <label>Đề bài<textarea required rows={5} maxLength={5000} value={problem} onChange={(event) => { setProblem(event.target.value); setVerified(false) }} /></label>
      <label>Hình thức trả lời<select value={responseType} onChange={(event) => { setResponseType(event.target.value as ExerciseResponseType); setVerified(false) }}><option value="essay">Tự luận</option><option value="short_answer">Trả lời ngắn</option></select></label>
      <label>Mức độ<select value={difficulty} onChange={(event) => { setDifficulty(event.target.value as Exercise['difficulty']); setVerified(false) }}><option>CB</option><option>TH</option><option>VD</option><option>NC</option></select></label>
      <label>Lời giải tham khảo<textarea required rows={7} maxLength={8000} value={solution} onChange={(event) => { setSolution(event.target.value); setVerified(false) }} /></label>
      <label>Ghi chú nguồn nội bộ<textarea maxLength={1000} value={sourceNote} onChange={(event) => { setSourceNote(event.target.value); setVerified(false) }} /></label>
      <button type="submit" className="admin-primary" disabled={busy}>Lưu nháp</button>
    </form>{exerciseId && <div className="admin-learning-approval">{exerciseNeedsSave && <p>Lưu nháp sau khi sửa rồi mới xác nhận kiểm chứng.</p>}<label><input type="checkbox" checked={verified} disabled={busy || exerciseNeedsSave} onChange={(event) => setVerified(event.target.checked)} /> Tôi đã kiểm tra điều kiện, nghiệm, đơn vị và lời giải độc lập.</label>
      <button type="button" className="admin-primary" disabled={busy || exerciseNeedsSave || !verified || savedExercise?.status !== 'draft'} onClick={() => void run(async () => {
        const { error: publishError } = await requireSupabase().rpc('admin_publish_exercise', { p_exercise_id: exerciseId })
        if (publishError) throw publishError
        setExerciseId(''); setVerified(false)
      }, 'Đã duyệt bài tập. Đề và lời giải đã khóa phiên bản.')}>Duyệt bài tập</button></div>}
    {problem && <div className="admin-learning-preview"><h3>Xem trước đề</h3><MathText text={problem} /></div>}
  </section><section className="v2-panel"><h2>Bài tập đã tạo</h2><ul className="admin-learning-list">{exercises.map((exercise) => <li key={exercise.id}><div><strong>{exercise.title}</strong><small>{lessons.find((lesson) => lesson.id === exercise.lesson_id)?.title} · {exerciseResponseLabels[exercise.response_type]} · {exercise.difficulty} · {exercise.status}</small></div>
      {exercise.status === 'draft' && <button type="button" className="admin-secondary" onClick={() => edit(exercise)}>Sửa/duyệt</button>}</li>)}</ul></section></div>
}
