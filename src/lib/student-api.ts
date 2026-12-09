import { requireSupabase } from './supabase'
import { normalizeUsername, usernamePattern } from './student-identity'
import type { StudentSurveyRow } from './survey-api'

export type StudentStatus = 'pending' | 'active' | 'suspended' | 'withdrawn'

export interface StudentProfileRow {
  id: string
  student_code: string
  auth_user_id: string | null
  survey_id: string | null
  nickname: string
  full_name: string | null
  status: StudentStatus
  baseline_math_score: number | null
  baseline_daily_minutes: 10 | 15 | 20
  available_days: string[]
  username: string | null
  must_change_password: boolean
  session_valid_after: string | null
  invite_email: string | null
  consent_confirmed_at: string | null
  invite_sent_at: string | null
  activated_at: string | null
  joined_at: string | null
  created_at: string
  updated_at: string
}

export interface LearningGoalRow {
  id: string
  profile_id: string
  target_minutes: 10 | 15 | 20
  short_term_goal: string
  long_term_goal: string
  priority_topics: string[]
  updated_at: string
}

export interface LearningSessionRow {
  id: string
  profile_id: string
  study_date: string
  duration_minutes: number
  target_minutes_at_time: number
  completed_exercises: number
  quiz_score: number | null
  topic: string | null
  source: 'teacher' | 'lesson_system'
  created_at: string
}

export interface TopicProgressRow {
  id: string
  profile_id: string
  topic: string
  assessed_score: number
  assessment_kind: 'teacher' | 'quiz' | 'exercise'
  assessed_at: string
}

export interface TeacherNoteRow {
  id: string
  profile_id: string
  content: string
  visibility: 'internal' | 'student'
  created_at: string
  updated_at: string
}

export interface StudentBundle {
  profile: StudentProfileRow
  goal: LearningGoalRow | null
  survey: StudentSurveyRow | null
  sessions: LearningSessionRow[]
  topics: TopicProgressRow[]
  notes: TeacherNoteRow[]
}

export async function listStudentProfiles(): Promise<StudentProfileRow[]> {
  const pageSize = 500
  const rows: StudentProfileRow[] = []
  const seen = new Set<string>()
  for (let page = 0; ; page++) {
    const { data, count, error } = await requireSupabase().from('student_profiles')
      .select('*', { count: 'exact' }).order('created_at', { ascending: false })
      .order('id', { ascending: false }).range(page * pageSize, (page + 1) * pageSize - 1)
      .abortSignal(AbortSignal.timeout(15_000))
    if (error) throw error
    for (const row of data as StudentProfileRow[]) {
      if (seen.has(row.id)) throw new Error('Danh sách học sinh đã thay đổi khi tải. Hãy làm mới.')
      seen.add(row.id)
      rows.push(row)
    }
    if (rows.length >= (count ?? 0)) return rows
    if (!data?.length) throw new Error('Chưa tải đủ hồ sơ học sinh.')
  }
}

async function listRows<T>(table: 'learning_sessions' | 'topic_progress' | 'teacher_notes',
  orderField: string, profileId?: string): Promise<T[]> {
  const pageSize = 500
  const rows: T[] = []
  const seen = new Set<string>()
  for (let page = 0; ; page++) {
    let query = requireSupabase().from(table).select('*', { count: 'exact' })
    if (profileId) query = query.eq('profile_id', profileId)
    const { data, count, error } = await query.order(orderField, { ascending: false })
      .order('id', { ascending: false }).range(page * pageSize, (page + 1) * pageSize - 1)
      .abortSignal(AbortSignal.timeout(15_000))
    if (error) throw error
    for (const row of data ?? []) {
      if (seen.has(row.id)) throw new Error('Dữ liệu tiến độ đã thay đổi khi tải. Hãy làm mới.')
      seen.add(row.id)
      rows.push(row as T)
    }
    if (rows.length >= (count ?? 0)) return rows
    if (!data?.length) throw new Error('Chưa tải đủ dữ liệu tiến độ.')
  }
}

export function listAllLearningSessions() {
  return listRows<LearningSessionRow>('learning_sessions', 'study_date')
}

export async function getMyProfile(userId: string): Promise<StudentProfileRow | null> {
  const { data, error } = await requireSupabase().from('student_profiles').select('*')
    .eq('auth_user_id', userId).abortSignal(AbortSignal.timeout(15_000)).maybeSingle()
  if (error) throw error
  return data as StudentProfileRow | null
}

export async function getStudentAccessState(): Promise<'active' | 'change_password' | 'blocked'> {
  const { data, error } = await requireSupabase().rpc('student_access_state')
  if (error) throw error
  return data === 'active' || data === 'change_password' ? data : 'blocked'
}

export async function getStudentProfile(profileId: string): Promise<StudentProfileRow> {
  const { data, error } = await requireSupabase().from('student_profiles').select('*')
    .eq('id', profileId).abortSignal(AbortSignal.timeout(15_000)).single()
  if (error) throw error
  return data as StudentProfileRow
}

export async function getStudentBundle(profile: StudentProfileRow): Promise<StudentBundle> {
  const client = requireSupabase()
  const signal = AbortSignal.timeout(15_000)
  const [goal, sessions, topics, notes, survey] = await Promise.all([
    client.from('learning_goals').select('*').eq('profile_id', profile.id).abortSignal(signal).maybeSingle(),
    listRows<LearningSessionRow>('learning_sessions', 'study_date', profile.id),
    listRows<TopicProgressRow>('topic_progress', 'assessed_at', profile.id),
    listRows<TeacherNoteRow>('teacher_notes', 'created_at', profile.id),
    profile.survey_id
      ? client.from('student_surveys').select('*').eq('id', profile.survey_id).abortSignal(signal).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ])
  for (const response of [goal, survey]) if (response.error) throw response.error
  return {
    profile,
    goal: goal.data as LearningGoalRow | null,
    survey: survey.data as StudentSurveyRow | null,
    sessions,
    topics,
    notes,
  }
}

export async function approveSurvey(surveyId: string): Promise<string> {
  const { data, error } = await requireSupabase().rpc('admin_approve_survey', { p_survey_id: surveyId })
  if (error) throw error
  return data as string
}

export async function createManualStudent(nickname: string, minutes: 10 | 15 | 20, fullName: string): Promise<string> {
  const { data, error } = await requireSupabase().rpc('admin_create_student_manual', {
    p_nickname: nickname.trim(), p_minutes: minutes, p_full_name: fullName.trim() || null,
  })
  if (error) throw error
  return data as string
}

export async function updateStudentProfile(profileId: string, nickname: string, fullName: string) {
  const { error } = await requireSupabase().rpc('admin_update_student_profile', {
    p_profile_id: profileId, p_nickname: nickname.trim(), p_full_name: fullName.trim() || null,
  })
  if (error) throw error
}

export async function setStudentStatus(profileId: string, status: 'active' | 'suspended' | 'withdrawn') {
  const { error } = await requireSupabase().rpc('admin_set_student_status', {
    p_profile_id: profileId, p_status: status,
  })
  if (error) throw error
}

export async function updateLearningGoal(goalId: string, input: {
  target_minutes: 10 | 15 | 20
  short_term_goal: string
  long_term_goal: string
  priority_topics: string[]
}): Promise<LearningGoalRow> {
  const { data, error } = await requireSupabase().from('learning_goals').update(input).eq('id', goalId)
    .select('*').abortSignal(AbortSignal.timeout(15_000)).single()
  if (error) throw error
  return data as LearningGoalRow
}

export async function addLearningSession(input: {
  profile_id: string
  study_date: string
  duration_minutes: number
  completed_exercises: number
  quiz_score: number | null
  topic: string | null
}) {
  const { error } = await requireSupabase().from('learning_sessions')
    .insert({ ...input, source: 'teacher' }).abortSignal(AbortSignal.timeout(15_000))
  if (error) throw error
}

export async function addTopicAssessment(input: {
  profile_id: string
  topic: string
  assessed_score: number
}) {
  const { error } = await requireSupabase().from('topic_progress')
    .insert({ ...input, assessment_kind: 'teacher' }).abortSignal(AbortSignal.timeout(15_000))
  if (error) throw error
}

export async function addTeacherNote(profileId: string, content: string, visibility: 'internal' | 'student') {
  const { error } = await requireSupabase().from('teacher_notes')
    .insert({ profile_id: profileId, content: content.trim(), visibility })
    .abortSignal(AbortSignal.timeout(15_000))
  if (error) throw error
}

export async function updateTeacherNote(noteId: string, content: string, visibility: 'internal' | 'student') {
  const { error } = await requireSupabase().from('teacher_notes')
    .update({ content: content.trim(), visibility }).eq('id', noteId)
    .abortSignal(AbortSignal.timeout(15_000))
  if (error) throw error
}

async function postStudentAccount(body: Record<string, unknown>) {
  const { data: { session }, error: sessionError } = await requireSupabase().auth.getSession()
  if (sessionError || !session) throw new Error('Phiên Admin đã hết hạn. Hãy đăng nhập lại.')
  const response = await fetch('/api/student-accounts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(result?.message || 'Chưa xử lý được tài khoản học sinh.')
  return result as { status: 'created' | 'reset'; username: string; password: string; studentCode: string }
}

export function createStudentAccount(profileId: string, username: string, consentConfirmed: boolean) {
  const canonical = normalizeUsername(username)
  if (!usernamePattern.test(canonical)) throw new Error('Username cần 3–24 ký tự không dấu, bắt đầu bằng chữ; chỉ dùng chữ thường, số và _.')
  return postStudentAccount({ action: 'create', profileId, username: canonical, consentConfirmed })
}

export function resetStudentPassword(profileId: string) {
  return postStudentAccount({ action: 'reset', profileId })
}

export async function setStudentPassword(currentPassword: string, password: string) {
  const { data: { session }, error: sessionError } = await requireSupabase().auth.getSession()
  if (sessionError || !session) throw new Error('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.')
  const response = await fetch('/api/student-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ currentPassword, password }),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(result?.message || 'Chưa đặt được mật khẩu.')
}
