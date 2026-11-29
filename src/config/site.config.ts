export const siteConfig = {
  name: 'LỚP HỌC TÌNH THƯƠNG',
  course: 'K12',
  surveyClosedMessage: 'Anh chưa mở nhận khảo sát hoặc đợt khảo sát hiện tại đã kết thúc. Các em quay lại sau nhé! ❤️',
  welcome: {
    title: 'Chào mừng các em đến với lớp học tình thương! ❤️',
    highlight: 'lớp học tình thương',
    body: 'Chào mừng các em đến với lớp học tình thương, lớp học dự định bắt đầu vào lúc ra tết, hy vọng không phải dự án ma để chúng ta có cơ hội hữu duyên collab.',
    button: 'Cùng tìm hiểu nào! →',
  },
  purpose: {
    eyebrow: '01 / CHIẾC WEB NHỎ, KẾ HOẠCH LỚN',
    title: 'Chiếc web này có gì đặc biệt? 🤔',
    body: 'Trang web này không chỉ để khảo sát các em mà sau này sẽ có hệ thống bài học và trắc nghiệm trên này kèm bài tập để theo dõi tiến độ học tập của các em, vì vậy nên hãy đến đây với tinh thần nghiêm túc và sẽ tiến bộ qua từng ngày.',
    button: 'Tiếp tục nào! →',
    futureFeatures: [
      { emoji: '📚', title: 'Hệ thống bài học', description: 'Học và ôn tập kiến thức Toán.' },
      { emoji: '🧠', title: 'Trắc nghiệm', description: 'Kiểm tra mức độ hiểu bài.' },
      { emoji: '✍️', title: 'Bài tập', description: 'Luyện tập và củng cố kiến thức.' },
      { emoji: '📈', title: 'Tiến độ học tập', description: 'Theo dõi sự tiến bộ qua từng ngày.' },
    ],
  },
  teacher: {
    eyebrow: '02 / LÀM QUEN MỘT CHÚT',
    title: 'Giới thiệu một chút về bản thân anh 😎',
    paragraphs: [
      'Giới thiệu một chút về bản thân, chắc đa số mấy đứa cũng đã biết rồi nên anh chỉ bổ sung thêm chút về phong cách dạy của anh, lớp học của anh sẽ đi ngược lại với sếp tổng-tức là cô Yến của các em :)), anh dạy qua 2 khóa trước là k10 và k11 thì đều đi theo phong cách nói chuyện cợt nhả, thoải mái nên là mỗi buổi học sẽ tạo cho các em sự thoải mái nhất có thể.',
      'Vì đây là lớp bổ trợ cho các em nên anh không căng thẳng hay khắt khe điều gì cả, ngoài học tập ra thì lớp này còn hỗ trợ nhiều vấn đề khác, nếu em có gì khó khăn có thể nhắn lên nhóm hoặc nhắn tin riêng, anh sẽ hỗ trợ hết mức có thể.',
    ],
    button: 'Oke, giờ đến lượt các em! 🚀',
  },
  review: {
    title: 'Kiểm tra lại thông tin một chút nhé!',
    description: 'Đọc lại trước khi chốt đơn. Em có thể sửa từng câu trả lời bất cứ lúc nào.',
    button: 'Gửi đơn về đội! 🚀',
  },
  complete: {
    titlePrefix: 'Tuyệt vời,',
    paragraphs: [
      'Cảm ơn em đã dành thời gian hoàn thành khảo sát.',
      'Hy vọng sau Tết chúng ta sẽ có cơ hội hữu duyên collab và cùng nhau tiến bộ qua từng ngày nhé.',
      'Hẹn gặp lại em tại lớp học tình thương! ❤️',
    ],
    notice: 'Câu trả lời của em đã được hệ thống xác nhận và lưu thành công.',
    restartButton: 'Bắt đầu lại khảo sát',
    restartConfirm: 'Bắt đầu lại sẽ xóa dữ liệu trên thiết bị này. Câu trả lời đã gửi trên hệ thống vẫn được giữ. Em chắc chắn chứ?',
  },
} as const
