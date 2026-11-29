import type { QuestionId } from '../types'

export interface SurveyQuestion {
  id: QuestionId
  type: 'study-plan' | 'nickname' | 'score' | 'schedule' | 'topics' | 'difficulties' | 'note' | 'challenge'
  title: string
  description?: string
  prompt?: string
  placeholder?: string
  required: boolean
  maxLength?: number
  nextLabel?: string
}

// Thứ tự trong mảng này quyết định thứ tự câu hỏi trên website.
export const surveyQuestions: SurveyQuestion[] = [
  {
    id: 'dailyStudyMinutes', type: 'study-plan', required: true,
    title: 'Các em sẵn sàng dành bao nhiêu phút 1 ngày để luyện tập trên web?',
    description: 'Không cần dành quá nhiều thời gian, quan trọng là chúng ta cố gắng tiến bộ qua từng ngày nhé!',
  },
  {
    id: 'nickname', type: 'nickname', required: true,
    title: 'Nickname của em là?',
    placeholder: 'Nhập tên hoặc nickname của em...', maxLength: 60,
  },
  {
    id: 'mathScore', type: 'score', required: true,
    title: 'Em tự đánh giá năng lực môn Toán của mình là bao nhiêu?',
    description: 'Đánh giá real nhé không phải ngại =)))',
  },
  {
    id: 'availableDays', type: 'schedule', required: true,
    title: 'Em có thể học vào buổi nào trong tuần?',
    description: 'Chọn tất cả những buổi em có thể học nhé, anh sẽ tổng hợp lại và lựa chọn lịch phù hợp nhất với mọi người.',
    placeholder: 'Em có thể đề xuất thời gian phù hợp ở đây...',
  },
  {
    id: 'weakMathTopics', type: 'topics', required: false,
    title: 'Những phần kiến thức nào đang làm khó em?',
    description: 'Chọn thoải mái đi các hôm mê =))) Anh cần biết để còn tìm cách cíu.',
    placeholder: 'Phần kiến thức khác em muốn nhắc đến...',
  },
  {
    id: 'learningDifficulties', type: 'difficulties', required: false,
    title: 'Điều gì khiến em gặp khó khăn khi học Toán nhỉ?',
    placeholder: 'Điều khác khiến em gặp khó khăn...',
  },
  {
    id: 'additionalNote', type: 'note', required: false,
    title: 'Còn điều gì khiến trò yêu băn khoăn không?',
    description: 'Em có thể chia sẻ những khó khăn, mong muốn đối với lớp học hoặc bất cứ điều gì mà em muốn anh biết nhé.',
    placeholder: 'Anh đang lắng nghe đây...', maxLength: 1500,
  },
  {
    id: 'recruitmentStatement', type: 'challenge', required: false,
    title: 'Tại sao anh nên mời em về đội?',
    prompt: 'Em hãy nói một câu chất và đẳng cấp với các đối thủ để thể hiện lý do anh nên mời em về đội =))',
    placeholder: 'Aura farming đi em', maxLength: 500, nextLabel: 'Chốt đơn! 🔥',
  },
]

export const learningDifficultyOptions = [
  'Em bị mất gốc một số kiến thức',
  'Em nghe giảng hiểu nhưng không làm được bài',
  'Em không biết bắt đầu giải bài tập từ đâu',
  'Em hay quên công thức',
  'Em thường mắc lỗi tính toán',
  'Em gặp khó khăn với hình học',
  'Em gặp khó khăn với đại số',
  'Em không biết cách tự học',
  'Em dễ mất tập trung khi học',
  'Em ngại hỏi khi không hiểu bài',
  'Em chưa có động lực học tập',
  'Em lo lắng về kỳ thi vào lớp 10',
  'Em không gặp khó khăn đáng kể',
  'Khác',
]

export function validateQuestion(question: SurveyQuestion, survey: import('../types').StudentSurvey): string | null {
  if (!question.required) return null
  switch (question.id) {
    case 'dailyStudyMinutes': return survey.dailyStudyMinutes === null ? 'Em chọn một mốc thời gian trước nhé.' : null
    case 'nickname': return survey.nickname.trim() ? null : 'Em nhập nickname trước nhé.'
    case 'mathScore': return survey.mathScore === null ? 'Em kéo thanh điểm hoặc chọn một mức điểm nhé.' : null
    case 'availableDays': return survey.availableDays.length || survey.scheduleUndecided ? null : 'Em chọn buổi học phù hợp hoặc cho anh biết em chưa sắp xếp được nhé.'
    case 'weakMathTopics': return survey.weakMathTopics.length ? null : 'Em chọn ít nhất một mục nhé.'
    case 'learningDifficulties': return survey.learningDifficulties.length ? null : 'Em chọn ít nhất một mục nhé.'
    case 'additionalNote': return survey.additionalNote.trim() ? null : 'Em viết thêm một chút nhé.'
    case 'recruitmentStatement': return survey.recruitmentStatement.trim() ? null : 'Cho anh thấy câu nói của em nhé.'
  }
}
