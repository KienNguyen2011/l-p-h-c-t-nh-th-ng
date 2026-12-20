import assert from 'node:assert/strict'
import test from 'node:test'
import { parseAssessmentBlueprints, resolveAssessmentQuestions } from '../src/lib/assessment-blueprint'

const input = { assessments: [{ id: 'a1-final', title: 'Bài cuối chuyên đề A1', kind: 'topic_review', minutes: 20,
  topic: 'A1', items: [{ packageId: 'a1-lesson-01', questionIds: ['q1', 'q2'], exerciseIds: ['e1'] }],
  reviewFocus: ['Phương trình'] }] }

test('blueprint maps topic review to test and resolves only approved questions in the same topic', () => {
  const [assessment] = parseAssessmentBlueprints(input)
  assert.equal(assessment.kind, 'topic_test')
  const topics = [{ id: 'topic-a1', code: 'A1' }, { id: 'topic-a2', code: 'A2' }]
  const questions = [
    { id: 'question-1', topic_id: 'topic-a1', status: 'published', tags: ['a1-lesson-01/v1/q1'] },
    { id: 'question-2', topic_id: 'topic-a1', status: 'draft', tags: ['a1-lesson-01/v1/q2'] },
    { id: 'wrong-topic', topic_id: 'topic-a2', status: 'published', tags: ['a1-lesson-01/v1/q2'] },
  ]
  assert.deepEqual(resolveAssessmentQuestions(assessment, topics, questions), {
    topicId: 'topic-a1', ids: ['question-1'], missing: ['a1-lesson-01/q2'],
  })
  questions[1].status = 'published'
  assert.deepEqual(resolveAssessmentQuestions(assessment, topics, questions).ids, ['question-1', 'question-2'])
})

test('blueprint rejects duplicate and ambiguous question references', () => {
  assert.throws(() => parseAssessmentBlueprints({ assessments: [input.assessments[0], input.assessments[0]] }), /bị trùng/)
  assert.throws(() => parseAssessmentBlueprints({ assessments: [{ ...input.assessments[0],
    items: [{ packageId: 'a1-lesson-01', questionIds: ['q1', 'q1'] }] }] }), /tham chiếu trùng/)
  const [assessment] = parseAssessmentBlueprints(input)
  const result = resolveAssessmentQuestions(assessment, [{ id: 'topic-a1', code: 'A1' }], [
    { id: 'v1', topic_id: 'topic-a1', status: 'published', tags: ['a1-lesson-01/v1/q1'] },
    { id: 'v2', topic_id: 'topic-a1', status: 'published', tags: ['a1-lesson-01/v2/q1'] },
  ])
  assert.deepEqual(result.missing, ['a1-lesson-01/q1 (trùng phiên bản)', 'a1-lesson-01/q2'])
})
