# Rà soát bảo mật K12

**Ngày:** 08/12/2026. **Phạm vi:** source local V1/V2. Chưa có kết quả pentest hoặc kiểm thử project Supabase thật.

## Biện pháp đã kiểm tra trong source

- Quyền Admin dựa trên `admin_users` và JWT đã được Vercel Function kiểm tra; route guard frontend không phải ranh giới quyền.
- RLS học sinh chỉ đọc hồ sơ/khảo sát/mục tiêu/tiến độ của mình khi `status='active'`; khóa tài khoản chặn truy vấn mới dù JWT cũ còn hạn. `teacher_notes.internal` không cấp đọc cho học sinh.
- Chỉ server dùng `SUPABASE_SECRET_KEY`. `.env*`, `.local-k12/`, `dist/`, `test-results/`, `learning-resources/` bị ignore. Không ghi mật khẩu plaintext; Admin không được xem mật khẩu hiện tại.
- Migration và Function đã được sửa để không đổi email hồ sơ sau lần chuẩn bị, so khớp email trước khi gửi, và chặn ngày học tương lai. Tỷ lệ tiến độ không cộng ngày trước khi tham gia.
- Xuất CSV Admin đã vô hiệu hóa ô bắt đầu bằng ký tự công thức; React mặc định escape nội dung văn bản nhập.
- GET ẩn danh trên Supabase K12 thật bị từ chối `42501` với `student_surveys` và `admin_users` (truy vấn `limit=0`, không đọc dữ liệu cá nhân). Đây chưa phải kiểm thử RLS V2.

## Vấn đề còn mở

| Mức | Vấn đề | Hướng xử lý trước vận hành rộng |
| --- | --- | --- |
| Cao | Supabase production có Site URL `http://localhost:3000`, không có Redirect URLs; custom SMTP chưa bật, giới hạn 2 email/giờ. Mời V2 sẽ không dùng được redirect đúng domain K12 ở cấu hình này. | Dùng staging tách biệt; chuẩn bị domain chính thức `lophoctinhthuong.vercel.app`, redirect, SMTP, template và giới hạn; chỉ đổi production sau phê duyệt. |
| Cao | Preview `645c9d0` trả HTML cho cả `/api/student-*`; biến môi trường V2 cho Preview chưa có. | Loại `/api/*` khỏi rewrite SPA (đã sửa local), tạo Preview mới và kiểm tra GET API ra JSON 405 trước khi thêm biến staging. |
| Trung bình | Nếu nhập sai email đã chuẩn bị hoặc Auth user tạo xong mà trigger không liên kết, chưa có công cụ khôi phục an toàn; không tự ghép Auth user cũ vì có thể ghép nhầm. | Quy trình Admin kiểm tra email, Auth UID, trạng thái, khảo sát và log; thiết kế RPC sửa có kiểm soát và audit trước khi mời số lượng lớn. |
| Trung bình | Khảo sát V1 cho `anon` INSERT khi mở, chưa giới hạn tần suất theo IP/CAPTCHA server. | Thiết kế endpoint chống spam và thử hồi quy trước đợt nhận khảo sát lớn; không tự đổi trạng thái khảo sát. |
| Trung bình | Xác nhận đồng ý chỉ là thao tác Admin; chưa lưu bằng chứng đồng ý/ủy quyền của người giám hộ. | Chủ dự án chốt kênh thông báo, lưu và rút đồng ý phù hợp trước khi mời học sinh thật. |
| Trung bình | `student-password` đổi Auth password rồi kích hoạt hồ sơ ở hai dịch vụ; khóa xen giữa vẫn chặn dữ liệu qua RLS nhưng có thể đổi password trước khi báo lỗi. | Kiểm thử race trên staging, ghi log không chứa password; chỉ triển khai cơ chế bù khi xác định hành vi Auth thực. |
| Thấp | Bundle JS chính 624,08 kB sau minify. | Tiếp tục phân tách route/dependency và đo tải trên mạng di động. |

## Quy tắc cho V3

Đáp án/lời giải và nội dung nháp phải nằm ở bảng/quyền riêng, không chỉ ẩn nút. Nộp bài cần transaction/idempotency, chấm điểm server, snapshot phiên bản câu hỏi; học sinh không tự sửa điểm, độ thành thạo hoặc phút học. Mọi dữ liệu học sinh cần giới hạn truy cập, thời gian lưu và xuất báo cáo tối thiểu.
