export type QuestionId = 'dailyStudyMinutes' | 'nickname' | 'mathScore' | 'availableDays' | 'weakMathTopics' | 'learningDifficulties' | 'additionalNote' | 'recruitmentStatement'

export interface StudentSurvey {
  id: string
  nickname: string
  dailyStudyMinutes: 10 | 15 | 20 | null
  mathScore: number | null
  availableDays: string[]
  scheduleUndecided: boolean
  scheduleNote: string
  weakMathTopics: string[]
  otherMathTopic: string
  learningDifficulties: string[]
  otherDifficulty: string
  additionalNote: string
  recruitmentStatement: string
  createdAt: string
  updatedAt: string
  schemaVersion: 1
}

export interface DraftState {
  survey: StudentSurvey
  step: number
  returnToReview: boolean
}
