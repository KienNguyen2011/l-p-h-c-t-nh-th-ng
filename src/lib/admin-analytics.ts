import { scheduleOptions } from '../config/schedule.config'
import type { StudentSurveyRow } from './survey-api'

export interface SurveyFilters {
  search: string
  minutes: string
  day: string
  scoreBand: string
}

const scoreBands = [
  { id: '0-2', label: '0–2', min: 0, max: 2 },
  { id: '2.5-4.5', label: '2,5–4,5', min: 2.5, max: 4.5 },
  { id: '5-6.5', label: '5–6,5', min: 5, max: 6.5 },
  { id: '7-8.5', label: '7–8,5', min: 7, max: 8.5 },
  { id: '9-10', label: '9–10', min: 9, max: 10 },
] as const

function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLocaleLowerCase('vi-VN')
}

export function filterSurveys(rows: StudentSurveyRow[], filters: SurveyFilters) {
  const search = normalize(filters.search.trim())
  const scoreBand = scoreBands.find((item) => item.id === filters.scoreBand)
  return rows.filter((row) => {
    if (search && !normalize(row.nickname).includes(search) && !row.id.toLowerCase().includes(search)) return false
    if (filters.minutes && row.daily_study_minutes !== Number(filters.minutes)) return false
    if (filters.day && !row.available_days.includes(filters.day)) return false
    if (scoreBand && (row.math_score < scoreBand.min || row.math_score > scoreBand.max)) return false
    return true
  })
}

export function getSurveyAnalytics(rows: StudentSurveyRow[]) {
  const total = rows.length
  const minutes = [10, 15, 20].map((value) => ({ label: `${value} phút`, count: rows.filter((row) => row.daily_study_minutes === value).length }))
  const days = scheduleOptions.map((option) => ({ label: option.label, count: rows.filter((row) => row.available_days.includes(option.id)).length }))
  const undecided = rows.filter((row) => row.schedule_undecided).length
  const averageScore = total ? rows.reduce((sum, row) => sum + row.math_score, 0) / total : null
  const scores = scoreBands.map((band) => ({ label: band.label, count: rows.filter((row) => row.math_score >= band.min && row.math_score <= band.max).length }))
  const topicCounts = new Map<string, number>()
  for (const row of rows) {
    for (const topic of new Set(row.weak_math_topics)) topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1)
  }
  const topics = [...topicCounts].map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'vi'))
  return { total, minutes, days, undecided, averageScore, scores, topics }
}

export const scoreFilterOptions = scoreBands.map(({ id, label }) => ({ id, label }))
