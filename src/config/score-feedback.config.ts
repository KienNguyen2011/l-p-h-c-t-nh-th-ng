export const scoreFeedback = [
  { max: 4.5, emoji: '🌱', text: 'Không sao em nhé vẫn cíu tốt 🥹' },
  { max: 5.5, emoji: '🙂', text: 'Trên trung bình là vẫn oke rồi em.' },
  { max: 6.5, emoji: '✨', text: 'Có nền tảng đấy, bổ trợ tí là oke.' },
  { max: 7.5, emoji: '🔥', text: 'Khá oke đấy em.' },
  { max: 8.5, emoji: '💪', text: 'Con tướng này mạnh v :))' },
  { max: 10, emoji: '🏆', text: 'Cá thể vượt trội ???? Em được phép tốt nghiệp sớm =)))' },
] as const

export function getScoreFeedback(score: number) {
  return scoreFeedback.find((item) => score <= item.max) ?? scoreFeedback[scoreFeedback.length - 1]
}
