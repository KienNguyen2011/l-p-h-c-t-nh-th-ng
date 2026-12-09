import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const draft = JSON.parse(await readFile(new URL('../content/drafts/a3-can-bac-hai-01.json', import.meta.url)))
assert.equal(draft.status, 'draft')
assert.equal(draft.teacherApproved, false)
assert.equal(draft.topic, 'A3')
assert.equal(draft.quiz.length, 10)
assert.equal(draft.exercises.length, 4)
assert.equal(new Set(draft.quiz.map((item) => item.id)).size, draft.quiz.length)
assert.equal(new Set(draft.exercises.map((item) => item.id)).size, draft.exercises.length)
for (const question of draft.quiz) {
  assert.ok(['CB', 'TH', 'VD'].includes(question.difficulty))
  assert.equal(question.options.length, 4)
  assert.equal(new Set(question.options).size, 4, `${question.id}: phương án trùng`)
  assert.ok(Number.isInteger(question.correct) && question.correct >= 0 && question.correct < 4)
  assert.ok(question.solution.length >= 20)
}
for (const exercise of draft.exercises) {
  assert.ok(exercise.steps.length >= 2)
  assert.ok(exercise.answer.length > 0)
}
const answer = (id) => {
  const q = draft.quiz.find((item) => item.id === id)
  return q.options[q.correct]
}
const near = (a, b) => Math.abs(a - b) < 1e-10
assert.equal(answer('q1'), String(Math.sqrt(81)))
assert.equal(answer('q2'), String(Math.sqrt((-7) ** 2)))
assert.equal(answer('q3'), 'x≤7')
assert.ok(7 - 7 >= 0 && 7 - 7.01 < 0)
assert.equal(answer('q4'), '5√3')
assert.ok(near(Math.sqrt(75), 5 * Math.sqrt(3)))
assert.ok(near(Number(answer('q5')), Math.sqrt(12) * Math.sqrt(3)))
assert.ok(near(Number(answer('q6')), Math.sqrt(98) / Math.sqrt(2)))
assert.equal(answer('q7'), '5−x')
for (const x of [-3, 0, 4.99]) assert.ok(near(Math.sqrt((x - 5) ** 2), 5 - x))
assert.equal(answer('q8'), '18')
assert.ok(near(Math.sqrt(18 + 7), 5))
for (const x of [12, 25, 32]) assert.ok(!near(Math.sqrt(x + 7), 5))
assert.equal(answer('q9'), 'x≥0')
for (const x of [-5, -0.5, 0, 2]) assert.equal(near(Math.sqrt(x * x), x), x >= 0)
assert.equal(answer('q10'), '√18=3√2')
assert.ok(near(Math.sqrt(18), 3 * Math.sqrt(2)))

assert.equal(draft.exercises.find((item) => item.id === 'e1').answer, '4√2')
assert.ok(near(Math.sqrt(72) - Math.sqrt(8), 4 * Math.sqrt(2)))
assert.equal(draft.exercises.find((item) => item.id === 'e2').answer, 'x≥5/2 và x≠4')
for (let x = -10; x <= 10; x += 0.25) {
  assert.equal(2 * x - 5 >= 0 && x !== 4, x >= 2.5 && x !== 4)
}
assert.equal(draft.exercises.find((item) => item.id === 'e3').answer, '4')
for (const x of [-1, -0.5, 0, 2.9]) assert.ok(near(Math.sqrt((x - 3) ** 2) + Math.sqrt((x + 1) ** 2), 4))
assert.equal(draft.exercises.find((item) => item.id === 'e4').answer, 'x=7')
assert.ok(near(Math.sqrt(7 + 9), 7 - 3))
assert.ok(!near(Math.sqrt(0 + 9), 0 - 3))
console.log('A3 draft: cấu trúc, đáp án, điều kiện biên và 4 lời giải đạt kiểm chứng độc lập; còn chờ giáo viên duyệt.')
