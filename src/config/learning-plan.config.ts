// Khung phân bổ thời gian. Đây là mục tiêu dự kiến, không phải buổi học đã hoàn thành.
export const learningPlanByMinutes = {
  10: { theory: 2, quiz: 3, exercise: 4, review: 1 },
  15: { theory: 3, quiz: 5, exercise: 5, review: 2 },
  20: { theory: 4, quiz: 6, exercise: 7, review: 3 },
} as const

export const studentStatusLabels = {
  pending: 'Chờ kích hoạt',
  active: 'Đang học',
  suspended: 'Tạm khóa',
  withdrawn: 'Ngừng học',
} as const
