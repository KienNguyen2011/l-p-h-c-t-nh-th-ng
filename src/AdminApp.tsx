import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { BookOpen, CalendarDays, Check, ChevronLeft, ChevronRight, Download, FileSpreadsheet, LockKeyhole, LogOut, RefreshCcw, Save, ShieldCheck, Users } from 'lucide-react'
import { siteConfig } from './config/site.config'
import { scheduleOptions, undecidedScheduleLabel } from './config/schedule.config'
import { getAdminStatus, getSurveySettings, listAllSurveys, updateSurveySettings, type StudentSurveyRow, type SurveySettings } from './lib/survey-api'
import { approveSurvey, listStudentProfiles, type StudentProfileRow } from './lib/student-api'
import { AdminNavigation, AdminV2App } from './AdminV2'
import { filterSurveys, getSurveyAnalytics, scoreFilterOptions, type SurveyFilters } from './lib/admin-analytics'
import { downloadCsv, downloadExcel } from './lib/admin-export'
import { supabase } from './lib/supabase'
import './admin.css'

type AuthState = 'checking' | 'signed-out' | 'forbidden' | 'ready' | 'unconfigured' | 'error'
const pageSize = 25

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(new Date(value))
}

function BarList({ items, total }: { items: { label: string; count: number }[]; total: number }) {
  if (!total || !items.length) return <p className="admin-chart-empty">Chưa có dữ liệu.</p>
  const max = Math.max(1, ...items.map((item) => item.count))
  return <div className="admin-bar-list">{items.map((item) => <div className="admin-bar-row" key={item.label}>
    <div className="admin-bar-meta"><span>{item.label}</span><strong>{item.count}</strong></div>
    <div className="admin-bar-track" role="meter" aria-label={item.label} aria-valuenow={item.count} aria-valuemin={0} aria-valuemax={Math.max(1, total)}><div style={{ width: `${item.count / max * 100}%` }} /></div>
  </div>)}</div>
}

function DetailItem({ label, value }: { label: string; value: string | number }) {
  return <div className="admin-detail-item"><dt>{label}</dt><dd>{value || '—'}</dd></div>
}

function SurveyDetail({ survey }: { survey: StudentSurveyRow }) {
  const days = survey.schedule_undecided
    ? undecidedScheduleLabel
    : survey.available_days.map((id) => scheduleOptions.find((slot) => slot.id === id)?.label ?? id).join(', ')
  return <dl className="admin-detail-grid">
    <DetailItem label="Nickname" value={survey.nickname} />
    <DetailItem label="Luyện tập mỗi ngày" value={`${survey.daily_study_minutes} phút`} />
    <DetailItem label="Điểm tự đánh giá" value={`${survey.math_score} / 10`} />
    <DetailItem label="Buổi học có thể tham gia" value={days} />
    <DetailItem label="Đề xuất lịch học" value={survey.schedule_note} />
    <DetailItem label="Kiến thức chưa nắm chắc" value={survey.weak_math_topics.join(', ')} />
    <DetailItem label="Kiến thức khác" value={survey.other_math_topic} />
    <DetailItem label="Khó khăn khi học" value={survey.learning_difficulties.join(', ')} />
    <DetailItem label="Khó khăn khác" value={survey.other_difficulty} />
    <DetailItem label="Chia sẻ thêm" value={survey.additional_note} />
    <DetailItem label="Final Challenge" value={survey.recruitment_statement} />
    <DetailItem label="Thời gian gửi" value={formatDate(survey.created_at)} />
  </dl>
}

export default function AdminApp() {
  const [authState, setAuthState] = useState<AuthState>(supabase ? 'checking' : 'unconfigured')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [authRetry, setAuthRetry] = useState(0)
  const [settings, setSettings] = useState<SurveySettings | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [closedMessage, setClosedMessage] = useState('')
  const [settingsBusy, setSettingsBusy] = useState(false)
  const [settingsMessage, setSettingsMessage] = useState('')
  const [settingsError, setSettingsError] = useState('')
  const [rows, setRows] = useState<StudentSurveyRow[]>([])
  const [page, setPage] = useState(0)
  const [filters, setFilters] = useState<SurveyFilters>({ search: '', minutes: '', day: '', scoreBand: '' })
  const [rowsBusy, setRowsBusy] = useState(false)
  const [rowsError, setRowsError] = useState('')
  const [exportBusy, setExportBusy] = useState(false)
  const [exportError, setExportError] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [studentProfiles, setStudentProfiles] = useState<StudentProfileRow[]>([])
  const [v2Available, setV2Available] = useState(false)
  const [approvalBusy, setApprovalBusy] = useState<string | null>(null)
  const [approvalMessage, setApprovalMessage] = useState('')
  const [approvalError, setApprovalError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const filteredRows = useMemo(() => filterSurveys(rows, filters), [rows, filters])
  const analytics = useMemo(() => getSurveyAnalytics(filteredRows), [filteredRows])
  const visibleRows = filteredRows.slice(page * pageSize, (page + 1) * pageSize)

  useEffect(() => {
    if (!supabase) return
    let active = true
    const client = supabase
    async function checkAdmin() {
      try {
        const { data: { user }, error } = await client.auth.getUser()
        if (error && error.name !== 'AuthSessionMissingError') throw error
        if (!active) return
        if (!user) { setAuthState('signed-out'); setAdminEmail(''); return }
        const allowed = await getAdminStatus(user.id)
        if (!active) return
        setAuthError('')
        setAdminEmail(user.email ?? '')
        setAuthState(allowed ? 'ready' : 'forbidden')
      } catch {
        if (active) { setAuthError('Không kiểm tra được tài khoản quản trị. Kiểm tra kết nối rồi thử lại.'); setAuthState('error') }
      }
    }
    void checkAdmin()
    const { data: { subscription } } = client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') window.setTimeout(() => void checkAdmin(), 0)
    })
    return () => { active = false; subscription.unsubscribe() }
  }, [authRetry])

  useEffect(() => {
    if (authState !== 'ready') return
    let active = true
    void (async () => {
      setSettingsError('')
      try {
        const settingsData = await getSurveySettings()
        if (!active) return
        setSettings(settingsData)
        setIsOpen(settingsData.is_open)
        setClosedMessage(settingsData.closed_message)
      } catch {
        if (active) setSettingsError('Không tải được cấu hình khảo sát. Kiểm tra SQL và quyền truy cập rồi thử lại.')
      }
    })()
    return () => { active = false }
  }, [authState, refreshKey])

  useEffect(() => {
    if (authState !== 'ready') return
    let active = true
    void listStudentProfiles().then((profiles) => {
      if (active) { setStudentProfiles(profiles); setV2Available(true) }
    }).catch(() => {
      // The existing survey dashboard remains available before the V2 migration.
      if (active) { setStudentProfiles([]); setV2Available(false) }
    })
    return () => { active = false }
  }, [authState, refreshKey])

  async function approveStudent(row: StudentSurveyRow) {
    if (approvalBusy) return
    setApprovalBusy(row.id)
    setApprovalMessage('')
    setApprovalError('')
    try {
      const id = await approveSurvey(row.id)
      setApprovalMessage(`Đã tạo hồ sơ cho ${row.nickname}.`)
      window.location.assign(`/admin/students/${id}`)
    } catch (cause) {
      setApprovalError(cause instanceof Error ? cause.message : 'Chưa duyệt được khảo sát này.')
    } finally { setApprovalBusy(null) }
  }

  useEffect(() => {
    if (authState !== 'ready') return
    let active = true
    void (async () => {
      setRowsBusy(true)
      setRowsError('')
      setRows([])
      setPage(0)
      setSelectedId(null)
      try {
        const surveyData = await listAllSurveys()
        if (!active) return
        setRows(surveyData)
      } catch {
        if (active) setRowsError('Không tải được câu trả lời. Kiểm tra SQL, quyền truy cập và kết nối rồi thử lại.')
      } finally {
        if (active) setRowsBusy(false)
      }
    })()
    return () => { active = false }
  }, [authState, refreshKey])

  function updateFilters(patch: Partial<SurveyFilters>) {
    setFilters((current) => ({ ...current, ...patch }))
    setPage(0)
    setSelectedId(null)
  }

  async function exportExcel() {
    if (exportBusy || !filteredRows.length) return
    setExportBusy(true)
    setExportError('')
    try { await downloadExcel(filteredRows) }
    catch { setExportError('Chưa xuất được Excel. Bạn thử lại nhé.') }
    finally { setExportBusy(false) }
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || authBusy) return
    setAuthBusy(true)
    setAuthError('')
    setAuthState('checking')
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) { setAuthError('Không đăng nhập được. Kiểm tra email và mật khẩu rồi thử lại.'); setAuthState('signed-out') }
      else setPassword('')
    } catch {
      setAuthError('Không kết nối được với Supabase. Vui lòng thử lại.')
      setAuthState('signed-out')
    } finally { setAuthBusy(false) }
  }

  async function signOut() {
    if (!supabase) return
    await supabase.auth.signOut()
    setRows([])
    setSettings(null)
    setAuthState('signed-out')
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (settingsBusy) return
    const message = closedMessage.trim()
    if (!message || message.length > 500) { setSettingsError('Thông báo đóng khảo sát cần từ 1 đến 500 ký tự.'); return }
    setSettingsBusy(true)
    setSettingsError('')
    setSettingsMessage('')
    try {
      const updated = await updateSurveySettings(isOpen, message)
      setSettings(updated)
      setIsOpen(updated.is_open)
      setClosedMessage(updated.closed_message)
      setSettingsMessage('Đã lưu trạng thái khảo sát vào Supabase.')
    } catch {
      setSettingsError('Không lưu được cấu hình. Trạng thái trên database chưa thay đổi.')
    } finally { setSettingsBusy(false) }
  }

  if (authState === 'unconfigured') return <div className="admin-auth-page"><div className="admin-auth-card"><LockKeyhole size={34} /><h1>Chưa cấu hình Supabase</h1><p>Thêm VITE_SUPABASE_URL và VITE_SUPABASE_PUBLISHABLE_KEY vào .env.local rồi khởi động lại website.</p></div></div>
  if (authState === 'checking') return <div className="admin-auth-page"><div className="admin-auth-card"><div className="admin-spinner" /><p>Đang kiểm tra tài khoản quản trị...</p></div></div>
  if (authState === 'error') return <div className="admin-auth-page"><div className="admin-auth-card"><LockKeyhole size={34} /><h1>Chưa kiểm tra được tài khoản</h1><div className="admin-error" role="alert">{authError}</div><button type="button" className="admin-secondary" onClick={() => { setAuthState('checking'); setAuthRetry((current) => current + 1) }}>Thử lại</button></div></div>
  if (authState === 'signed-out') return <div className="admin-auth-page"><form className="admin-auth-card" onSubmit={signIn}><div className="admin-auth-icon"><ShieldCheck size={28} /></div><span className="admin-eyebrow">{siteConfig.name} · {siteConfig.course}</span><h1>Đăng nhập quản trị</h1><p>Chỉ tài khoản đã được cấp quyền trong Supabase mới xem được khảo sát.</p><label htmlFor="admin-email">Email</label><input id="admin-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /><label htmlFor="admin-password">Mật khẩu</label><input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />{authError && <div className="admin-error" role="alert">{authError}</div>}<button className="admin-primary" disabled={authBusy} type="submit">{authBusy ? 'Đang đăng nhập...' : 'Đăng nhập'}</button></form></div>
  if (authState === 'forbidden') return <div className="admin-auth-page"><div className="admin-auth-card"><LockKeyhole size={34} /><h1>Không có quyền quản trị</h1><p>Tài khoản này chưa được cấp quyền trong bảng admin_users.</p>{authError && <div className="admin-error" role="alert">{authError}</div>}<button type="button" className="admin-secondary" onClick={signOut}>Đăng xuất</button></div></div>

  if (window.location.pathname.replace(/\/$/, '') !== '/admin') return <AdminV2App email={adminEmail} onSignOut={() => void signOut()} />

  return <div className="admin-shell">
    <header className="admin-header">
      <div className="admin-header-inner">
        <div className="admin-brand"><BookOpen size={20} /><span>{siteConfig.name} <b>{siteConfig.course}</b></span></div>
        <div className="admin-header-actions"><span className="admin-email">{adminEmail}</span><button type="button" onClick={signOut}><LogOut size={17} /> Đăng xuất</button></div>
      </div>
    </header>
    <AdminNavigation />
    <main className="admin-main">
      <div className="admin-page-head">
        <div><span className="admin-eyebrow"><ShieldCheck size={15} /> KHU VỰC QUẢN TRỊ</span><h1>Admin Dashboard</h1><p>Quản lý đợt khảo sát và xem câu trả lời của các em.</p></div>
        <button type="button" className="admin-secondary" onClick={() => setRefreshKey((current) => current + 1)} disabled={rowsBusy}><RefreshCcw size={17} /> Làm mới</button>
      </div>

      <div className="admin-summary">
        <div className="admin-summary-card"><div className="admin-summary-icon"><Users size={22} /></div><div><span>Tổng câu trả lời</span><strong>{rows.length}</strong></div></div>
        <div className="admin-summary-card"><div className="admin-summary-icon"><CalendarDays size={22} /></div><div><span>Trạng thái khảo sát</span><strong className={settings?.is_open ? 'admin-open' : 'admin-closed'}>{settings?.is_open ? 'Đang mở' : 'Đang đóng'}</strong></div></div>
        <div className="admin-summary-card"><div className="admin-summary-icon"><Check size={22} /></div><div><span>Cập nhật gần nhất</span><strong className="admin-summary-date">{settings ? formatDate(settings.updated_at) : '—'}</strong></div></div>
      </div>

      {v2Available && <section className="v2-class-overview" aria-labelledby="v2-class-heading"><div className="v2-section-head"><div><h2 id="v2-class-heading">Học sinh K12</h2><p>Hồ sơ đã duyệt và trạng thái tài khoản.</p></div><a href="/admin/students">Quản lý học sinh →</a></div><div className="v2-stats-grid"><div className="v2-stat"><span>Tổng hồ sơ</span><strong>{studentProfiles.length}</strong></div><div className="v2-stat"><span>Đang học</span><strong>{studentProfiles.filter((row) => row.status === 'active').length}</strong></div><div className="v2-stat"><span>Chờ kích hoạt</span><strong>{studentProfiles.filter((row) => row.status === 'pending').length}</strong></div><div className="v2-stat"><span>Tạm khóa</span><strong>{studentProfiles.filter((row) => row.status === 'suspended').length}</strong></div></div></section>}

      <section className="admin-panel admin-filters" aria-labelledby="filter-heading">
        <div className="admin-panel-heading"><div><h2 id="filter-heading">Tìm kiếm và lọc</h2><p>Thống kê và file xuất áp dụng cho kết quả đang lọc.</p></div><strong className="admin-filter-count">{filteredRows.length} / {rows.length} câu trả lời</strong></div>
        <div className="admin-filter-grid">
          <label>Nickname hoặc ID<input type="search" value={filters.search} onChange={(event) => updateFilters({ search: event.target.value })} placeholder="Tìm học sinh..." /></label>
          <label>Thời gian luyện tập<select value={filters.minutes} onChange={(event) => updateFilters({ minutes: event.target.value })}><option value="">Tất cả</option><option value="10">10 phút</option><option value="15">15 phút</option><option value="20">20 phút</option></select></label>
          <label>Buổi học<select value={filters.day} onChange={(event) => updateFilters({ day: event.target.value })}><option value="">Tất cả</option>{scheduleOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
          <label>Điểm Toán<select value={filters.scoreBand} onChange={(event) => updateFilters({ scoreBand: event.target.value })}><option value="">Tất cả</option>{scoreFilterOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
        </div>
        {Object.values(filters).some(Boolean) && <button type="button" className="admin-reset-filters" onClick={() => updateFilters({ search: '', minutes: '', day: '', scoreBand: '' })}>Xóa bộ lọc</button>}
      </section>

      <section className="admin-analytics" aria-labelledby="analytics-heading">
        <div className="admin-analytics-head"><h2 id="analytics-heading">Thống kê khảo sát</h2><p>Tính trên {analytics.total} câu trả lời đang hiển thị.</p></div>
        <div className="admin-chart-grid">
          <div className="admin-panel admin-chart-card"><h3>Lịch học từ thứ 2 đến thứ 7</h3><p>Mỗi em có thể chọn nhiều buổi.</p><BarList items={[...analytics.days, { label: 'Chưa xếp được lịch', count: analytics.undecided }]} total={analytics.total} /></div>
          <div className="admin-panel admin-chart-card"><h3>Thời gian luyện tập mỗi ngày</h3><p>10, 15 hoặc 20 phút.</p><BarList items={analytics.minutes} total={analytics.total} /></div>
          <div className="admin-panel admin-chart-card"><h3>Điểm Toán tự đánh giá</h3><p>Trung bình: <strong>{analytics.averageScore === null ? '—' : analytics.averageScore.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} / 10</strong></p><BarList items={analytics.scores} total={analytics.total} /></div>
          <div className="admin-panel admin-chart-card"><h3>Kiến thức chưa nắm chắc</h3><p>Mỗi chủ đề được tính một lần cho mỗi em.</p><BarList items={analytics.topics} total={analytics.total} /></div>
        </div>
      </section>

      <div className="admin-grid">
        <section id="settings" className="admin-panel admin-settings">
          <div className="admin-panel-heading"><div><h2>Cấu hình nhận khảo sát</h2><p>Thay đổi được lưu trực tiếp vào database.</p></div></div>
          <form onSubmit={saveSettings}>
            <label className="admin-switch-row"><span><strong>Nhận câu trả lời mới</strong><small>Đóng để chặn lượt gửi mới, kể cả khi gọi API trực tiếp.</small></span><input type="checkbox" checked={isOpen} onChange={(event) => { setIsOpen(event.target.checked); setSettingsMessage('') }} /><span className="admin-switch-track" aria-hidden="true" /></label>
            <label htmlFor="closed-message" className="admin-label">Thông báo khi đóng khảo sát</label>
            <textarea id="closed-message" rows={5} maxLength={500} value={closedMessage} onChange={(event) => { setClosedMessage(event.target.value); setSettingsMessage('') }} />
            <small className="admin-field-count">{closedMessage.length} / 500 ký tự</small>
            {settingsError && <div className="admin-error" role="alert">{settingsError}</div>}
            {settingsMessage && <div className="admin-success" role="status">{settingsMessage}</div>}
            <button type="submit" className="admin-primary" disabled={settingsBusy || !settings}><Save size={17} /> {settingsBusy ? 'Đang lưu...' : 'Lưu cấu hình'}</button>
          </form>
        </section>

        <section id="surveys" className="admin-panel admin-surveys">
          <div className="admin-panel-heading"><div><h2>Câu trả lời khảo sát</h2><p>Chỉ tài khoản admin được phép xem.</p></div><div className="admin-export-actions"><button type="button" className="admin-secondary" disabled={!filteredRows.length || rowsBusy || exportBusy} onClick={() => downloadCsv(filteredRows)}><Download size={17} /> Xuất CSV</button><button type="button" className="admin-secondary" disabled={!filteredRows.length || rowsBusy || exportBusy} onClick={() => void exportExcel()}><FileSpreadsheet size={17} /> {exportBusy ? 'Đang xuất...' : 'Xuất Excel'}</button></div></div>
          {exportError && <div className="admin-error" role="alert">{exportError}</div>}
          {rowsError && <div className="admin-error" role="alert">{rowsError}</div>}
          {approvalError && <div className="admin-error" role="alert">{approvalError}</div>}
          {approvalMessage && <div className="admin-success" role="status">{approvalMessage}</div>}
          {rowsBusy ? <p className="admin-empty">Đang tải câu trả lời...</p> : visibleRows.length === 0 ? <p className="admin-empty">{rows.length ? 'Không có câu trả lời khớp bộ lọc.' : 'Chưa có câu trả lời nào.'}</p> : <div className="admin-survey-list">{visibleRows.map((row) => <article className="admin-survey-card" key={row.id}>
            <div className="admin-survey-meta"><div className="admin-student-avatar">{row.nickname.slice(0, 1).toUpperCase()}</div><div><h3>{row.nickname}</h3><span>{formatDate(row.created_at)}</span></div></div>
            <div className="admin-survey-tags"><span>{row.daily_study_minutes} phút/ngày</span><span>Toán {row.math_score}/10</span></div>
            <button type="button" className="admin-detail-button" aria-expanded={selectedId === row.id} onClick={() => setSelectedId(selectedId === row.id ? null : row.id)}>{selectedId === row.id ? 'Ẩn chi tiết' : 'Xem chi tiết'}</button>
            {v2Available && <div className="v2-survey-approval">{studentProfiles.find((profile) => profile.survey_id === row.id)
              ? <a href={`/admin/students/${studentProfiles.find((profile) => profile.survey_id === row.id)!.id}`}>Đã duyệt · Xem hồ sơ</a>
              : <button type="button" className="admin-secondary" disabled={Boolean(approvalBusy)} onClick={() => void approveStudent(row)}>{approvalBusy === row.id ? 'Đang duyệt...' : 'Duyệt học sinh'}</button>}</div>}
            {selectedId === row.id && <SurveyDetail survey={row} />}
          </article>)}</div>}
          <div className="admin-pagination"><span>{filteredRows.length ? `${page * pageSize + 1}–${Math.min((page + 1) * pageSize, filteredRows.length)} / ${filteredRows.length}` : '0 câu trả lời'}</span><div><button type="button" disabled={page === 0 || rowsBusy} onClick={() => { setSelectedId(null); setPage((current) => current - 1) }} aria-label="Trang trước"><ChevronLeft size={18} /></button><button type="button" disabled={(page + 1) * pageSize >= filteredRows.length || rowsBusy} onClick={() => { setSelectedId(null); setPage((current) => current + 1) }} aria-label="Trang sau"><ChevronRight size={18} /></button></div></div>
        </section>
      </div>
    </main>
  </div>
}
