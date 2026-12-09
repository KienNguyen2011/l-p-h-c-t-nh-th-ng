# Kiến trúc dữ liệu K12

Schema khảo sát V1 nằm trong supabase/schema.sql. Migration 20261130000001_student_management_v2.sql thêm hồ sơ, mục tiêu, buổi học, tiến độ chủ đề và nhận xét. Migration 20261208000002_student_username_auth.sql bổ sung username, cờ đổi mật khẩu, dấu thời gian phiên. Migration 20261209000003_student_link_nonce.sql bổ sung nonce một lần để trigger liên kết Auth tương thích GoTrue Local. Không sửa lịch sử migration cũ hoặc xóa khảo sát.

admin_users dùng Auth UUID để nhận diện Admin. student_profiles có survey_id và auth_user_id duy nhất; username có unique index không phân biệt hoa thường. Học sinh chỉ đọc dòng gắn Auth UUID của mình khi active, đã đổi mật khẩu và phiên hợp lệ. Học sinh không tự ghi buổi học, điểm hoặc nhận xét; giáo viên ghi qua quyền Admin. Khảo sát gốc không bị sửa khi đặt mục tiêu mới.

Chi tiết luồng Auth, rollback và giới hạn kiểm thử: [USERNAME_AUTH_AND_DEPLOYMENT.md](./USERNAME_AUTH_AND_DEPLOYMENT.md).
