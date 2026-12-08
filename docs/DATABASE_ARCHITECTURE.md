# Kiến trúc dữ liệu K12

**Cập nhật:** 08/12/2026. Đây là mô tả source local, chưa xác nhận schema production thật.

## V1 và V2

| Bảng | Quan hệ/chức năng | Quyền |
| --- | --- | --- |
| `admin_users` | Auth UID Admin; nguồn xác định quyền qua `app_private.is_admin()` | Không cho học sinh đọc danh sách Admin. |
| `survey_settings` | Trạng thái nhận khảo sát V1 | `anon` đọc; Admin cập nhật. |
| `student_surveys` | Câu trả lời khảo sát gốc | `anon` chỉ INSERT khi mở; Admin đọc; học sinh active chỉ đọc khảo sát gắn hồ sơ. |
| `student_profiles` | `survey_id` và `auth_user_id` duy nhất, mã học sinh, email mời, trạng thái | Admin đọc; học sinh active đọc hồ sơ của mình; trạng thái qua RPC Admin. |
| `learning_goals` | Một mục tiêu cho một hồ sơ, 10/15/20 phút | Admin sửa; học sinh active đọc. |
| `learning_sessions` | Buổi học thực tế, chụp mục tiêu tại thời điểm ghi, ngày theo Việt Nam | Admin ghi; học sinh active đọc của mình. Ngày tương lai bị trigger chặn. |
| `topic_progress` | Đánh giá thực tế theo chủ đề | Admin ghi; học sinh active đọc của mình. |
| `teacher_notes` | Nhận xét `internal` hoặc `student` | Admin ghi/đọc; học sinh active chỉ đọc loại `student`. |

Migration V2: [20261130000001_student_management_v2.sql](../supabase/migrations/20261130000001_student_management_v2.sql). Migration thêm bảng, index, trigger, RLS, GRANT/REVOKE và RPC; không sửa hàng khảo sát V1 hoặc trạng thái nhận khảo sát. `app_private.link_invited_student` nối Auth UID theo email đã được Admin chuẩn bị và đồng ý. Email này được cố định sau lần chuẩn bị đầu để tránh gửi sai người khi hai yêu cầu mời đồng thời. Nếu nhập sai email hoặc Auth đã tạo nhưng liên kết hỏng, cần quy trình kiểm tra thủ công trước khi sửa; không tự ghép dựa trên nickname.

`admin_update_student_profile` chỉ cho Admin sửa nickname và họ tên hiển thị. RPC không sửa khảo sát gốc, email mời, Auth UID, trạng thái hay điểm.

## Thiết kế V3 dự kiến, chưa có migration

- `topics`, `subtopics`, `lessons`, `flashcards` và `content_sources`: cây kiến thức, bài học ngắn, nguồn và trạng thái nháp/duyệt/xuất bản.
- `questions` (metadata và nội dung không có đáp án) cùng bảng đáp án/lời giải tách quyền; `quizzes`, `quiz_questions`, `quiz_attempts`, `student_answers` có snapshot phiên bản và chấm điểm server.
- `assignments`, `student_assignments`, `student_mistakes`, `review_queue`, `topic_mastery`: giao bài, ôn sai và tiến bộ có lịch sử.
- Trước khi viết migration, chốt phương thức lưu phiên bản, chính sách RLS cho từng bảng, trạng thái công bố, transaction nộp bài idempotent, chỉ số truy vấn và phương án rollback. Không mở quyền SELECT đáp án cho client trước khi nộp.
