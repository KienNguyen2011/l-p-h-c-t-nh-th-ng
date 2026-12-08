# Hướng dẫn phát hành K12 V2.0

**Trạng thái:** bản kế hoạch để rà soát; **chưa được phê duyệt hoặc thực hiện trên production**. Chỉ áp dụng cho repository K12 và Supabase host `aefwauddlaywblmnthhg.supabase.co` sau khi đối chiếu Dashboard. Không tác động K11.

## Đối tượng bị ảnh hưởng

- Supabase K12: thêm `student_profiles`, `learning_goals`, `learning_sessions`, `topic_progress`, `teacher_notes`, trigger/RPC/policy V2. Bảng khảo sát V1 giữ nguyên dữ liệu và trạng thái nhận.
- Vercel K12: giao diện `/admin/students*`, `/student/*`, hai Function `/api/student-invitations`, `/api/student-password`, biến môi trường server. Địa chỉ domain chính thức **chưa xác minh**, không suy đoán từ tên project.
- Người dùng: Admin và học sinh được mời; không gửi thư cho học sinh thật khi thử nghiệm.

## Trước khi xin phê duyệt production

1. Xác nhận Git remote/branch, quét `git status` và diff không có `.env`, secret, PDF, dữ liệu cá nhân; push feature branch K12. Không force push.
2. Xác nhận domain K12 trong Vercel, Supabase project ID, Site URL, redirect URL `/student/set-password`, Email provider, signup off, SMTP/template/rate limit. Secret chỉ nhập trong Vercel server environment, không qua chat, frontend, log hoặc Git.
3. Sao lưu schema và dữ liệu `student_surveys`, `survey_settings`, `admin_users` cùng Auth theo khả năng project; lưu ngoài repo. Kiểm tra khôi phục trên môi trường thử. Ghi ID/timestamp bản sao và người thực hiện.
4. Tạo Supabase staging **không dùng dữ liệu học sinh production**. Chạy V1 schema rồi migration V2, tạo Admin và ba học sinh giả, một pending, một suspended; kiểm tra RLS, email, lỗi gửi, reset, Function Preview và route refresh.
5. Ghi bằng chứng, lỗi còn mở và phương án rollback trong [TEST_REPORT.md](./TEST_REPORT.md), [SECURITY_REVIEW.md](./SECURITY_REVIEW.md). Nếu chưa đạt, không chuyển production.

## Sau khi chủ dự án phê duyệt riêng

1. Chốt thời điểm triển khai, xác nhận backup mới và trạng thái khảo sát K12. Chạy migration V2 **một lần** trên đúng K12 theo transaction; đối chiếu bảng, policy và khảo sát sau chạy.
2. Cấu hình `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `STUDENT_SITE_URL` đúng môi trường. Secret không có tiền tố `VITE_`. Kiểm tra redirect chính xác trước khi gửi email.
3. Merge/deploy Vercel theo quy trình đã duyệt, rồi smoke test `/`, `/admin`, `/admin/students`, `/student/login`, refresh route và Function; theo dõi log không chứa dữ liệu cá nhân/secret.
4. Chỉ dùng tài khoản thử riêng đã được chấp thuận. Không tự xóa dữ liệu thử; lập danh sách ID và xin phê duyệt trước khi dọn.

## Khôi phục

- Migration lỗi trước `COMMIT`: transaction rollback; dừng triển khai, phân tích lỗi rồi thử lại trên staging.
- UI/Function lỗi sau deploy: rollback Vercel về deployment V1; ngừng mời mới. Giữ bảng V2 để không mất dữ liệu.
- Sai cấu hình redirect/SMTP: dừng gửi thư, sửa cấu hình sau khi kiểm tra URL; không dùng đường dẫn chứa token để thử trên domain không xác minh.
- Lỗi dữ liệu sau migration: khôi phục **có chọn lọc** từ backup theo ID và thời điểm, đối chiếu Auth và khảo sát. Không reset database, không `DROP CASCADE`, không xóa Auth hàng loạt.

Việc còn cần chủ dự án duyệt là **migration và phát hành production V2** sau khi có kết quả staging và bản sao có thể khôi phục; tài liệu này chưa thay thế lần phê duyệt đó.
