import type { DraftState, StudentSurvey } from '../types'

export const DRAFT_KEY = 'tinh_thuong_k12_survey_draft_v1'
// Dữ liệu giai đoạn 1 dưới khóa này chưa từng được gửi tới database.
export const COMPLETED_KEY = 'tinh_thuong_k12_survey_completed_v1'
export const SUBMITTED_KEY = 'tinh_thuong_k12_survey_submitted_v2'

function isSurvey(value: unknown): value is StudentSurvey {
  if (!value || typeof value !== 'object') return false
  const s = value as Record<string, unknown>
  const strings = ['id', 'nickname', 'scheduleNote', 'otherMathTopic', 'otherDifficulty', 'additionalNote', 'recruitmentStatement', 'createdAt', 'updatedAt']
  if (s.schemaVersion !== 1 || !strings.every((key) => typeof s[key] === 'string')) return false
  if (s.dailyStudyMinutes !== null && ![10, 15, 20].includes(s.dailyStudyMinutes as number)) return false
  if (s.mathScore !== null && (typeof s.mathScore !== 'number' || s.mathScore < 0 || s.mathScore > 10 || s.mathScore * 2 % 1 !== 0)) return false
  if (typeof s.scheduleUndecided !== 'boolean') return false
  return ['availableDays', 'weakMathTopics', 'learningDifficulties'].every((key) => Array.isArray(s[key]) && (s[key] as unknown[]).every((item) => typeof item === 'string'))
}

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) as unknown : null
  } catch {
    try { localStorage.removeItem(key) } catch { /* storage may be disabled */ }
    return null
  }
}

export function readDraft(): DraftState | null {
  const value = read(DRAFT_KEY)
  if (value === null) return null
  if (!value || typeof value !== 'object') return removeInvalid(DRAFT_KEY)
  const draft = value as Record<string, unknown>
  if (!isSurvey(draft.survey) || typeof draft.step !== 'number' || !Number.isInteger(draft.step) || draft.step < 0 || typeof draft.returnToReview !== 'boolean') return removeInvalid(DRAFT_KEY)
  return draft as unknown as DraftState
}

export function readCompleted(): StudentSurvey | null {
  const value = read(COMPLETED_KEY)
  if (value === null) return null
  return isSurvey(value) ? value : removeInvalid(COMPLETED_KEY)
}

export function readSubmitted(): StudentSurvey | null {
  const value = read(SUBMITTED_KEY)
  if (value === null) return null
  return isSurvey(value) ? value : removeInvalid(SUBMITTED_KEY)
}

function removeInvalid(key: string): null {
  try { localStorage.removeItem(key) } catch { /* storage may be disabled */ }
  return null
}

export function saveDraft(value: DraftState): boolean {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(value))
    localStorage.removeItem(COMPLETED_KEY)
    return true
  } catch { return false }
}

export function saveSubmitted(value: StudentSurvey): boolean {
  try {
    localStorage.setItem(SUBMITTED_KEY, JSON.stringify(value))
    localStorage.removeItem(DRAFT_KEY)
    localStorage.removeItem(COMPLETED_KEY)
    return true
  } catch { return false }
}

export function clearSurvey(): void {
  try { localStorage.removeItem(DRAFT_KEY); localStorage.removeItem(COMPLETED_KEY); localStorage.removeItem(SUBMITTED_KEY) } catch { /* storage may be disabled */ }
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (part) => {
    const random = Math.floor(Math.random() * 16)
    return (part === 'x' ? random : (random & 3) | 8).toString(16)
  })
}

export function newSurvey(): StudentSurvey {
  const now = new Date().toISOString()
  return {
    id: newId(),
    nickname: '', dailyStudyMinutes: null, mathScore: null,
    availableDays: [], scheduleUndecided: false, scheduleNote: '',
    weakMathTopics: [], otherMathTopic: '', learningDifficulties: [], otherDifficulty: '',
    additionalNote: '', recruitmentStatement: '', createdAt: now, updatedAt: now,
    schemaVersion: 1,
  }
}
