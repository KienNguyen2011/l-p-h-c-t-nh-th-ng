export type AssessmentBlueprint = {
  id: string
  title: string
  kind: 'diagnostic' | 'topic_test'
  minutes: 10 | 15 | 20
  topic: string
  items: { packageId: string; questionIds: string[]; exerciseIds: string[] }[]
  reviewFocus: string[]
}

type QuestionRef = { id: string; topic_id: string; status: string; tags: string[] }
type TopicRef = { id: string; code: string }

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Tệp đánh giá không đúng cấu trúc JSON.')
  return value as Record<string, unknown>
}

function label(value: unknown, name: string): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 160) throw new Error(`${name} không hợp lệ.`)
  return value.trim()
}

function labels(value: unknown, name: string): string[] {
  if (!Array.isArray(value)) throw new Error(`${name} phải là danh sách.`)
  return value.map((item) => label(item, name))
}

export function parseAssessmentBlueprints(input: unknown): AssessmentBlueprint[] {
  const root = record(input)
  if (!Array.isArray(root.assessments) || !root.assessments.length || root.assessments.length > 20) {
    throw new Error('Tệp phải có từ 1 đến 20 bản nháp đánh giá.')
  }
  const ids = new Set<string>()
  return root.assessments.map((unknownAssessment) => {
    const assessment = record(unknownAssessment)
    const id = label(assessment.id, 'Mã bài đánh giá')
    if (ids.has(id)) throw new Error(`Mã bài đánh giá ${id} bị trùng.`)
    ids.add(id)
    const kind = assessment.kind === 'topic_review' ? 'topic_test' : assessment.kind
    if (kind !== 'topic_test' && kind !== 'diagnostic') throw new Error(`Loại bài của ${id} không hợp lệ.`)
    if (assessment.minutes !== 10 && assessment.minutes !== 15 && assessment.minutes !== 20) {
      throw new Error(`Thời lượng của ${id} phải là 10, 15 hoặc 20 phút.`)
    }
    if (!Array.isArray(assessment.items) || !assessment.items.length) throw new Error(`${id} chưa có câu hỏi.`)
    const seen = new Set<string>()
    const items = assessment.items.map((unknownItem) => {
      const item = record(unknownItem)
      const packageId = label(item.packageId, 'Mã gói')
      const questionIds = labels(item.questionIds, 'Mã câu hỏi')
      if (!questionIds.length) throw new Error(`${id} có gói không chứa câu hỏi.`)
      for (const questionId of questionIds) {
        const key = `${packageId}/${questionId}`
        if (seen.has(key)) throw new Error(`${id} tham chiếu trùng câu ${key}.`)
        seen.add(key)
      }
      return { packageId, questionIds, exerciseIds: labels(item.exerciseIds ?? [], 'Mã bài tự luận') }
    })
    if (seen.size > 50) throw new Error(`${id} vượt giới hạn 50 câu.`)
    return {
      id, title: label(assessment.title, 'Tên bài đánh giá'), kind,
      minutes: assessment.minutes, topic: label(assessment.topic, 'Mã chuyên đề'), items,
      reviewFocus: labels(assessment.reviewFocus ?? [], 'Trọng tâm ôn tập'),
    }
  })
}

export function resolveAssessmentQuestions(assessment: AssessmentBlueprint, topics: TopicRef[], questions: QuestionRef[]) {
  const topicId = topics.find((item) => item.code === assessment.topic)?.id
  const ids: string[] = []
  const missing: string[] = []
  for (const item of assessment.items) for (const questionId of item.questionIds) {
    const ref = `${item.packageId}/${questionId}`
    const matches = questions.filter((question) => question.topic_id === topicId && question.status === 'published' &&
      question.tags?.some((tag) => tag.startsWith(`${item.packageId}/v`) && tag.endsWith(`/${questionId}`)))
    if (matches.length === 1) ids.push(matches[0].id)
    else missing.push(matches.length ? `${ref} (trùng phiên bản)` : ref)
  }
  if (!topicId) missing.unshift(`Chuyên đề ${assessment.topic}`)
  return { topicId, ids, missing }
}
