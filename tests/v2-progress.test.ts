import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getProgress } from '../src/lib/progress'
import type { LearningSessionRow, TopicProgressRow } from '../src/lib/student-api'

const fixedNow = new Date('2026-11-30T17:30:00Z') // 00:30 ngày 01/12 ở Việt Nam.
const joinedAt = '2026-11-28T08:00:00Z'

function session(date: string, minutes: number, target: number, exercises: number, score: number | null): LearningSessionRow {
  return { id: `${date}-${minutes}`, profile_id: 'fake', study_date: date,
    duration_minutes: minutes, target_minutes_at_time: target,
    completed_exercises: exercises, quiz_score: score, topic: null, source: 'teacher', created_at: `${date}T08:00:00Z` }
}

test('chưa có buổi học hoặc đánh giá thực tế thì không có phần trăm tiến độ', () => {
  const result = getProgress([], [], joinedAt, fixedNow)
  assert.equal(result.hasRealData, false)
  assert.equal(result.dailyGoalRate, null)
  assert.equal(result.averageQuizScore, null)
  assert.equal(result.daysStudied, 0)
})

test('thống kê theo ngày Việt Nam, cộng nhiều buổi cùng ngày và không tính ngày mở tab', () => {
  const sessions = [
    session('2026-11-29', 6, 10, 2, 7),
    session('2026-11-30', 5, 15, 1, null),
    session('2026-11-30', 10, 15, 3, 9),
  ]
  const result = getProgress(sessions, [], joinedAt, fixedNow)
  assert.equal(result.daysStudied, 2)
  assert.equal(result.totalMinutes, 21)
  assert.equal(result.completedExercises, 6)
  assert.equal(result.completedGoalDays, 1)
  assert.equal(result.dailyGoalRate, 1 / 4) // 28/11 đến 01/12.
  assert.equal(result.streak, 2) // Hôm nay 01/12 chưa học, tính đến hôm qua.
  assert.equal(result.averageQuizScore, 8)
  assert.equal(result.lastStudyDate, '2026-11-30')
  assert.equal(result.last7DaysMinutes, 21)
  assert.equal(result.previous7DaysMinutes, 0)
})

test('đánh giá chủ đề chỉ dùng bản thực tế mới nhất; không suy ra từ khảo sát', () => {
  const topics = [
    { id: 'old', profile_id: 'fake', topic: 'Phương trình', assessed_score: 4, assessment_kind: 'teacher', assessed_at: '2026-11-22T08:00:00Z' },
    { id: 'new', profile_id: 'fake', topic: 'Phương trình', assessed_score: 7, assessment_kind: 'teacher', assessed_at: '2026-11-29T08:00:00Z' },
  ] as TopicProgressRow[]
  const result = getProgress([], topics, joinedAt, fixedNow)
  assert.equal(result.hasRealData, true)
  assert.equal(result.dailyGoalRate, null)
  assert.equal(result.latestTopics.length, 1)
  assert.equal(result.latestTopics[0].assessed_score, 7)
})

test('ngày trước khi tham gia không làm tỷ lệ vượt 100%, ngày tương lai không được tính', () => {
  const result = getProgress([
    session('2026-11-27', 10, 10, 1, null),
    session('2026-11-28', 10, 10, 1, null),
    session('2026-11-30', 10, 10, 1, null),
    session('2026-12-02', 10, 10, 1, null),
  ], [], '2026-11-30T08:00:00Z', fixedNow)
  assert.equal(result.daysStudied, 3)
  assert.equal(result.completedGoalDays, 1)
  assert.equal(result.dailyGoalRate, 1 / 2)
  assert.equal(result.lastStudyDate, '2026-11-30')
})
