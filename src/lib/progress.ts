import type { LearningSessionRow, TopicProgressRow } from './student-api'

export interface DailyProgress {
  date: string
  minutes: number
  targetMinutes: number
  completedExercises: number
  averageQuizScore: number | null
  goalReached: boolean
}

function dateNumber(value: string) {
  return Date.parse(`${value}T00:00:00Z`) / 86_400_000
}

function vietnamDate(value: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(value)
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

export function getProgress(sessions: LearningSessionRow[], topics: TopicProgressRow[], joinedAt: string | null, now = new Date()) {
  const today = vietnamDate(now)
  const todayNumber = dateNumber(today)
  const byDate = new Map<string, LearningSessionRow[]>()
  for (const session of sessions) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(session.study_date)) continue
    if (dateNumber(session.study_date) > todayNumber) continue
    byDate.set(session.study_date, [...(byDate.get(session.study_date) ?? []), session])
  }
  const days: DailyProgress[] = [...byDate].map(([date, entries]) => {
    const minutes = entries.reduce((sum, entry) => sum + entry.duration_minutes, 0)
    const targetMinutes = Math.max(...entries.map((entry) => entry.target_minutes_at_time))
    const scores = entries.map((entry) => entry.quiz_score).filter((score): score is number => score !== null)
    return {
      date, minutes, targetMinutes,
      completedExercises: entries.reduce((sum, entry) => sum + entry.completed_exercises, 0),
      averageQuizScore: scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null,
      goalReached: minutes >= targetMinutes,
    }
  }).sort((a, b) => b.date.localeCompare(a.date))
  const studied = new Set(days.map((day) => dateNumber(day.date)))
  let cursor = studied.has(todayNumber) ? todayNumber : todayNumber - 1
  let streak = 0
  while (studied.has(cursor)) { streak++; cursor-- }
  const firstDay = joinedAt ? dateNumber(vietnamDate(new Date(joinedAt))) : todayNumber
  const eligibleDays = Math.max(0, todayNumber - firstDay + 1)
  const completedGoalDays = days.filter((day) => day.goalReached && dateNumber(day.date) >= firstDay).length
  const quizScores = sessions.map((session) => session.quiz_score).filter((score): score is number => score !== null)
  const latestByTopic = new Map<string, TopicProgressRow>()
  for (const result of [...topics].sort((a, b) => b.assessed_at.localeCompare(a.assessed_at))) {
    if (!latestByTopic.has(result.topic)) latestByTopic.set(result.topic, result)
  }
  return {
    hasRealData: days.length > 0 || topics.length > 0,
    days,
    daysStudied: days.length,
    totalMinutes: days.reduce((sum, day) => sum + day.minutes, 0),
    completedExercises: days.reduce((sum, day) => sum + day.completedExercises, 0),
    completedGoalDays,
    dailyGoalRate: days.length && eligibleDays ? completedGoalDays / eligibleDays : null,
    streak,
    averageQuizScore: quizScores.length ? quizScores.reduce((sum, score) => sum + score, 0) / quizScores.length : null,
    lastStudyDate: days[0]?.date ?? null,
    last7DaysMinutes: days.filter((day) => todayNumber - dateNumber(day.date) < 7 && todayNumber >= dateNumber(day.date))
      .reduce((sum, day) => sum + day.minutes, 0),
    previous7DaysMinutes: days.filter((day) => todayNumber - dateNumber(day.date) >= 7 && todayNumber - dateNumber(day.date) < 14)
      .reduce((sum, day) => sum + day.minutes, 0),
    last30DaysMinutes: days.filter((day) => todayNumber - dateNumber(day.date) < 30 && todayNumber >= dateNumber(day.date))
      .reduce((sum, day) => sum + day.minutes, 0),
    previous30DaysMinutes: days.filter((day) => todayNumber - dateNumber(day.date) >= 30 && todayNumber - dateNumber(day.date) < 60)
      .reduce((sum, day) => sum + day.minutes, 0),
    latestTopics: [...latestByTopic.values()],
  }
}
