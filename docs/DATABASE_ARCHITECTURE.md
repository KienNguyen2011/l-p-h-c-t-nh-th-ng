# Kiến trúc dữ liệu K12

Schema khảo sát V1 nằm trong supabase/schema.sql. Migration 20261130000001_student_management_v2.sql thêm hồ sơ, mục tiêu, buổi học, tiến độ chủ đề và nhận xét. Migration 20261208000002_student_username_auth.sql bổ sung username, cờ đổi mật khẩu, dấu thời gian phiên. Migration 20261209000003_student_link_nonce.sql bổ sung nonce một lần để trigger liên kết Auth tương thích GoTrue Local. Không sửa lịch sử migration cũ hoặc xóa khảo sát.

admin_users dùng Auth UUID để nhận diện Admin. student_profiles có survey_id và auth_user_id duy nhất; username có unique index không phân biệt hoa thường. Học sinh chỉ đọc dòng gắn Auth UUID của mình khi active, đã đổi mật khẩu và phiên hợp lệ. Học sinh không tự ghi buổi học, điểm hoặc nhận xét; giáo viên ghi qua quyền Admin. Khảo sát gốc không bị sửa khi đặt mục tiêu mới.

Migration `20261209000004_learning_platform.sql` thêm chuyên đề, bài giảng, flashcard, câu hỏi, khóa đáp án riêng, bài luyện, bài giao, bài nộp và lịch sử lỗi sai/ôn thẻ. Học sinh chỉ đọc nội dung đã xuất bản khi phiên V2 hợp lệ. `learning_question_keys` chỉ Admin đọc; RPC `learning_quiz_review` trả đáp án sau khi bài của chính học sinh đã nộp. RPC `submit_learning_quiz` chấm và ghi điểm/lỗi sai trong một transaction; bảng kết quả không cho học sinh ghi trực tiếp. Câu hỏi và khóa đáp án đã xuất bản bị khóa nội dung để giữ lịch sử chấm; sửa đề cần tạo bản câu hỏi mới. V3 không sửa/xóa bảng V1–V2.

Migration `20261209000005_learning_exercises.sql` thêm bài tập tự luận, khóa lời giải riêng và bài nộp bất biến với `request_id` chống nộp lặp. RPC học sinh ghi bài làm và chỉ sau đó xem lời giải tham khảo; RPC Admin chấm điểm/nhận xét thủ công. Học sinh không được tự ghi điểm hoặc xem bài của bạn khác. Bài tập và lời giải đã duyệt bị khóa nội dung; muốn sửa phải tạo phiên bản mới.

Chi tiết luồng Auth, rollback và giới hạn kiểm thử: [USERNAME_AUTH_AND_DEPLOYMENT.md](./USERNAME_AUTH_AND_DEPLOYMENT.md).
