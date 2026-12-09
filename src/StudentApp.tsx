import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { BookOpen, ChartNoAxesCombined, Home, LogOut, UserRound } from 'lucide-react'
import { siteConfig } from './config/site.config'
import { learningPlanByMinutes } from './config/learning-plan.config'
import { scheduleOptions } from './config/schedule.config'
import { getProgress } from './lib/progress'
import { getMyProfile, getStudentAccessState, getStudentBundle, setStudentPassword, type StudentBundle } from './lib/student-api'
import { studentEmail } from './lib/student-identity'
import { requireSupabase, supabase } from './lib/supabase'
import './student.css'

type StudentRoute = 'home' | 'learning' | 'progress' | 'profile' | 'login' | 'reset' | 'set-password'
type AccessState = 'loading' | 'guest' | 'active' | 'change_password' | 'restricted' | 'error'
const routeByPath: Record<string, StudentRoute> = {
  '/student': 'home', '/student/learning': 'learning', '/student/progress': 'progress',
  '/student/profile': 'profile', '/student/login': 'login',
  '/student/reset-password': 'reset', '/student/set-password': 'set-password',
}
const path = window.location.pathname.replace(/\/$/, '') || '/student'
const route = routeByPath[path] ?? 'home'

function vnDate(value: string | null) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(value))
}

function Notice({ children, error = false }: { children: React.ReactNode; error?: boolean }) {
  return <div className={error ? 'student-notice student-notice-error' : 'student-notice'} role={error ? 'alert' : 'status'}>{children}</div>
}

function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className="student-auth-page"><header className="student-auth-header"><a href="/" aria-label="Về trang khảo sát"><BookOpen size={22} /> {siteConfig.name}</a></header><main className="student-auth-card">{children}</main></div>
}

function StudentLogin() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    try {
      const client = requireSupabase()
      const { data, error: authError } = await client.auth.signInWithPassword({
        email: studentEmail(username), password,
      })
      if (authError || !data.user) throw new Error('Tên đăng nhập hoặc mật khẩu chưa đúng.')
      const access = await getStudentAccessState()
      if (access === 'change_password') { window.location.assign('/student/set-password'); return }
      if (access !== 'active') {
        await client.auth.signOut({ scope: 'local' })
        throw new Error('Tài khoản chưa sẵn sàng hoặc đã tạm khóa. Em liên hệ anh nhé.')
      }
      window.location.assign('/student')
    } catch (cause) {
      setError(cause instanceof Error && cause.message.startsWith('Tài khoản')
        ? cause.message : 'Tên đăng nhập hoặc mật khẩu chưa đúng. Em thử lại nhé.')
    }
    finally { setBusy(false); setPassword('') }
  }
  return <AuthLayout><span className="student-kicker">GÓC HỌC TẬP K12</span><h1>Chào em, vào lớp nào!</h1><p>Nhập tên đăng nhập và mật khẩu anh đã gửi riêng cho em.</p><form className="student-auth-form" onSubmit={signIn}><label>Tên đăng nhập<input autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} /></label><label>Mật khẩu<input type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label><button type="button" className="student-small-link" onClick={() => setShowPassword((value) => !value)}>{showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}</button>{error && <Notice error>{error}</Notice>}<button type="submit" disabled={busy}>{busy ? 'Đang đăng nhập...' : 'Đăng nhập'}</button></form>{new URLSearchParams(window.location.search).has('changed') && <Notice>Đã đổi mật khẩu. Em đăng nhập lại bằng mật khẩu mới nhé.</Notice>}<a className="student-small-link" href="/student/reset-password">Quên mật khẩu?</a><p className="student-privacy-short">Thông tin học tập chỉ dành cho em và người quản lý lớp. Nếu cần chỉnh sửa hoặc yêu cầu xóa, hãy liên hệ anh qua kênh liên lạc của lớp.</p></AuthLayout>
}

function ResetPassword() {
  return <AuthLayout><span className="student-kicker">TÀI KHOẢN HỌC SINH</span><h1>Quên mật khẩu?</h1><p>Em liên hệ trực tiếp với anh qua kênh liên lạc của lớp. Sau khi xác minh đúng em, anh sẽ cấp mật khẩu mới và gửi riêng cho em.</p><p>Em sẽ đổi mật khẩu đó ngay khi đăng nhập. Website không yêu cầu email hay số điện thoại.</p><a className="student-small-link" href="/student/login">← Quay lại đăng nhập</a></AuthLayout>
}

function SetPassword() {
  const [access, setAccess] = useState<'checking' | 'ready' | 'missing'>('checking')
  const [currentPassword, setCurrentPassword] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!supabase) { setAccess('missing'); return }
    let active = true
    void supabase.auth.getUser().then(async ({ data }) => {
      const state = data.user ? await getStudentAccessState() : 'blocked'
      if (active) setAccess(state === 'blocked' ? 'missing' : 'ready')
    })
      .catch(() => { if (active) setAccess('missing') })
    return () => { active = false }
  }, [])
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (password !== confirmation) { setError('Hai lần nhập mật khẩu chưa khớp.'); return }
    if (password.length < 10 || password.length > 128) { setError('Mật khẩu cần từ 10 đến 128 ký tự.'); return }
    setBusy(true); setError('')
    try {
      await setStudentPassword(currentPassword, password)
      await requireSupabase().auth.signOut({ scope: 'local' })
      window.location.assign('/student/login?changed=1')
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa đặt được mật khẩu. Em thử lại nhé.') }
    finally { setBusy(false); setCurrentPassword(''); setPassword(''); setConfirmation('') }
  }
  return <AuthLayout><span className="student-kicker">BẢO VỆ TÀI KHOẢN</span><h1>Đổi mật khẩu của em</h1>{access === 'checking' ? <p>Đang kiểm tra phiên đăng nhập...</p> : access === 'missing' ? <><Notice error>Phiên đăng nhập không hợp lệ hoặc tài khoản đã bị khóa. Em liên hệ anh nếu cần cấp lại mật khẩu.</Notice><a href="/student/login">Quay lại đăng nhập</a></> : <><p>Nhập mật khẩu đang dùng rồi chọn mật khẩu riêng từ 10 ký tự. Sau khi lưu, em đăng nhập lại.</p><form className="student-auth-form" onSubmit={save}><label>Mật khẩu hiện tại<input type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label><label>Mật khẩu mới<input type="password" autoComplete="new-password" minLength={10} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} /></label><label>Nhập lại mật khẩu<input type="password" autoComplete="new-password" minLength={10} maxLength={128} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>{error && <Notice error>{error}</Notice>}<button disabled={busy} type="submit">{busy ? 'Đang lưu...' : 'Đổi mật khẩu'}</button></form></>}</AuthLayout>
}

function StudentNav() {
  const items = [
    { href: '/student', label: 'Trang chủ', icon: Home, id: 'home' },
    { href: '/student/learning', label: 'Học tập', icon: BookOpen, id: 'learning' },
    { href: '/student/progress', label: 'Tiến độ', icon: ChartNoAxesCombined, id: 'progress' },
    { href: '/student/profile', label: 'Cá nhân', icon: UserRound, id: 'profile' },
  ]
  return <nav className="student-nav" aria-label="Điều hướng học sinh">{items.map(({ href, label, icon: Icon, id }) => <a key={id} href={href} aria-current={route === id ? 'page' : undefined}><Icon size={19} /><span>{label}</span></a>)}</nav>
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return <div className="student-stat"><span>{label}</span><strong>{value}</strong></div>
}

function Dashboard({ bundle }: { bundle: StudentBundle }) {
  const { profile, goal, sessions, topics, notes } = bundle
  const progress = getProgress(sessions, topics, profile.joined_at)
  return <><div className="student-hero"><span className="student-kicker">LỚP HỌC TÌNH THƯƠNG · K12</span><h1>Chào {profile.nickname}! 👋</h1><p>Mỗi ngày một chút, mình cùng tiến bộ nhé.</p><div className="student-hero-pills"><span>{goal?.target_minutes ?? profile.baseline_daily_minutes} phút/ngày</span><span>{profile.student_code}</span></div></div><div className="student-grid"><section className="student-panel"><h2>Mục tiêu của em</h2><p>{goal?.short_term_goal || 'Anh sẽ cùng em đặt mục tiêu ngắn hạn nhé.'}</p><a href="/student/learning">Xem khung học tập →</a></section><section className="student-panel"><h2>Chủ đề ưu tiên</h2>{goal?.priority_topics.length ? <div className="student-chips">{goal.priority_topics.map((topic) => <span key={topic}>{topic}</span>)}</div> : <p>Chưa có chủ đề ưu tiên. Anh sẽ cập nhật sau khi xem khảo sát.</p>}</section></div><section className="student-panel"><h2>Tiến độ thực tế</h2>{progress.daysStudied ? <div className="student-stats"><Stat label="Ngày học" value={progress.daysStudied} /><Stat label="Phút luyện tập" value={progress.totalMinutes} /><Stat label="Bài tập hoàn thành" value={progress.completedExercises} /></div> : <p>Chưa có dữ liệu học tập thực tế. Điểm tự đánh giá trong khảo sát không được tính thành tiến độ.</p>}<a href="/student/progress">Xem tiến độ →</a></section><div className="student-grid"><section className="student-panel"><h2>Nhận xét từ anh</h2>{notes.length ? <p className="student-quote">{notes[0].content}</p> : <p>Chưa có nhận xét mới. Anh sẽ cập nhật khi học cùng em.</p>}</section><section className="student-panel"><h2>Thông báo</h2><p>Anh đang chuẩn bị bài học cho em rồi, quay lại sau nhé =)))</p></section></div></>
}

function Learning({ bundle }: { bundle: StudentBundle }) {
  const { goal, profile } = bundle
  const minutes = goal?.target_minutes ?? profile.baseline_daily_minutes
  const plan = learningPlanByMinutes[minutes]
  return <><div className="student-page-heading"><span className="student-kicker">LỘ TRÌNH CÁ NHÂN</span><h1>Học từng chút một, em nhé</h1><p>Khung dưới đây là kế hoạch dự kiến. Anh chưa giao bài học tự động trong giai đoạn này.</p></div><section className="student-panel"><h2>{minutes} phút mỗi ngày</h2><div className="student-plan"><Stat label="Lý thuyết" value={`${plan.theory} phút`} /><Stat label="Trắc nghiệm" value={`${plan.quiz} phút`} /><Stat label="Bài tập" value={`${plan.exercise} phút`} /><Stat label="Tổng kết" value={`${plan.review} phút`} /></div><p>Mục tiêu dài hạn: {goal?.long_term_goal || 'Anh đang chuẩn bị cùng em.'}</p></section><section className="student-panel student-coming-soon"><BookOpen size={38} /><h2>Bài học</h2><p>Anh đang chuẩn bị bài học cho em rồi, quay lại sau nhé =)))</p></section></>
}

function Progress({ bundle }: { bundle: StudentBundle }) {
  const progress = getProgress(bundle.sessions, bundle.topics, bundle.profile.joined_at)
  return <><div className="student-page-heading"><span className="student-kicker">TIẾN ĐỘ CỦA EM</span><h1>Nhìn lại chặng đường</h1><p>Chỉ buổi học thực tế đã được anh ghi nhận mới xuất hiện tại đây.</p></div>{!progress.hasRealData ? <section className="student-panel"><h2>Chưa có dữ liệu thực tế</h2><p>Sau buổi học đầu tiên, tiến độ sẽ xuất hiện ở đây. Trang đang mở không được tính là thời gian học.</p></section> : <><div className="student-stats"><Stat label="Ngày học" value={progress.daysStudied || '—'} /><Stat label="Phút luyện tập" value={progress.daysStudied ? progress.totalMinutes : '—'} /><Stat label="Bài tập" value={progress.daysStudied ? progress.completedExercises : '—'} /><Stat label="Chuỗi ngày" value={progress.daysStudied ? progress.streak : '—'} /></div><section className="student-panel"><h2>Thành quả</h2><p>Đạt mục tiêu: {progress.completedGoalDays} ngày. Tỷ lệ hoàn thành từ ngày tham gia: {progress.dailyGoalRate === null ? 'Chưa có' : `${Math.round(progress.dailyGoalRate * 100)}%`}.</p><p>Điểm luyện tập trung bình: {progress.averageQuizScore === null ? 'Chưa có bài được chấm' : `${progress.averageQuizScore.toFixed(2)}/10`}.</p><p>7 ngày gần đây: {progress.last7DaysMinutes} phút · 30 ngày gần đây: {progress.last30DaysMinutes} phút.</p></section><section className="student-panel"><h2>Nhật ký học tập</h2>{progress.days.length ? <ul className="student-list">{progress.days.map((day) => <li key={day.date}><strong>{day.date}</strong><span>{day.minutes} phút · {day.completedExercises} bài tập · {day.goalReached ? 'Đạt mục tiêu' : 'Chưa đạt mục tiêu'}</span></li>)}</ul> : <p>Chưa ghi nhận buổi học.</p>}</section><section className="student-panel"><h2>Đánh giá theo chủ đề</h2>{progress.latestTopics.length ? <ul className="student-list">{progress.latestTopics.map((item) => <li key={item.id}><strong>{item.topic}</strong><span>{item.assessed_score}/10</span></li>)}</ul> : <p>Chưa có đánh giá thực tế theo chủ đề.</p>}</section></>}</>
}

function Profile({ bundle }: { bundle: StudentBundle }) {
  const { profile, survey, notes } = bundle
  return <><div className="student-page-heading"><span className="student-kicker">HỒ SƠ CỦA EM</span><h1>{profile.nickname}</h1><p>{profile.student_code} · Tham gia {vnDate(profile.joined_at)}</p><p>Tên đăng nhập: {profile.username}</p><a href="/student/set-password">Đổi mật khẩu →</a></div><section className="student-panel"><h2>Khảo sát đầu vào</h2>{survey ? <dl className="student-fields"><div><dt>Điểm Toán tự đánh giá</dt><dd>{survey.math_score}/10</dd></div><div><dt>Thời gian em chọn</dt><dd>{survey.daily_study_minutes} phút/ngày</dd></div><div><dt>Kiến thức em muốn bổ trợ</dt><dd>{survey.weak_math_topics.join(', ') || 'Chưa chọn'}</dd></div><div><dt>Khó khăn em chia sẻ</dt><dd>{survey.learning_difficulties.join(', ') || 'Chưa có'}</dd></div><div><dt>Chia sẻ thêm</dt><dd>{survey.additional_note || 'Chưa có'}</dd></div></dl> : <p>Hồ sơ của em được anh thêm thủ công, chưa có khảo sát liên kết.</p>}<p className="student-footnote">Đây là câu trả lời ban đầu của em, không phải điểm kiểm tra thực tế.</p></section><section className="student-panel"><h2>Nhận xét dành cho em</h2>{notes.length ? <div className="student-note-list">{notes.map((note) => <article key={note.id}><time>{vnDate(note.created_at)}</time><p>{note.content}</p></article>)}</div> : <p>Chưa có nhận xét được chia sẻ.</p>}</section><section className="student-panel"><h2>Dữ liệu và quyền riêng tư</h2><p>Thông tin khảo sát, mục tiêu và quá trình học dùng để anh hỗ trợ em học Toán. Chỉ em và Admin của lớp được xem hồ sơ riêng của em. Ghi chú nội bộ chỉ dành cho Admin.</p><p>Em hoặc phụ huynh/người giám hộ có thể liên hệ anh qua kênh liên lạc của lớp để yêu cầu xem, chỉnh sửa hoặc xóa dữ liệu. Anh sẽ xác minh người yêu cầu trước khi xử lý.</p></section></>
}

function SurveyDetails({ bundle }: { bundle: StudentBundle }) {
  const survey = bundle.survey
  if (!survey) return null
  const days = survey.schedule_undecided
    ? survey.schedule_note || 'Chưa xếp được lịch'
    : survey.available_days.map((id) => scheduleOptions.find((option) => option.id === id)?.label ?? id).join(', ') || 'Chưa chọn'
  return <section className="student-panel"><h2>Chia sẻ khác từ khảo sát</h2><dl className="student-fields">
    <div><dt>Lịch học phù hợp</dt><dd>{days}</dd></div>
    <div><dt>Kiến thức khác em ghi thêm</dt><dd>{survey.other_math_topic || 'Chưa có'}</dd></div>
    <div><dt>Khó khăn khác</dt><dd>{survey.other_difficulty || 'Chưa có'}</dd></div>
    <div><dt>Final Challenge</dt><dd>{survey.recruitment_statement || 'Chưa có'}</dd></div>
  </dl></section>
}

export default function StudentApp() {
  const [access, setAccess] = useState<AccessState>('loading')
  const [bundle, setBundle] = useState<StudentBundle | null>(null)
  const [message, setMessage] = useState('')
  const load = useCallback(async () => {
    if (!supabase) { setAccess('error'); setMessage('Website chưa được cấu hình Supabase K12.'); return }
    try {
      const { data: { user }, error } = await supabase.auth.getUser()
      if (error || !user) { setBundle(null); setAccess('guest'); return }
      const state = await getStudentAccessState()
      if (state === 'change_password') { setBundle(null); setAccess('change_password'); return }
      if (state !== 'active') { setBundle(null); setAccess('restricted'); return }
      const profile = await getMyProfile(user.id)
      if (!profile || profile.status !== 'active') { setBundle(null); setAccess('restricted'); return }
      const data = await getStudentBundle(profile)
      setBundle({ ...data, notes: data.notes.filter((note) => note.visibility === 'student') })
      setAccess('active')
    } catch { setBundle(null); setMessage('Chưa tải được hồ sơ. Em kiểm tra kết nối rồi thử lại nhé.'); setAccess('error') }
  }, [])
  useEffect(() => {
    if (route === 'reset' || route === 'set-password') return
    void load()
    const onFocus = () => void load()
    const interval = window.setInterval(() => void load(), 60_000)
    window.addEventListener('focus', onFocus)
    return () => { window.clearInterval(interval); window.removeEventListener('focus', onFocus) }
  }, [load])
  useEffect(() => {
    if (route === 'login' && access === 'active') window.location.replace('/student')
    if (access === 'change_password') window.location.replace('/student/set-password')
  }, [access])
  async function signOut() { await requireSupabase().auth.signOut(); window.location.assign('/student/login') }
  if (route === 'reset') return <ResetPassword />
  if (route === 'set-password') return <SetPassword />
  if (access === 'loading') return <AuthLayout><p>Đang mở góc học tập của em...</p></AuthLayout>
  if (access === 'guest') return <StudentLogin />
  if (access === 'change_password') return <AuthLayout><p>Em cần đổi mật khẩu khởi tạo trước khi vào lớp.</p><a href="/student/set-password">Đổi mật khẩu →</a></AuthLayout>
  if (access === 'restricted') return <AuthLayout><h1>Chưa vào được góc học tập</h1><p>Tài khoản này chưa kích hoạt, đã tạm khóa hoặc không có quyền học sinh. Em liên hệ anh để kiểm tra nhé.</p><button className="student-signout" type="button" onClick={() => void signOut()}>Đăng xuất</button></AuthLayout>
  if (access === 'error' || !bundle) return <AuthLayout><Notice error>{message || 'Chưa tải được trang này.'}</Notice><button className="student-signout" type="button" onClick={() => void load()}>Thử lại</button></AuthLayout>
  if (route === 'login') return <AuthLayout><p>Đang vào góc học tập...</p><a href="/student">Tiếp tục →</a></AuthLayout>
  return <div className="student-shell"><header className="student-header"><a href="/student" className="student-brand"><span><BookOpen size={20} /></span>{siteConfig.name}</a><div><span className="student-header-name">{bundle.profile.nickname}</span><button type="button" onClick={() => void signOut()}><LogOut size={17} /> Đăng xuất</button></div></header><StudentNav /><main className="student-main">{route === 'learning' ? <Learning bundle={bundle} /> : route === 'progress' ? <Progress bundle={bundle} /> : route === 'profile' ? <><Profile bundle={bundle} /><SurveyDetails bundle={bundle} /></> : <Dashboard bundle={bundle} />}</main><footer className="student-footer">Mỗi ngày tiến bộ một chút 💜</footer></div>
}
