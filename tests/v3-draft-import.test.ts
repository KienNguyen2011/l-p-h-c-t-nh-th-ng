import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lessonBodyOf, parseDraftPackage } from '../src/lib/draft-import'

const sample = {
  id: 'a1-example-01', version: 1, status: 'draft', teacherApproved: false,
  topic: 'A1', title: 'Giải phương trình mẫu', objectives: ['Giải và thử nghiệm.'],
  prerequisites: ['Phép cộng'], sourceNotes: [{ id: 'S01', scope: 'Chỉ tham khảo phân dạng.' }],
  lesson: [{ heading: 'Ý chính', body: 'Chuyển vế và kiểm tra lại nghiệm.' }],
  examples: [], commonErrors: [], flashcards: [{ front: 'Nghiệm là gì?', back: 'Giá trị làm phương trình đúng.' }],
  quiz: [{ id: 'q1', difficulty: 'CB', kind: 'Giải phương trình', stem: 'Giải x + 2 = 5.',
    options: ['x=1', 'x=2', 'x=3', 'x=4'], correct: 2, solution: 'Trừ 2 hai vế được x=3; thử 3+2=5.',
    estimatedMinutes: 2, errorPatterns: ['Quên trừ 2 ở hai vế.'] }],
  exercises: [{ id: 'e1', difficulty: 'TH', kind: 'Giải chi tiết', problem: 'Giải x + 3 = 7 và thử lại nghiệm.',
    steps: ['Trừ 3 hai vế được x=4.', 'Thử 4+3=7.'], answer: 'x=4' }],
  verification: { status: 'independently_checked', teacherApproved: false },
}

test('nhận gói hợp lệ và tạo bài giảng ngắn', () => {
  const parsed = parseDraftPackage(JSON.stringify(sample))
  assert.equal(parsed.quiz[0].correct, 2)
  assert.equal(parsed.quiz[0].estimatedMinutes, 2)
  assert.deepEqual(parsed.quiz[0].errorPatterns, ['Quên trừ 2 ở hai vế.'])
  assert.match(lessonBodyOf(parsed), /## Mục tiêu/)
})

test('từ chối gói đã duyệt hoặc thiếu kiểm chứng độc lập', () => {
  assert.throws(() => parseDraftPackage(JSON.stringify({ ...sample, status: 'published' })), /draft/)
  assert.throws(() => parseDraftPackage(JSON.stringify({ ...sample, verification: { status: 'unchecked', teacherApproved: false } })), /kiểm chứng/)
})

test('chặn gói A3 cũ có đáp án từng xuất hiện trên Git', () => {
  assert.throws(() => parseDraftPackage(JSON.stringify({ ...sample, id: 'a3-can-bac-hai-01' })), /đã lộ đáp án/)
})

test('từ chối đáp án trùng và chỉ số đáp án sai', () => {
  assert.throws(() => parseDraftPackage(JSON.stringify({ ...sample, quiz: [{ ...sample.quiz[0], options: ['A', 'A', 'B', 'C'] }] })), /bốn đáp án khác nhau/)
  assert.throws(() => parseDraftPackage(JSON.stringify({ ...sample, quiz: [{ ...sample.quiz[0], correct: 4 }] })), /từ 0 đến 3/)
  assert.throws(() => parseDraftPackage(JSON.stringify({ ...sample, quiz: [{ ...sample.quiz[0], estimatedMinutes: 16 }] })), /từ 1 đến 15 phút/)
})

test('từ chối bài tự luận không có bước giải', () => {
  assert.throws(() => parseDraftPackage(JSON.stringify({ ...sample,
    exercises: [{ ...sample.exercises[0], steps: [] }],
  })), /Bước giải/)
})
