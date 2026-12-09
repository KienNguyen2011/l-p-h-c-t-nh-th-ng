# Thứ tự hoàn thiện K12

1. Hoàn tất username Auth V2 và xác minh CI Supabase Local, Vercel Dev/Preview an toàn.
2. Giữ Production V1 đang chạy; chuẩn bị backup/restore, migration tương thích và rollback rồi xin phê duyệt riêng trước migration/deploy.
3. Biên soạn nội dung Toán 9 nguyên bản ở trạng thái draft từ bản đồ [CURRICULUM.md](./CURRICULUM.md), kiểm chứng từng câu và chờ giáo viên duyệt.
4. Trên `feature/learning-platform-v3`, đã viết migration và giao diện đầu cho kho bài giảng, flashcard, trắc nghiệm, bài giao 10/15/20 phút, sổ tay lỗi sai và thống kê điểm từng học sinh. Chạy Supabase Local CI thật, kiểm tra đường xuất bản/đáp án và CMS trước khi coi tính năng ổn định. Tiếp theo bổ sung bài tập tự luận/chấm tay, đánh giá đầu vào và gợi ý lộ trình rule-based. Không thêm dịch vụ trả phí.

Trạng thái và các cổng kiểm thử: [PROJECT_STATUS.md](./PROJECT_STATUS.md), [TEST_REPORT.md](./TEST_REPORT.md), [USERNAME_AUTH_AND_DEPLOYMENT.md](./USERNAME_AUTH_AND_DEPLOYMENT.md).
