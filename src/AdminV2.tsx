import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { BookOpen, Download, LogOut, RefreshCcw } from 'lucide-react'
import { siteConfig } from './config/site.config'
import { learningPlanByMinutes, studentStatusLabels } from './config/learning-plan.config'
import { scheduleOptions } from './config/schedule.config'
import { getProgress } from './lib/progress'
import {
  addLearningSession, addTeacherNote, addTopicAssessment, createManualStudent,
  createStudentAccount, getStudentBundle, getStudentProfile, listAllLearningSessions,
  listStudentProfiles, resetStudentPassword, setStudentStatus, updateLearningGoal, updateStudentProfile, updateTeacherNote,
  type LearningSessionRow, type StudentBundle, type StudentProfileRow, type StudentStatus,
  type TeacherNoteRow,
} from './lib/student-api'
import { suggestUsername, usernamePattern } from './lib/student-identity'
import AdminLearning from './AdminLearning'
import AdminStudentPractice from './AdminStudentPractice'
import './admin-v2.css'

type AdminView = 'students' | 'progress' | 'notes'
type DetailTab = 'overview' | 'survey' | 'skills' | 'learning' | 'practice' | 'progress' | 'notes'
const detailTabs: { id: DetailTab; label: string }[] = [
  { id: 'overview', label: 'Tổng quan' }, { id: 'survey', label: 'Khảo sát đầu vào' },
  { id: 'skills', label: 'Năng lực học tập' }, { id: 'learning', label: 'Lộ trình' },
  { id: 'practice', label: 'Bài luyện & lỗi sai' },
  { id: 'progress', label: 'Tiến độ' }, { id: 'notes', label: 'Nhận xét' },
]

function formatDate(value: string | null, withTime = false) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(new Date(value))
}

function todayInVietnam() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

function formatDays(days: string[]) {
  return days.map((day) => scheduleOptions.find((option) => option.id === day)?.label ?? day).join(', ') || 'Chưa có lịch'
}

function StatusBadge({ status }: { status: StudentStatus }) {
  return <span className={`v2-status v2-status-${status}`}>{studentStatusLabels[status]}</span>
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return <div className="v2-stat"><span>{label}</span><strong>{value}</strong>{hint && <small>{hint}</small>}</div>
}

function Message({ text, error = false }: { text: string; error?: boolean }) {
  return <div className={error ? 'v2-message v2-message-error' : 'v2-message'} role={error ? 'alert' : 'status'}>{text}</div>
}

type AccountCredentials = { username: string; password: string; studentCode: string }

function CredentialsCard({ credentials, onDismiss }: {
  credentials: AccountCredentials; onDismiss: () => void
}) {
  const [copyMessage, setCopyMessage] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(`Mã học sinh: ${credentials.studentCode}\nTên đăng nhập: ${credentials.username}\nMật khẩu tạm: ${credentials.password}`)
      setCopyMessage('Đã sao chép. Hãy gửi riêng cho đúng học sinh.')
    } catch { setCopyMessage('Không sao chép được; anh có thể chọn và sao chép thủ công.') }
  }
  return <section className="v2-panel v2-credentials" aria-label="Thông tin tài khoản vừa cấp"><h2>Thông tin chỉ hiện lần này</h2><p>Mã học sinh: <strong>{credentials.studentCode}</strong></p><p>Tên đăng nhập: <strong>{credentials.username}</strong></p><p>Mật khẩu tạm: <code>{credentials.password}</code></p><p>Học sinh sẽ đổi mật khẩu ở lần đăng nhập tiếp theo. Không ghi mật khẩu vào Excel hoặc báo cáo.</p><div className="v2-actions"><button type="button" className="admin-primary" onClick={() => void copy()}>Sao chép để gửi riêng</button><button type="button" className="admin-secondary" onClick={onDismiss}>Đã lưu an toàn</button></div>{copyMessage && <Message text={copyMessage} />}</section>
}

export function AdminNavigation() {
  const path = window.location.pathname
  const items = [
    { label: 'Tổng quan lớp học', href: '/admin', active: path === '/admin' },
    { label: 'Quản lý khảo sát', href: '/admin#surveys', active: false },
    { label: 'Quản lý học sinh', href: '/admin/students', active: path.startsWith('/admin/students') },
    { label: 'Học liệu Toán 9', href: '/admin/content', active: path === '/admin/content' },
    { label: 'Theo dõi tiến độ', href: '/admin/progress', active: path === '/admin/progress' },
    { label: 'Nhận xét học sinh', href: '/admin/notes', active: path === '/admin/notes' },
    { label: 'Cài đặt', href: '/admin#settings', active: false },
  ]
  return <nav className="v2-admin-nav" aria-label="Khu vực quản trị K12"><div>{items.map((item) =>
    <a key={item.label} href={item.href} aria-current={item.active ? 'page' : undefined}>{item.label}</a>,
  )}</div></nav>
}

function exportStudentCsv(rows: StudentProfileRow[], sessions: LearningSessionRow[]) {
  const escape = (value: unknown) => {
    const text = String(value ?? '')
    const safe = /^[\s]*[=+@-]/.test(text) ? `'${text}` : text
    return `"${safe.replaceAll('"', '""')}"`
  }
  const data = [
    ['Mã học sinh', 'Nickname', 'Trạng thái', 'Điểm Toán tự đánh giá ban đầu', 'Phút mục tiêu ban đầu', 'Ngày tham gia', 'Ngày học thực tế', 'Phút học thực tế', 'Bài tập hoàn thành', 'Hoạt động gần nhất'],
    ...rows.map((row) => {
      const progress = getProgress(sessions.filter((session) => session.profile_id === row.id), [], row.joined_at)
      return [row.student_code, row.nickname, studentStatusLabels[row.status], row.baseline_math_score ?? '',
        row.baseline_daily_minutes, row.joined_at ?? '', progress.daysStudied, progress.totalMinutes,
        progress.completedExercises, progress.lastStudyDate ?? '']
    }),
  ]
  const csv = '\uFEFF' + data.map((row) => row.map(escape).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `k12-hoc-sinh-${new Date().toISOString().slice(0, 10)}.csv`
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function StudentList({ view }: { view: AdminView }) {
  const [profiles, setProfiles] = useState<StudentProfileRow[]>([])
  const [sessions, setSessions] = useState<LearningSessionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('recent')
  const [nickname, setNickname] = useState('')
  const [fullName, setFullName] = useState('')
  const [manualUsername, setManualUsername] = useState('')
  const [manualUsernameEdited, setManualUsernameEdited] = useState(false)
  const [manualConsent, setManualConsent] = useState(false)
  const [createdProfileId, setCreatedProfileId] = useState<string | null>(null)
  const [credentials, setCredentials] = useState<AccountCredentials | null>(null)
  const [minutes, setMinutes] = useState<10 | 15 | 20>(10)
  const [creating, setCreating] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [nextProfiles, nextSessions] = await Promise.all([listStudentProfiles(), listAllLearningSessions()])
      setProfiles(nextProfiles)
      setSessions(nextSessions)
    } catch {
      setError('Chưa tải được dữ liệu V2. Kiểm tra migration và quyền truy cập trên Supabase K12.')
    } finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  const visible = useMemo(() => {
    const query = search.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    return profiles.filter((row) => {
      const value = `${row.nickname} ${row.student_code} ${row.full_name ?? ''}`
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      return (!query || value.includes(query)) && (!status || row.status === status)
    }).sort((a, b) => {
      if (sort === 'code') return a.student_code.localeCompare(b.student_code)
      if (sort === 'activity') {
        const latest = (id: string) => sessions.find((session) => session.profile_id === id)?.study_date ?? ''
        return latest(b.id).localeCompare(latest(a.id))
      }
      return b.created_at.localeCompare(a.created_at)
    })
  }, [profiles, sessions, search, status, sort])

  async function createStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (creating || !nickname.trim() || !usernamePattern.test(manualUsername.trim().toLowerCase()) || !manualConsent) return
    setCreating(true)
    setError('')
    try {
      const id = createdProfileId ?? await createManualStudent(nickname, minutes, fullName)
      setCreatedProfileId(id)
      const result = await createStudentAccount(id, manualUsername, manualConsent)
      setCredentials(result)
      setCreatedProfileId(null)
      setNickname(''); setFullName(''); setManualUsername(''); setManualConsent(false)
      setManualUsernameEdited(false)
      await load()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa tạo được tài khoản.') }
    finally { setCreating(false) }
  }

  const title = view === 'progress' ? 'Theo dõi tiến độ' : view === 'notes' ? 'Nhận xét học sinh' : 'Quản lý học sinh'
  const description = view === 'progress'
    ? 'Chỉ tính các buổi học thực tế đã được ghi nhận, không tính thời gian mở website.'
    : view === 'notes' ? 'Mở hồ sơ từng em để viết nhận xét nội bộ hoặc chia sẻ với học sinh.'
      : 'Duyệt kết quả khảo sát, tạo tài khoản bằng username và theo dõi từng em.'
  return <>
    <div className="v2-page-heading"><div><span className="admin-eyebrow">K12 · HỒ SƠ HỌC TẬP</span><h1>{title}</h1><p>{description}</p></div><button type="button" className="admin-secondary" onClick={() => void load()} disabled={loading}><RefreshCcw size={17} /> Làm mới</button></div>
    {error && <Message text={error} error />}
    <div className="v2-stats-grid">
      <Stat label="Hồ sơ" value={profiles.length} />
      <Stat label="Đang học" value={profiles.filter((row) => row.status === 'active').length} />
      <Stat label="Chờ kích hoạt" value={profiles.filter((row) => row.status === 'pending').length} />
      <Stat label="Tạm khóa" value={profiles.filter((row) => row.status === 'suspended').length} />
    </div>
    {credentials && <CredentialsCard credentials={credentials} onDismiss={() => setCredentials(null)} />}
    {createdProfileId && <p className="v2-hint">Hồ sơ đã tạo nhưng tài khoản chưa hoàn tất. <a href={`/admin/students/${createdProfileId}`}>Mở hồ sơ để kiểm tra</a>.</p>}
    {view === 'students' && <section className="v2-panel" aria-labelledby="manual-heading"><h2 id="manual-heading">Thêm học sinh chưa khảo sát</h2><p>Hệ thống tự cấp mã học sinh, tạo mật khẩu riêng và để tài khoản ở trạng thái chờ đổi mật khẩu.</p><form className="v2-manual-form" onSubmit={createStudent}>
      <label>Nickname<input value={nickname} maxLength={60} required onChange={(event) => { const value = event.target.value; setNickname(value); if (!manualUsernameEdited) setManualUsername(suggestUsername(value)) }} /></label>
      <label>Họ tên (không bắt buộc)<input value={fullName} maxLength={120} onChange={(event) => setFullName(event.target.value)} /></label>
      <label>Username<input value={manualUsername} minLength={3} maxLength={24} pattern="[a-z][a-z0-9_]{2,23}" required autoCapitalize="none" onChange={(event) => { setManualUsernameEdited(true); setManualUsername(event.target.value.toLowerCase()) }} /></label>
      <label>Mục tiêu ban đầu<select value={minutes} onChange={(event) => setMinutes(Number(event.target.value) as 10 | 15 | 20)}><option value={10}>10 phút/ngày</option><option value={15}>15 phút/ngày</option><option value={20}>20 phút/ngày</option></select></label>
      <label className="v2-check"><input type="checkbox" checked={manualConsent} onChange={(event) => setManualConsent(event.target.checked)} /> Anh xác nhận đã thông báo mục đích sử dụng dữ liệu và nhận sự đồng ý phù hợp.</label>
      <button type="submit" className="admin-primary" disabled={creating || !manualConsent}>{creating ? 'Đang tạo...' : 'Tạo hồ sơ và tài khoản'}</button>
    </form></section>}
    <section className="v2-panel" aria-labelledby="student-list-heading"><div className="v2-section-head"><div><h2 id="student-list-heading">Danh sách học sinh</h2><p>{visible.length} / {profiles.length} hồ sơ</p></div><button type="button" className="admin-secondary" onClick={() => exportStudentCsv(visible, sessions)} disabled={!visible.length}><Download size={16} /> Xuất báo cáo CSV</button></div>
      <div className="v2-filters"><label>Tìm nickname hoặc mã<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm học sinh..." /></label><label>Trạng thái<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Tất cả</option>{Object.entries(studentStatusLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label><label>Sắp xếp<select value={sort} onChange={(event) => setSort(event.target.value)}><option value="recent">Mới nhất</option><option value="code">Mã học sinh</option><option value="activity">Hoạt động gần nhất</option></select></label></div>
      {loading ? <p className="v2-empty">Đang tải hồ sơ...</p> : visible.length === 0 ? <p className="v2-empty">Chưa có hồ sơ phù hợp.</p> : <div className="v2-student-list">{visible.map((row) => {
        const progress = getProgress(sessions.filter((session) => session.profile_id === row.id), [], row.joined_at)
        const destination = `/admin/students/${row.id}${view === 'notes' ? '?tab=notes' : view === 'progress' ? '?tab=progress' : ''}`
        return <article className="v2-student-row" key={row.id}><div><span className="v2-code">{row.student_code}</span><h3>{row.nickname}</h3><StatusBadge status={row.status} /></div><div className="v2-student-metrics"><span>Điểm đầu vào: {row.baseline_math_score === null ? 'Chưa khảo sát' : `${row.baseline_math_score}/10`}</span><span>Mục tiêu ban đầu: {row.baseline_daily_minutes} phút</span><span>Ngày tham gia: {formatDate(row.joined_at)}</span><span>Học thực tế: {progress.hasRealData ? `${progress.daysStudied} ngày · ${progress.totalMinutes} phút` : 'Chưa có dữ liệu'}</span><span>Gần nhất: {progress.lastStudyDate ?? '—'}</span></div><a className="v2-open-link" href={destination}>{view === 'notes' ? 'Mở nhận xét' : 'Xem hồ sơ'}</a></article>
      })}</div>}
    </section>
  </>
}

function Field({ label, value }: { label: string; value: string | number | null | undefined }) {
  return <div className="v2-field"><dt>{label}</dt><dd>{value === null || value === undefined || value === '' ? '—' : value}</dd></div>
}

function StudentDetail({ profileId }: { profileId: string }) {
  const requested = new URLSearchParams(window.location.search).get('tab')
  const [tab, setTab] = useState<DetailTab>(detailTabs.some((item) => item.id === requested) ? requested as DetailTab : 'overview')
  const [bundle, setBundle] = useState<StudentBundle | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [username, setUsername] = useState('')
  const [consent, setConsent] = useState(false)
  const [credentials, setCredentials] = useState<AccountCredentials | null>(null)
  const [profileNickname, setProfileNickname] = useState('')
  const [profileFullName, setProfileFullName] = useState('')
  const [goalMinutes, setGoalMinutes] = useState<10 | 15 | 20>(10)
  const [shortGoal, setShortGoal] = useState('')
  const [longGoal, setLongGoal] = useState('')
  const [priorityTopics, setPriorityTopics] = useState('')
  const [sessionDate, setSessionDate] = useState(todayInVietnam())
  const [sessionMinutes, setSessionMinutes] = useState(10)
  const [sessionExercises, setSessionExercises] = useState(0)
  const [sessionScore, setSessionScore] = useState('')
  const [sessionTopic, setSessionTopic] = useState('')
  const [topicName, setTopicName] = useState('')
  const [topicScore, setTopicScore] = useState('')
  const [noteText, setNoteText] = useState('')
  const [noteVisibility, setNoteVisibility] = useState<'internal' | 'student'>('internal')
  const [editingNote, setEditingNote] = useState<TeacherNoteRow | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const profile = await getStudentProfile(profileId)
      const result = await getStudentBundle(profile)
      setBundle(result)
      setUsername(profile.username ?? suggestUsername(profile.nickname, profile.student_code))
      setConsent(Boolean(profile.consent_confirmed_at))
      setProfileNickname(profile.nickname)
      setProfileFullName(profile.full_name ?? '')
      if (result.goal) {
        setGoalMinutes(result.goal.target_minutes)
        setShortGoal(result.goal.short_term_goal)
        setLongGoal(result.goal.long_term_goal)
        setPriorityTopics(result.goal.priority_topics.join(', '))
      }
    } catch { setError('Không tải được hồ sơ. Kiểm tra migration, quyền Admin hoặc mã hồ sơ.') }
    finally { setLoading(false) }
  }, [profileId])
  useEffect(() => { void load() }, [load])

  function selectTab(next: DetailTab) {
    setTab(next)
    window.history.replaceState(null, '', `/admin/students/${profileId}?tab=${next}`)
  }

  async function action(operation: () => Promise<unknown>, success: string): Promise<boolean> {
    if (busy) return false
    setBusy(true); setError(''); setMessage('')
    try { await operation(); setMessage((previous) => previous || success); await load(); return true }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa lưu được thay đổi.'); return false }
    finally { setBusy(false) }
  }

  if (loading && !bundle) return <p className="v2-empty">Đang tải hồ sơ học sinh...</p>
  if (!bundle) return <Message text={error || 'Không tìm thấy hồ sơ.'} error />
  const { profile, goal, survey, sessions, topics, notes } = bundle
  const progress = getProgress(sessions, topics, profile.joined_at)
  const plan = goal ? learningPlanByMinutes[goal.target_minutes] : null
  return <>
    <div className="v2-page-heading"><div><a className="v2-back-link" href="/admin/students">← Danh sách học sinh</a><span className="admin-eyebrow">{profile.student_code}</span><h1>{profile.nickname}</h1><p>Hồ sơ học tập cá nhân · {profile.full_name || 'Chưa thêm họ tên'}</p></div><StatusBadge status={profile.status} /></div>
    {error && <Message text={error} error />}{message && <Message text={message} />}
    {tab === 'overview' && credentials && <CredentialsCard credentials={credentials} onDismiss={() => setCredentials(null)} />}
    <nav className="v2-detail-tabs" aria-label="Hồ sơ học sinh">{detailTabs.map((item) => <button key={item.id} type="button" aria-current={tab === item.id ? 'page' : undefined} onClick={() => selectTab(item.id)}>{item.label}</button>)}</nav>

    {tab === 'practice' && <AdminStudentPractice profileId={profile.id} />}

    {tab === 'overview' && <div className="v2-detail-grid"><section className="v2-panel"><h2>Thông tin học sinh</h2><dl className="v2-field-grid"><Field label="Mã học sinh" value={profile.student_code} /><Field label="Nickname" value={profile.nickname} /><Field label="Họ tên" value={profile.full_name} /><Field label="Username" value={profile.username} /><Field label="Khảo sát liên kết" value={profile.survey_id ? 'Đã liên kết' : 'Thêm thủ công'} /><Field label="Tài khoản Auth" value={profile.auth_user_id ? 'Đã liên kết' : 'Chưa liên kết'} /><Field label="Cần đổi mật khẩu" value={profile.must_change_password ? 'Có' : 'Không'} /><Field label="Ngày tham gia" value={formatDate(profile.joined_at)} /></dl><div className="v2-actions">{profile.status === 'active' && <button type="button" className="admin-secondary" disabled={busy} onClick={() => void action(() => setStudentStatus(profile.id, 'suspended'), 'Đã tạm khóa tài khoản. RLS sẽ chặn dữ liệu được bảo vệ.')}>Tạm khóa</button>}{(profile.status === 'suspended' || profile.status === 'withdrawn') && <button type="button" className="admin-primary" disabled={busy} onClick={() => void action(() => setStudentStatus(profile.id, 'active'), 'Đã kích hoạt lại tài khoản.')}>Kích hoạt lại</button>}{profile.status !== 'withdrawn' && <button type="button" className="admin-secondary" disabled={busy} onClick={() => void action(() => setStudentStatus(profile.id, 'withdrawn'), 'Đã chuyển sang ngừng học; dữ liệu vẫn được giữ.')}>Ngừng học</button>}</div></section>
      <section className="v2-panel"><h2>Tài khoản học sinh</h2>{!profile.auth_user_id ? <form className="v2-stack-form" onSubmit={(event) => { event.preventDefault(); void action(async () => { const result = await createStudentAccount(profile.id, username, consent); setCredentials(result) }, 'Đã tạo tài khoản. Mật khẩu chỉ hiện trong thẻ phía trên.') }}><p>Hệ thống tạo mật khẩu ngẫu nhiên riêng. Tài khoản chỉ xem được dữ liệu học tập sau khi em đổi mật khẩu.</p><label>Username<input required minLength={3} maxLength={24} pattern="[a-z][a-z0-9_]{2,23}" autoCapitalize="none" readOnly={Boolean(profile.username)} value={username} onChange={(event) => setUsername(event.target.value.toLowerCase())} /></label><label className="v2-check"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /> Anh xác nhận đã thông báo mục đích sử dụng dữ liệu và nhận sự đồng ý phù hợp.</label><button className="admin-primary" type="submit" disabled={busy || !consent}>Tạo tài khoản</button></form> : <><p>Username: <strong>{profile.username ?? 'Tài khoản email cũ cần chuyển đổi có kiểm soát'}</strong>. Anh không thể xem mật khẩu hiện tại.</p>{profile.status !== 'withdrawn' && profile.username && <button type="button" className="admin-secondary" disabled={busy} onClick={() => void action(async () => { const result = await resetStudentPassword(profile.id); setCredentials(result) }, 'Đã cấp lại mật khẩu. Mật khẩu chỉ hiện trong thẻ phía trên.')}>Cấp lại mật khẩu</button>}</>}</section>
    </div>}

    {tab === 'overview' && <section className="v2-panel"><h2>Chỉnh thông tin hồ sơ</h2><p>Điều chỉnh thông tin hiển thị; câu trả lời khảo sát gốc và liên kết tài khoản vẫn được giữ nguyên.</p><form className="v2-stack-form" onSubmit={(event) => { event.preventDefault(); void action(() => updateStudentProfile(profile.id, profileNickname, profileFullName), 'Đã cập nhật hồ sơ.') }}><label>Nickname<input required maxLength={60} value={profileNickname} onChange={(event) => setProfileNickname(event.target.value)} /></label><label>Họ tên (không bắt buộc)<input maxLength={120} value={profileFullName} onChange={(event) => setProfileFullName(event.target.value)} /></label><button className="admin-primary" type="submit" disabled={busy}>Lưu hồ sơ</button></form></section>}

    {tab === 'survey' && <section className="v2-panel"><h2>Khảo sát đầu vào gốc</h2>{!survey ? <p className="v2-empty">Hồ sơ này được thêm thủ công, chưa có khảo sát liên kết.</p> : <dl className="v2-field-grid"><Field label="Nickname" value={survey.nickname} /><Field label="Điểm Toán tự đánh giá" value={`${survey.math_score}/10`} /><Field label="Thời lượng đã chọn" value={`${survey.daily_study_minutes} phút/ngày`} /><Field label="Lịch học" value={survey.schedule_undecided ? survey.schedule_note || 'Chưa quyết định' : formatDays(survey.available_days)} /><Field label="Kiến thức tự nhận còn yếu" value={survey.weak_math_topics.join(', ')} /><Field label="Kiến thức khác" value={survey.other_math_topic} /><Field label="Khó khăn học tập" value={survey.learning_difficulties.join(', ')} /><Field label="Khó khăn khác" value={survey.other_difficulty} /><Field label="Chia sẻ thêm" value={survey.additional_note} /><Field label="Câu nói của em" value={survey.recruitment_statement} /><Field label="Thời gian gửi" value={formatDate(survey.created_at, true)} /></dl>}<p className="v2-hint">Khảo sát gốc được giữ nguyên để đối chiếu; thay đổi mục tiêu ở tab Lộ trình không sửa dữ liệu này.</p></section>}

    {tab === 'skills' && <div className="v2-detail-grid"><section className="v2-panel"><h2>Chủ đề cần ưu tiên</h2><p>Gợi ý từ phần học sinh tự nhận trong khảo sát, chưa phải điểm đánh giá năng lực.</p>{goal?.priority_topics.length ? <div className="v2-chip-list">{goal.priority_topics.map((topic) => <span key={topic}>{topic}</span>)}</div> : <p className="v2-empty">Chưa chọn chủ đề ưu tiên.</p>}</section><section className="v2-panel"><h2>Đánh giá thực tế theo chủ đề</h2>{topics.length ? <ul className="v2-simple-list">{topics.map((item) => <li key={item.id}><strong>{item.topic}</strong><span>{item.assessed_score}/10 · {formatDate(item.assessed_at)}</span></li>)}</ul> : <p className="v2-empty">Chưa có dữ liệu đánh giá thực tế.</p>}<form className="v2-stack-form" onSubmit={(event) => { event.preventDefault(); void (async () => { if (await action(() => addTopicAssessment({ profile_id: profile.id, topic: topicName.trim(), assessed_score: Number(topicScore) }), 'Đã lưu đánh giá thực tế.')) { setTopicName(''); setTopicScore('') } })() }}><h3>Ghi đánh giá thực tế</h3><label>Chủ đề<input value={topicName} maxLength={150} required onChange={(event) => setTopicName(event.target.value)} /></label><label>Điểm đánh giá / 10<input type="number" min={0} max={10} step={0.25} value={topicScore} required onChange={(event) => setTopicScore(event.target.value)} /></label><button type="submit" className="admin-primary" disabled={busy}>Lưu đánh giá</button></form></section></div>}

    {tab === 'learning' && <div className="v2-detail-grid"><section className="v2-panel"><h2>Khung lộ trình</h2>{plan ? <><p>Mục tiêu hiện tại: {goal?.target_minutes} phút/ngày. Đây là phân bổ dự kiến, chưa phải bài học đã giao.</p><dl className="v2-field-grid"><Field label="Lý thuyết" value={`${plan.theory} phút`} /><Field label="Trắc nghiệm" value={`${plan.quiz} phút`} /><Field label="Bài tập" value={`${plan.exercise} phút`} /><Field label="Tổng kết" value={`${plan.review} phút`} /></dl></> : <p className="v2-empty">Chưa thiết lập mục tiêu.</p>}<p className="v2-hint">Bài đã giao và điểm trắc nghiệm thực tế nằm ở tab Bài luyện & lỗi sai.</p></section><section className="v2-panel"><h2>Chỉnh mục tiêu học tập</h2><form className="v2-stack-form" onSubmit={(event) => { event.preventDefault(); if (!goal) return; void action(() => updateLearningGoal(goal.id, { target_minutes: goalMinutes, short_term_goal: shortGoal.trim(), long_term_goal: longGoal.trim(), priority_topics: priorityTopics.split(',').map((topic) => topic.trim()).filter(Boolean) }), 'Đã lưu mục tiêu học tập.') }}><label>Phút luyện tập mỗi ngày<select value={goalMinutes} onChange={(event) => setGoalMinutes(Number(event.target.value) as 10 | 15 | 20)}><option value={10}>10 phút</option><option value={15}>15 phút</option><option value={20}>20 phút</option></select></label><label>Mục tiêu ngắn hạn<textarea rows={3} maxLength={500} value={shortGoal} onChange={(event) => setShortGoal(event.target.value)} /></label><label>Mục tiêu dài hạn<textarea rows={3} maxLength={1000} value={longGoal} onChange={(event) => setLongGoal(event.target.value)} /></label><label>Chủ đề ưu tiên, cách nhau bằng dấu phẩy<textarea rows={3} value={priorityTopics} onChange={(event) => setPriorityTopics(event.target.value)} /></label><button type="submit" className="admin-primary" disabled={busy || !goal}>Lưu mục tiêu</button></form></section></div>}

    {tab === 'progress' && <><div className="v2-stats-grid"><Stat label="Ngày học thực tế" value={progress.hasRealData ? progress.daysStudied : '—'} /><Stat label="Phút luyện tập" value={progress.hasRealData ? progress.totalMinutes : '—'} /><Stat label="Bài tập hoàn thành" value={progress.hasRealData ? progress.completedExercises : '—'} /><Stat label="Chuỗi ngày hiện tại" value={progress.hasRealData ? progress.streak : '—'} /></div><section className="v2-panel"><h2>Tiến độ thực tế</h2>{progress.hasRealData ? <><p>Đạt mục tiêu {progress.completedGoalDays} ngày · Tỷ lệ từ ngày tham gia: {progress.dailyGoalRate === null ? '—' : `${Math.round(progress.dailyGoalRate * 100)}%`}. Điểm luyện tập trung bình: {progress.averageQuizScore === null ? 'Chưa có' : progress.averageQuizScore.toFixed(2)}.</p><p>7 ngày gần đây: {progress.last7DaysMinutes} phút · 30 ngày gần đây: {progress.last30DaysMinutes} phút.</p><ul className="v2-simple-list">{progress.days.map((day) => <li key={day.date}><strong>{day.date}</strong><span>{day.minutes} phút · {day.completedExercises} bài tập · {day.goalReached ? 'Đạt mục tiêu' : 'Chưa đạt mục tiêu'}</span></li>)}</ul></> : <p className="v2-empty">Chưa có dữ liệu học tập thực tế. Thời gian mở tab không được tính là giờ học.</p>}</section><section className="v2-panel"><h2>Ghi buổi học thực tế</h2><p>Chỉ ghi sau khi buổi học đã diễn ra. Học sinh không thể tự xác nhận thời gian hoặc điểm.</p><form className="v2-session-form" onSubmit={(event) => { event.preventDefault(); void action(() => addLearningSession({ profile_id: profile.id, study_date: sessionDate, duration_minutes: sessionMinutes, completed_exercises: sessionExercises, quiz_score: sessionScore ? Number(sessionScore) : null, topic: sessionTopic.trim() || null }), 'Đã ghi buổi học thực tế.') }}><label>Ngày học (giờ Việt Nam)<input type="date" value={sessionDate} max={todayInVietnam()} required onChange={(event) => setSessionDate(event.target.value)} /></label><label>Số phút thực học<input type="number" min={1} max={180} required value={sessionMinutes} onChange={(event) => setSessionMinutes(Number(event.target.value))} /></label><label>Bài tập hoàn thành<input type="number" min={0} max={500} required value={sessionExercises} onChange={(event) => setSessionExercises(Number(event.target.value))} /></label><label>Điểm trắc nghiệm thực tế (nếu có)<input type="number" min={0} max={10} step={0.25} value={sessionScore} onChange={(event) => setSessionScore(event.target.value)} /></label><label>Chủ đề (nếu có)<input value={sessionTopic} maxLength={150} onChange={(event) => setSessionTopic(event.target.value)} /></label><button type="submit" className="admin-primary" disabled={busy}>Ghi buổi học</button></form></section></>}

    {tab === 'notes' && <section className="v2-panel"><h2>Nhận xét của anh</h2><p>“Nội bộ” chỉ Admin đọc được. “Cho học sinh xem” xuất hiện trong trang cá nhân của em.</p>{notes.length ? <div className="v2-notes-list">{notes.map((note) => <article key={note.id}><div className="v2-section-head"><span className={note.visibility === 'internal' ? 'v2-note-private' : 'v2-note-public'}>{note.visibility === 'internal' ? 'Nội bộ' : 'Cho học sinh xem'}</span><small>{formatDate(note.created_at, true)}</small></div>{editingNote?.id === note.id ? <form className="v2-stack-form" onSubmit={(event) => { event.preventDefault(); void (async () => { if (await action(() => updateTeacherNote(note.id, noteText, noteVisibility), 'Đã cập nhật nhận xét.')) { setEditingNote(null); setNoteText('') } })() }}><textarea rows={4} value={noteText} maxLength={3000} required onChange={(event) => setNoteText(event.target.value)} /><select value={noteVisibility} onChange={(event) => setNoteVisibility(event.target.value as 'internal' | 'student')}><option value="internal">Nội bộ</option><option value="student">Cho học sinh xem</option></select><button type="submit" className="admin-primary" disabled={busy}>Lưu chỉnh sửa</button></form> : <><p>{note.content}</p><button type="button" className="v2-text-button" onClick={() => { setEditingNote(note); setNoteText(note.content); setNoteVisibility(note.visibility) }}>Chỉnh sửa</button></>}</article>)}</div> : <p className="v2-empty">Chưa có nhận xét.</p>}<form className="v2-stack-form" onSubmit={(event) => { event.preventDefault(); void (async () => { if (await action(() => addTeacherNote(profile.id, noteText, noteVisibility), 'Đã lưu nhận xét.')) setNoteText('') })() }}><h3>Thêm nhận xét</h3><label>Nội dung<textarea rows={4} value={noteText} maxLength={3000} required onChange={(event) => setNoteText(event.target.value)} /></label><label>Quyền xem<select value={noteVisibility} onChange={(event) => setNoteVisibility(event.target.value as 'internal' | 'student')}><option value="internal">Chỉ Admin (nội bộ)</option><option value="student">Cho học sinh xem</option></select></label><button type="submit" className="admin-primary" disabled={busy}>Lưu nhận xét</button></form></section>}
  </>
}

export function AdminV2App({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const path = window.location.pathname.replace(/\/$/, '')
  const profileId = path.startsWith('/admin/students/') ? path.split('/')[3] : null
  const view: AdminView = path === '/admin/progress' ? 'progress' : path === '/admin/notes' ? 'notes' : 'students'
  return <div className="admin-shell"><header className="admin-header"><div className="admin-header-inner"><div className="admin-brand"><BookOpen size={20} /><span>{siteConfig.name} <b>{siteConfig.course}</b></span></div><div className="admin-header-actions"><span className="admin-email">{email}</span><button type="button" onClick={onSignOut}><LogOut size={17} /> Đăng xuất</button></div></div></header><AdminNavigation /><main className="admin-main">{path === '/admin/content' ? <AdminLearning /> : profileId ? <StudentDetail profileId={profileId} /> : <StudentList view={view} />}</main></div>
}
