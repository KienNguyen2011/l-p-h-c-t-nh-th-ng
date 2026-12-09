# Rà soát bảo mật K12 V2

**09/12/2026:** Đã rà mã nguồn và kiểm thử PGlite/API; Supabase Auth thật và Function runtime còn chờ workflow local/CI. Không có migration Production.

| Kiểm soát | Cách thực hiện | Bằng chứng/giới hạn |
| --- | --- | --- |
| Secret | Chỉ Function đọc SUPABASE_SECRET_KEY; frontend dùng publishable key; .env và learning-resources bị gitignore | Rà Git trước push; cần kiểm tra Vercel Environment sau deploy |
| Quyền Admin | JWT Supabase và admin_users trước Auth Admin API; RPC quản lý tài khoản chỉ grant service_role | API mock đạt; cần Auth thật |
| Liên kết Auth | Trigger kiểm nonce dùng một lần trong metadata cùng hồ sơ, username, trạng thái và đồng ý trong transaction tạo user; nonce xóa sau liên kết | GoTrue Local đạt trong workflow #3 |
| Cô lập học sinh | RLS dùng Auth UUID, trạng thái active, cờ đổi mật khẩu, session hợp lệ; không cho học sinh tự ghi điểm | PGlite và PostgREST Local đạt với hai học sinh giả |
| Đổi/cấp lại mật khẩu | Mật khẩu tạm ngẫu nhiên, hiện một lần; operation ID ngăn hai thao tác đồng thời; signOut toàn cục và dấu thời gian RLS chặn JWT cũ | API mock/PGlite và GoTrue Local đạt |
| Khảo sát cũ/K11 | Migration bổ sung, không xóa V1; không truy cập K11 | PGlite giữ V1; Production chưa thay đổi |
| Học liệu | PDF gốc và bản nháp có đáp án bị ignore | Commit ddb6a90 từng chứa 10 đáp án A3 trong Git công khai; các câu q1–q10 nghỉ hưu, không dùng làm bài kiểm tra/giao bài |
| V3 đáp án | Bảng `learning_question_keys` có RLS Admin; học sinh chỉ được RPC trả lời giải sau khi nộp bài của mình | PGlite và Supabase Local CI đạt |
| V3 điểm và lỗi sai | RPC chấm trong transaction, nộp lặp trả kết quả cũ; học sinh không có quyền ghi trực tiếp bảng điểm/lỗi | PGlite và Supabase Local CI đạt |
| V3 bản nháp | RLS chỉ cho học sinh thấy học liệu đã xuất bản khi tài khoản active; Admin duyệt thủ công trước khi phát hành | PGlite và Supabase Local CI đạt; cần kiểm thử CMS và xét duyệt toán học từng gói |
| V3 bài tập tự luận | Đề/lời giải tách bảng; nộp bài qua RPC idempotent; giáo viên chấm tay; học sinh không tự sửa điểm | PGlite và Supabase Local CI đạt với hai học sinh giả, kể cả chặn xem chéo và tài khoản bị khóa |

Rủi ro còn lại: tính hợp lệ email kỹ thuật trên GoTrue, chi tiết session trong auth.sessions, Function Vercel và rollback backup thực tế chưa được kiểm chứng tích hợp. Không đưa khóa Production vào Preview. Supabase Auth có giới hạn tần suất đăng nhập theo IP; cần đối chiếu cấu hình K12 trước mở tài khoản thật.

Kế hoạch triển khai an toàn: [USERNAME_AUTH_AND_DEPLOYMENT.md](./USERNAME_AUTH_AND_DEPLOYMENT.md).
