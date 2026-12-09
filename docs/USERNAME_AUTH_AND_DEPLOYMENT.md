# K12 V2: tài khoản học sinh bằng username

**Cập nhật:** 09/12/2026. **Trạng thái:** mã nguồn trên nhánh `feature/student-management-v2`; chưa chạy migration hoặc deploy Production.

## Luồng tài khoản

Admin tiếp tục đăng nhập bằng email và mật khẩu hiện tại. Học sinh dùng username và mật khẩu; giao diện không yêu cầu email thật. Frontend ánh xạ username hợp lệ thành email kỹ thuật `username@students.lophoctinhthuong.vercel.app` chỉ để gọi Supabase Auth. Đây không phải địa chỉ liên lạc. Không gửi thư mời, xác nhận, OTP hoặc email khôi phục cho học sinh. Không bật public signup trên K12.

Admin duyệt khảo sát hoặc tạo hồ sơ thủ công trong Dashboard, xác nhận đã thông báo việc xử lý dữ liệu, rồi chọn username. Function `/api/student-accounts` kiểm tra JWT và bảng `admin_users`, chuẩn bị username và nonce ngẫu nhiên qua RPC chỉ dành cho `service_role`, sinh mật khẩu ngẫu nhiên rồi gọi Auth Admin `createUser` với `email_confirm: true`. Trigger trong transaction tạo Auth user chỉ liên kết khi nonce dùng một lần, mã hồ sơ, username, trạng thái chờ và xác nhận đồng ý cùng khớp. Nonce được xóa khỏi hồ sơ ngay khi liên kết. Metadata chỉ là vật mang nonce lúc tạo; quyền về sau dựa vào Auth UUID và RLS. Lỗi trigger làm giao dịch tạo Auth user thất bại; không phát mật khẩu. Mật khẩu chỉ xuất hiện một lần trong phản hồi Function và state của trang Admin; không lưu vào bảng, localStorage, CSV hoặc log.

Học sinh đăng nhập ở `/student/login`. Sau đăng nhập đầu tiên, RPC `student_access_state()` yêu cầu đổi mật khẩu. RLS không cho đọc hồ sơ, khảo sát, mục tiêu, điểm hoặc nhận xét trước khi đổi. Function `/api/student-password` xác minh JWT, hồ sơ liên kết và mật khẩu hiện tại, khóa thao tác qua RPC, thu hồi refresh token bằng Supabase sign out toàn cục, đổi Auth password, rồi mở quyền học tập. Một phiên mới phải được đăng nhập sau khi đổi. Nếu quên mật khẩu, giáo viên xác minh học sinh theo kênh riêng và chọn **Cấp lại mật khẩu** trên Dashboard; Function khóa RLS trước khi đổi Auth password, thu hồi phiên, bắt buộc đổi lại mật khẩu.

Username chỉ dùng chữ thường ASCII, chữ số hoặc `_`, dài 3–24 ký tự và bắt đầu bằng chữ. Unique index không phân biệt hoa thường. Trigger chặn Auth user học sinh đổi email kỹ thuật. Quyền Admin dựa vào `admin_users`, quyền học sinh dựa vào Auth UUID và RLS; không dựa vào nickname hoặc `user_metadata`.

## Migration và tương thích

Production K12 hiện có schema khảo sát V1. Trình tự dự kiến: `supabase/schema.sql` nếu chưa có V1, `20261130000001_student_management_v2.sql`, `20261208000002_student_username_auth.sql`, rồi `20261209000003_student_link_nonce.sql`. Migration mới là bổ sung, không viết lại file V2 cũ, không xóa khảo sát, Admin hay dữ liệu học tập. Nó thêm username, cờ đổi mật khẩu, dấu thời gian phiên và nonce liên kết; vô hiệu hóa RPC/trigger lời mời bằng email của V2 cũ. Frontend V1 Production không dùng các bảng/hàm V2 nên có thể tiếp tục phục vụ khảo sát trong khi migration V2 được áp dụng, nhưng **chỉ sau phê duyệt và sao lưu**.

RLS chặn hồ sơ chưa active, bắt buộc đổi mật khẩu, thao tác đổi/cấp lại đang diễn ra, phiên không còn trong `auth.sessions` và phiên tạo trước `session_valid_after`. Supabase sign out toàn cục thu hồi refresh token; JWT cũ có thể còn hạn nhưng không được đọc dữ liệu được bảo vệ qua RLS. Cần xác nhận hành vi này bằng Supabase Local trước Production.

## Kiểm thử không phát sinh dịch vụ mới

Máy có Docker CLI/Desktop nhưng chưa có Docker daemon; Supabase CLI và Vercel CLI chưa cài. PGlite, API mock, Playwright và build/lint đã chạy. Workflow `.github/workflows/k12-local-integration.yml` tạo một Supabase Local dùng dữ liệu giả trên GitHub runner, không kết nối K12/K11 cloud. Nó chạy khi push nhánh feature và kiểm tra tạo tài khoản, đăng nhập, đổi/cấp lại mật khẩu, Auth Admin cũ, RLS giữa hai học sinh, chặn sửa điểm và giữ khảo sát V1. Kết quả thực tế phải đọc từ Actions sau push. Function được gọi trực tiếp trong kiểm thử tích hợp; runtime `vercel dev`/Vercel Preview vẫn là một cổng kiểm tra riêng.

Không cấu hình `SUPABASE_SECRET_KEY` Production trong Vercel Preview để kiểm thử. `K12_ALLOW_LOCAL_SUPABASE=1` chỉ dùng khi URL là `http://localhost:54321` hoặc `http://127.0.0.1:54321`; Production Function chỉ chấp nhận đúng host Supabase K12. Secret chỉ đặt cho Function server, không dùng tiền tố `VITE_`. Frontend chỉ nhận publishable key.

## Cổng triển khai Production sau phê duyệt riêng

1. Ghi nhận trạng thái V1: URL, commit đang phục vụ, cấu hình biến môi trường, số hàng khảo sát/hồ sơ và lịch sử migration. Tạo bản sao lưu PostgreSQL bằng công cụ Supabase/pg_dump và **kiểm tra khôi phục trên môi trường local**; không dựa duy nhất vào cơ chế backup của gói Free.
2. Kiểm tra workflow Supabase Local xanh và các phép thử âm tính: username trùng, mật khẩu sai, đổi lần đầu, reset, khóa/mở, cô lập A/B, chặn tự sửa điểm/quyền Admin. Kiểm tra Function bằng `vercel dev` nếu máy chạy được; Preview chỉ có publishable key hoặc môi trường tách biệt, không dùng secret Production.
3. Rà migration SQL/dry-run và đối chiếu schema Production, chạy V2 rồi migration username trong cửa sổ bảo trì ngắn **sau khi chủ dự án phê duyệt**. Không chạy `db reset --remote`. Đối chiếu số hàng khảo sát và trạng thái mở/đóng ngay sau migration. Không tạo học sinh thật lúc này.
4. Triển khai frontend/Functions Production **sau phê duyệt deploy riêng**. Cấu hình `SUPABASE_URL`, `SUPABASE_SECRET_KEY` ở Function Production; `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` ở frontend. Giữ signup công khai tắt. Dùng Admin và hai tài khoản học sinh **giả** được chủ dự án cho phép để smoke test rồi xóa/thu hồi theo quy trình đã ghi; kiểm tra dữ liệu khảo sát cũ và route `/api/*`.
5. Nếu Function/UI lỗi, rollback Vercel về commit V1 trước đó. Giữ các bảng/cột V2 bổ sung và tạm ngừng tạo tài khoản; **không xóa bảng hoặc đảo migration bằng lệnh DROP** khi chưa có backup và bản kiểm tra khôi phục. Nếu migration gây lỗi khảo sát, tạm dừng deploy và khôi phục từ backup theo kế hoạch đã thử, phối hợp với chủ dự án. K11 không nằm trong bất kỳ bước nào.

Rủi ro còn lại trước Production: chưa có kết quả Auth thực/Supabase Local; tương thích domain email kỹ thuật và trigger `auth.users` chưa xác nhận trên GoTrue thật; `vercel dev` và Function Preview chưa chạy end to end; chưa có bằng chứng backup/restore Production; giới hạn tần suất đăng nhập của K12 chưa được đối chiếu trên Dashboard. Các cổng này phải được xác nhận hoặc được chủ dự án chấp nhận rủi ro trước khi triển khai.
