import type { StudentSurveyRow } from './survey-api'

const header = ['ID', 'Nickname', 'Phút mỗi ngày', 'Điểm Toán', 'Buổi học', 'Chưa xếp lịch', 'Ghi chú lịch', 'Kiến thức yếu', 'Kiến thức khác', 'Khó khăn', 'Khó khăn khác', 'Chia sẻ thêm', 'Final Challenge', 'Thời gian gửi']

export function surveyExportRows(rows: StudentSurveyRow[]): (string | number)[][] {
  return [header, ...rows.map((row) => [
    row.id, row.nickname, row.daily_study_minutes, row.math_score, row.available_days.join('; '),
    row.schedule_undecided ? 'Có' : 'Không', row.schedule_note, row.weak_math_topics.join('; '),
    row.other_math_topic, row.learning_difficulties.join('; '), row.other_difficulty,
    row.additional_note, row.recruitment_statement, row.created_at,
  ])]
}

function csvCell(value: string | number) {
  const text = String(value)
  // Chặn công thức khi mở CSV trong Excel hoặc Google Sheets.
  const safe = /^[\s]*[=+@-]/.test(text) ? `'${text}` : text
  return `"${safe.replaceAll('"', '""')}"`
}

export function downloadCsv(rows: StudentSurveyRow[]) {
  const csv = '\uFEFF' + surveyExportRows(rows).map((row) => row.map(csvCell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `k12-khao-sat-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export async function downloadExcel(rows: StudentSurveyRow[]) {
  const { default: writeExcelFile } = await import('write-excel-file/browser')
  const data = surveyExportRows(rows)
  await writeExcelFile(data, {
    columns: [38, 22, 18, 13, 25, 18, 32, 38, 30, 38, 30, 46, 46, 28].map((width) => ({ width })),
  }).toFile(`k12-khao-sat-${new Date().toISOString().slice(0, 10)}.xlsx`)
}
