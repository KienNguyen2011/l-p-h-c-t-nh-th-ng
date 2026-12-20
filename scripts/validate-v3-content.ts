import { readFile, readdir } from 'node:fs/promises'
import katex from 'katex'
import { parseDraftPackage, lessonBodyOf } from '../src/lib/draft-import'
import { parseAssessmentBlueprints } from '../src/lib/assessment-blueprint'

const folder = new URL('../content/drafts/', import.meta.url)
const names = (await readdir(folder)).filter((name) => name.endsWith('.json') &&
  !['a3-can-bac-hai-01.json', 'assessment-blueprints-01.json'].includes(name))
if (names.length !== 15) throw new Error(`Cần 15 gói dùng được, tìm thấy ${names.length}.`)
const byId = new Map<string, ReturnType<typeof parseDraftPackage>>()
const stems = new Map<string, string>()
const counts = { cards: 0, questions: 0, exercises: 0, formulas: 0 }
for (const name of names) {
  const pkg = parseDraftPackage(await readFile(new URL(name, folder), 'utf8'))
  if (byId.has(pkg.id)) throw new Error(`Mã gói trùng: ${pkg.id}.`)
  byId.set(pkg.id, pkg)
  const body = lessonBodyOf(pkg)
  const expressions = [...body.matchAll(/\$([^$\n]+)\$/g)]
  if (!expressions.length) throw new Error(`Bài ${pkg.id} chưa có công thức KaTeX.`)
  for (const [, expression] of expressions) {
    katex.renderToString(expression, { throwOnError: true, trust: false, strict: 'ignore' })
    counts.formulas++
  }
  counts.cards += pkg.flashcards.length
  counts.questions += pkg.quiz.length
  counts.exercises += pkg.exercises.length
  for (const question of pkg.quiz) {
    const stem = question.stem.trim().toLocaleLowerCase('vi')
    const prior = stems.get(stem)
    if (prior) throw new Error(`Câu trùng đề giữa ${prior} và ${pkg.id}/${question.id}.`)
    stems.set(stem, `${pkg.id}/${question.id}`)
  }
}
if (counts.cards !== 90 || counts.questions !== 138 || counts.exercises !== 40) {
  throw new Error('Số lượng học liệu khác danh mục đã kiểm duyệt.')
}
const blueprints = parseAssessmentBlueprints(JSON.parse(await readFile(new URL('assessment-blueprints-01.json', folder), 'utf8')))
if (blueprints.length !== 4) throw new Error('Cần một đánh giá đầu vào và ba bài cuối chuyên đề.')
for (const assessment of blueprints) {
  let estimated = 0
  let questions = 0
  const levels = new Set<string>()
  for (const item of assessment.items) {
    const pkg = byId.get(item.packageId)
    if (!pkg || pkg.topic !== assessment.topic) throw new Error(`Sai gói tham chiếu của ${assessment.id}.`)
    for (const id of item.questionIds) {
      const question = pkg.quiz.find((row) => row.id === id)
      if (!question) throw new Error(`Thiếu câu ${item.packageId}/${id}.`)
      estimated += question.estimatedMinutes ?? 1
      levels.add(question.difficulty)
      questions++
    }
    for (const id of item.exerciseIds) if (!pkg.exercises.some((row) => row.id === id)) {
      throw new Error(`Thiếu bài tự luận ${item.packageId}/${id}.`)
    }
  }
  if (questions !== 8 || !levels.has('CB') || !levels.has('TH') || !levels.has('VD') || estimated > assessment.minutes) {
    throw new Error(`Phân bố mức độ hoặc thời lượng của ${assessment.id} chưa hợp lý.`)
  }
}
console.log(`Đạt: 15 bài, ${counts.cards} thẻ, ${counts.questions} câu, ${counts.exercises} tự luận, ${counts.formulas} công thức KaTeX và 4 blueprint.`)
