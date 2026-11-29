import { requireSupabase } from './supabase'
import type { StudentSurvey } from '../types'

export interface SurveySettings {
  id: number
  is_open: boolean
  closed_message: string
  updated_at: string
}

export interface StudentSurveyRow {
  id: string
  nickname: string
  daily_study_minutes: number
  math_score: number
  available_days: string[]
  schedule_undecided: boolean
  schedule_note: string
  weak_math_topics: string[]
  other_math_topic: string
  learning_difficulties: string[]
  other_difficulty: string
  additional_note: string
  recruitment_statement: string
  created_at: string
  updated_at: string
  schema_version: number
}

export class SurveyClosedError extends Error {}
export class DuplicateSurveyError extends Error {}

export async function getSurveySettings(): Promise<SurveySettings> {
  const { data, error } = await requireSupabase()
    .from('survey_settings')
    .select('id,is_open,closed_message,updated_at')
    .eq('id', 1)
    .abortSignal(AbortSignal.timeout(15_000))
    .single()
  if (error) throw error
  return data as SurveySettings
}

export function toSurveyRow(survey: StudentSurvey) {
  return {
    id: survey.id,
    nickname: survey.nickname.trim(),
    daily_study_minutes: survey.dailyStudyMinutes,
    math_score: survey.mathScore,
    available_days: survey.scheduleUndecided ? [] : survey.availableDays,
    schedule_undecided: survey.scheduleUndecided,
    schedule_note: survey.scheduleUndecided ? survey.scheduleNote.trim() : '',
    weak_math_topics: survey.weakMathTopics,
    other_math_topic: survey.weakMathTopics.includes('Khác') ? survey.otherMathTopic.trim() : '',
    learning_difficulties: survey.learningDifficulties,
    other_difficulty: survey.learningDifficulties.includes('Khác') ? survey.otherDifficulty.trim() : '',
    additional_note: survey.additionalNote.trim(),
    recruitment_statement: survey.recruitmentStatement.trim(),
    schema_version: survey.schemaVersion,
  }
}

export async function submitSurvey(survey: StudentSurvey): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Thiết bị đang mất kết nối Internet. Bản nháp vẫn được giữ lại; em thử gửi lại khi có mạng nhé.')
  }

  const settings = await getSurveySettings()
  if (!settings.is_open) throw new SurveyClosedError(settings.closed_message)

  // Không gọi .select(): học sinh không có quyền đọc bảng student_surveys.
  const { error } = await requireSupabase().from('student_surveys').insert(toSurveyRow(survey)).abortSignal(AbortSignal.timeout(15_000))
  if (!error) return

  // UUID của bản nháp được giữ nguyên khi retry. Nếu trùng khóa, không tự nhận
  // là gửi thành công vì câu trả lời hiện tại có thể khác bản ghi đã được lưu.
  if (error.code === '23505') {
    throw new DuplicateSurveyError('Lượt khảo sát này đã tồn tại trên hệ thống. Anh chưa thể xác nhận các câu trả lời hiện tại có khớp hay không. Bản nháp vẫn được giữ lại.')
  }

  try {
    const latest = await getSurveySettings()
    if (!latest.is_open) throw new SurveyClosedError(latest.closed_message)
  } catch (checkError) {
    if (checkError instanceof SurveyClosedError) throw checkError
  }

  throw error
}

export async function getAdminStatus(userId: string): Promise<boolean> {
  const { data, error } = await requireSupabase()
    .from('admin_users')
    .select('user_id')
    .eq('user_id', userId)
    .abortSignal(AbortSignal.timeout(15_000))
    .maybeSingle()
  if (error) throw error
  return Boolean(data)
}

export async function updateSurveySettings(isOpen: boolean, closedMessage: string): Promise<SurveySettings> {
  const { data, error } = await requireSupabase()
    .from('survey_settings')
    .update({ is_open: isOpen, closed_message: closedMessage.trim() })
    .eq('id', 1)
    .select('id,is_open,closed_message,updated_at')
    .abortSignal(AbortSignal.timeout(15_000))
    .single()
  if (error) throw error
  return data as SurveySettings
}

export async function listSurveys(page: number, pageSize = 25): Promise<{ rows: StudentSurveyRow[]; total: number }> {
  const from = page * pageSize
  const { data, error, count } = await requireSupabase()
    .from('student_surveys')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, from + pageSize - 1)
    .abortSignal(AbortSignal.timeout(15_000))
  if (error) throw error
  return { rows: data as StudentSurveyRow[], total: count ?? 0 }
}

export async function listAllSurveys(): Promise<StudentSurveyRow[]> {
  const pageSize = 500
  const rows: StudentSurveyRow[] = []
  const seen = new Set<string>()
  for (let page = 0; ; page++) {
    const batch = await listSurveys(page, pageSize)
    for (const row of batch.rows) {
      if (seen.has(row.id)) throw new Error('Dữ liệu thay đổi trong lúc tải. Hãy làm mới để thống kê lại.')
      seen.add(row.id)
      rows.push(row)
    }
    if (rows.length >= batch.total) return rows
    if (batch.rows.length === 0) throw new Error('Chưa tải đủ câu trả lời khảo sát.')
  }
}
