export type DraftQuestion = { id: string; difficulty: 'CB' | 'TH' | 'VD' | 'NC'; kind: string;
  stem: string; options: [string, string, string, string]; correct: number; solution: string;
  estimatedMinutes?: number; errorPatterns: string[] }
export type DraftExercise = { id: string; difficulty: DraftQuestion['difficulty']; kind: string;
  problem: string; steps: string[]; answer: string }
export type DraftPackage = {
  id: string; version: number; status: 'draft'; teacherApproved: false; topic: string; title: string;
  objectives: string[]; prerequisites: string[]; sourceNotes: Array<Record<string, unknown>>;
  lesson: { heading: string; body: string }[]; examples: { problem: string; steps: string[]; answer: string }[];
  commonErrors: { error: string; correction: string }[];
  flashcards: { front: string; back: string }[]; quiz: DraftQuestion[]; exercises: DraftExercise[];
  practicePlans?: { minutes: number; sequence: string }[];
  verification: { status: string; teacherApproved: false }
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('JSON phải là một gói học liệu dạng object.')
  return value as Record<string, unknown>
}
function line(value: unknown, label: string, max: number, min = 1): string {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max)
    throw new Error(`${label} phải dài từ ${min} đến ${max} ký tự.`)
  return value.trim()
}
function list(value: unknown, label: string, min = 0): unknown[] {
  if (!Array.isArray(value) || value.length < min || value.length > 200) throw new Error(`${label} cần là danh sách hợp lệ.`)
  return value
}
function strings(value: unknown, label: string, min = 0): string[] {
  return list(value, label, min).map((item, index) => line(item, `${label} ${index + 1}`, 1000))
}
function difficulty(value: unknown): DraftQuestion['difficulty'] {
  if (value !== 'CB' && value !== 'TH' && value !== 'VD' && value !== 'NC') throw new Error('Mức độ phải là CB, TH, VD hoặc NC.')
  return value
}

export function parseDraftPackage(text: string): DraftPackage {
  if (text.length > 1_000_000) throw new Error('Tệp JSON vượt giới hạn 1 MB.')
  let data: Record<string, unknown>
  try { data = object(JSON.parse(text)) } catch (cause) {
    throw new Error(cause instanceof SyntaxError ? 'Tệp không phải JSON hợp lệ.' : 'JSON phải là một gói học liệu dạng object.')
  }
  if (data.status !== 'draft' || data.teacherApproved !== false)
    throw new Error('Chỉ nhập gói draft chưa được giáo viên duyệt.')
  const verification = object(data.verification)
  if (verification.status !== 'independently_checked' || verification.teacherApproved !== false)
    throw new Error('Gói cần có kết quả kiểm chứng độc lập và chưa được giáo viên duyệt.')
  const topic = line(data.topic, 'Mã chuyên đề', 8, 2).toUpperCase()
  if (!/^[A-Z][A-Z0-9]{1,7}$/.test(topic)) throw new Error('Mã chuyên đề không hợp lệ.')
  const id = line(data.id, 'Mã gói', 100)
  if (id === 'a3-can-bac-hai-01')
    throw new Error('Gói A3 cũ chứa câu hỏi q1–q10 đã lộ đáp án trong Git. Hãy biên soạn gói mới trước khi nhập CMS.')
  const title = line(data.title, 'Tên gói', 120, 3)
  if (!Number.isInteger(data.version) || Number(data.version) < 1) throw new Error('Phiên bản gói phải là số nguyên dương.')
  const objectives = strings(data.objectives, 'Mục tiêu')
  const prerequisites = strings(data.prerequisites, 'Tiên quyết')
  const sourceNotes = list(data.sourceNotes, 'Nguồn tham khảo', 1).map((item, index) => {
    const row = object(item)
    if (!row.id && !row.url) throw new Error(`Nguồn ${index + 1} cần mã tài liệu hoặc URL.`)
    line(row.scope, `Phạm vi nguồn ${index + 1}`, 1000)
    return row
  })
  const lesson = list(data.lesson, 'Bài giảng', 1).map((item, index) => {
    const row = object(item)
    return { heading: line(row.heading, `Tiêu đề phần ${index + 1}`, 150), body: line(row.body, `Nội dung phần ${index + 1}`, 5000, 10) }
  })
  const examples = list(data.examples ?? [], 'Ví dụ').map((item, index) => {
    const row = object(item)
    return { problem: line(row.problem, `Ví dụ ${index + 1}`, 3000), steps: strings(row.steps, `Bước ví dụ ${index + 1}`, 1), answer: line(row.answer, `Đáp số ví dụ ${index + 1}`, 1000) }
  })
  const commonErrors = list(data.commonErrors ?? [], 'Lỗi thường gặp').map((item, index) => {
    const row = object(item)
    return { error: line(row.error, `Lỗi ${index + 1}`, 1000), correction: line(row.correction, `Sửa lỗi ${index + 1}`, 1000) }
  })
  const flashcards = list(data.flashcards, 'Flashcard').map((item, index) => {
    const row = object(item)
    return { front: line(row.front, `Flashcard ${index + 1} mặt trước`, 1000, 3), back: line(row.back, `Flashcard ${index + 1} mặt sau`, 2000, 3) }
  })
  if (new Set(flashcards.map((item) => item.front.toLocaleLowerCase('vi'))).size !== flashcards.length)
    throw new Error('Có flashcard trùng mặt trước trong tệp.')
  const ids = new Set<string>()
  const quiz = list(data.quiz, 'Câu hỏi').map((item, index) => {
    const row = object(item)
    const questionId = line(row.id, `Mã câu ${index + 1}`, 100)
    if (ids.has(questionId)) throw new Error(`Trùng mã câu ${questionId} trong tệp.`)
    ids.add(questionId)
    const options = list(row.options, `Lựa chọn câu ${index + 1}`, 4).map((value, at) => line(value, `Lựa chọn ${at + 1}`, 1000))
    if (options.length !== 4 || new Set(options.map((value) => value.toLocaleLowerCase('vi'))).size !== 4)
      throw new Error(`Câu ${questionId} phải có bốn đáp án khác nhau.`)
    if (!Number.isInteger(row.correct) || Number(row.correct) < 0 || Number(row.correct) > 3)
      throw new Error(`Câu ${questionId} cần chỉ số đáp án đúng từ 0 đến 3.`)
    const estimatedMinutes = row.estimatedMinutes === undefined ? undefined : Number(row.estimatedMinutes)
    if (estimatedMinutes !== undefined && (!Number.isInteger(estimatedMinutes) || estimatedMinutes < 1 || estimatedMinutes > 15))
      throw new Error(`Câu ${questionId} cần thời gian dự kiến từ 1 đến 15 phút.`)
    const errorPatterns = row.errorPatterns === undefined ? [] : strings(row.errorPatterns, `Lỗi thường gặp câu ${questionId}`)
    if (errorPatterns.length > 5) throw new Error(`Câu ${questionId} chỉ nhận tối đa năm lỗi thường gặp.`)
    const solution = line(row.solution, `Lời giải câu ${questionId}`, 6000, 10)
    if (solution.length + errorPatterns.join('; ').length + 20 > 6000)
      throw new Error(`Lời giải và lỗi thường gặp câu ${questionId} vượt giới hạn.`)
    return { id: questionId, kind: line(row.kind, 'Dạng bài', 150), difficulty: difficulty(row.difficulty),
      stem: line(row.stem, `Đề câu ${questionId}`, 3000, 5), options: options as DraftQuestion['options'],
      correct: Number(row.correct), solution, estimatedMinutes, errorPatterns }
  })
  if (quiz.length > 50) throw new Error('Một bài trắc nghiệm chỉ nhận tối đa 50 câu. Hãy chia gói nhỏ hơn.')
  if (new Set(quiz.map((item) => item.stem.toLocaleLowerCase('vi'))).size !== quiz.length)
    throw new Error('Có câu hỏi trùng đề trong tệp.')
  const exercises = list(data.exercises, 'Bài tập').map((item, index) => {
    const row = object(item)
    const exerciseId = line(row.id, `Mã bài ${index + 1}`, 100)
    if (ids.has(exerciseId)) throw new Error(`Trùng mã ${exerciseId} trong tệp.`)
    ids.add(exerciseId)
    const steps = strings(row.steps, `Bước giải ${exerciseId}`, 1)
    const answer = line(row.answer, `Đáp số ${exerciseId}`, 2000)
    if (`${steps.join('\n')}\nĐáp số: ${answer}`.length > 8000) throw new Error(`Lời giải bài ${exerciseId} vượt giới hạn 8.000 ký tự.`)
    return { id: exerciseId, kind: line(row.kind, 'Dạng bài tập', 150), difficulty: difficulty(row.difficulty),
      problem: line(row.problem, `Đề bài ${exerciseId}`, 5000, 10), steps, answer }
  })
  if (new Set(exercises.map((item) => item.problem.toLocaleLowerCase('vi'))).size !== exercises.length)
    throw new Error('Có bài tập trùng đề trong tệp.')
  const practicePlans = data.practicePlans === undefined ? undefined : list(data.practicePlans, 'Lộ trình').map((item) => {
    const row = object(item)
    if (![10, 15, 20].includes(Number(row.minutes))) throw new Error('Lộ trình chỉ nhận 10, 15 hoặc 20 phút.')
    return { minutes: Number(row.minutes), sequence: line(row.sequence, 'Nội dung lộ trình', 1000) }
  })
  return { id, version: Number(data.version), status: 'draft', teacherApproved: false, topic, title,
    objectives, prerequisites, sourceNotes, lesson, examples, commonErrors, flashcards, quiz, exercises,
    practicePlans, verification: { status: 'independently_checked', teacherApproved: false } }
}

export function lessonBodyOf(pkg: DraftPackage): string {
  const parts = [
    '## Mục tiêu', ...pkg.objectives,
    '## Kiến thức cần nhớ', ...pkg.lesson.flatMap((part) => [`### ${part.heading}`, part.body]),
    ...pkg.examples.flatMap((example) => [`## Ví dụ: ${example.problem}`, ...example.steps, `Đáp số: ${example.answer}`]),
    ...pkg.commonErrors.flatMap((item) => [`## Lỗi thường gặp: ${item.error}`, item.correction]),
  ]
  const body = parts.join('\n\n')
  if (body.length > 20_000) throw new Error('Nội dung bài giảng vượt giới hạn 20.000 ký tự của CMS.')
  return body
}
