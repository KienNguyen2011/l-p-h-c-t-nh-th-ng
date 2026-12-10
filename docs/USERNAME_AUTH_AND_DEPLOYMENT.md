# K12 V2: tài khoản học sinh bằng username

**Cập nhật:** 10/12/2026. **Trạng thái:** ba migration V2 đã áp dụng trên Supabase K12 Production; `main=c012dd5` và Vercel Production V2 đã `READY`. Admin đã tạo hai tài khoản giả qua Function; kiểm thử đăng nhập/phân quyền còn chờ. Xem [báo cáo phát hành](./V2_PRODUCTION_RELEASE_REPORT.md) và [báo cáo migration](./V2_PRODUCTION_MIGRATION_REPORT.md).

## Xác minh môi trường thực ngày 09/12

- Trước migration, Supabase Dashboard xác nhận project `aefwauddlaywblmnthhg` là **lớp học tình thương**, nhánh `main PRODUCTION`, gói Free. PostgreSQL 17.12 có `admin_users=1`, `student_surveys=36`, `survey_settings=1` với `is_open=true`; Auth có 1 user và 1 identity, năm policy V1. Migration history ban đầu trống. Sau migration, history có đúng ba version, số hàng và hash dữ liệu V1/Auth không đổi; năm policy V1 cũ vẫn nguyên và policy thứ sáu cho học sinh đọc khảo sát của mình được thêm như thiết kế.
- Vercel project `lophoctadao/l-p-h-c-t-nh-th-ng-dufb` trên Hobby đã phục vụ Production V2 từ `main` commit `c012dd5`. Bốn biến `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY` chỉ ở Production; secret server là loại nhạy cảm. Không mở giá trị secret.
- Preview V2 commit `4dfaee1` đã chạy được `/api/student-accounts` và `/api/student-password`: GET trả JSON `{"code":"method_not_allowed"}`. Preview trước đó trả `500 FUNCTION_INVOCATION_FAILED` do import ESM thiếu đuôi `.js`; bản vá đã xử lý. Preview có Vercel Authentication nên POST từ Terminal không có phiên trả 401 ở lớp bảo vệ; chưa kiểm thử POST trong runtime Vercel.
- Docker CLI/Desktop có nhưng engine laptop không phản hồi. PostgreSQL 17 portable đã dùng để `pg_dump` K12 thật. Sau khi đổi mật khẩu, URI mới đã xác minh đúng project và TLS phía client; archive mới `k12-pre-v2-20261210T033012Z.dump` có SHA256 `7813A1A7211AA9DF620A6B0A0FE9F2F9528F961BA0BFE3ACBDB1FBB19BCAE888`. Archive giữ ownership/GRANT gốc, nằm trong `.local-k12/backups/` bị Git/Vercel ignore và giới hạn ACL. Restore local khớp nguồn, ba migration dry-run thành công và không thay đổi dữ liệu V1/Auth. Cụm thử đã xóa, archive vẫn giữ. Bản sao lưu PostgreSQL này không bao gồm dịch vụ Supabase quản lý khác như Storage.

## Luồng tài khoản

Admin tiếp tục đăng nhập bằng email và mật khẩu hiện tại. Học sinh dùng username và mật khẩu; giao diện không yêu cầu email thật. Frontend ánh xạ username hợp lệ thành email kỹ thuật `username@students.lophoctinhthuong.vercel.app` chỉ để gọi Supabase Auth. Đây không phải địa chỉ liên lạc. Không gửi thư mời, xác nhận, OTP hoặc email khôi phục cho học sinh. Không bật public signup trên K12.

Admin duyệt khảo sát hoặc tạo hồ sơ thủ công trong Dashboard, xác nhận đã thông báo việc xử lý dữ liệu, rồi chọn username. Function `/api/student-accounts` kiểm tra JWT và bảng `admin_users`, chuẩn bị username và nonce ngẫu nhiên qua RPC chỉ dành cho `service_role`, sinh mật khẩu ngẫu nhiên rồi gọi Auth Admin `createUser` với `email_confirm: true`. Trigger trong transaction tạo Auth user chỉ liên kết khi nonce dùng một lần, mã hồ sơ, username, trạng thái chờ và xác nhận đồng ý cùng khớp. Nonce được xóa khỏi hồ sơ ngay khi liên kết. Metadata chỉ là vật mang nonce lúc tạo; quyền về sau dựa vào Auth UUID và RLS. Lỗi trigger làm giao dịch tạo Auth user thất bại; không phát mật khẩu. Mật khẩu chỉ xuất hiện một lần trong phản hồi Function và state của trang Admin; không lưu vào bảng, localStorage, CSV hoặc log.

Học sinh đăng nhập ở `/student/login`. Sau đăng nhập đầu tiên, RPC `student_access_state()` yêu cầu đổi mật khẩu. RLS không cho đọc hồ sơ, khảo sát, mục tiêu, điểm hoặc nhận xét trước khi đổi. Function `/api/student-password` xác minh JWT, hồ sơ liên kết và mật khẩu hiện tại, khóa thao tác qua RPC, thu hồi refresh token bằng Supabase sign out toàn cục, đổi Auth password, rồi mở quyền học tập. Một phiên mới phải được đăng nhập sau khi đổi. Nếu quên mật khẩu, giáo viên xác minh học sinh theo kênh riêng và chọn **Cấp lại mật khẩu** trên Dashboard; Function khóa RLS trước khi đổi Auth password, thu hồi phiên, bắt buộc đổi lại mật khẩu.

Username chỉ dùng chữ thường ASCII, chữ số hoặc `_`, dài 3–24 ký tự và bắt đầu bằng chữ. Unique index không phân biệt hoa thường. Trigger chặn Auth user học sinh đổi email kỹ thuật. Quyền Admin dựa vào `admin_users`, quyền học sinh dựa vào Auth UUID và RLS; không dựa vào nickname hoặc `user_metadata`.

## Migration và tương thích

Production K12 đã áp dụng lần lượt `20261130000001_student_management_v2.sql`, `20261208000002_student_username_auth.sql`, rồi `20261209000003_student_link_nonce.sql` bằng Supabase CLI sau phê duyệt và backup/restore. Không chạy lại `supabase/schema.sql`, không reset database, không xóa khảo sát hay Admin. V2 thêm username, cờ đổi mật khẩu, dấu thời gian phiên và nonce liên kết; vô hiệu hóa RPC/trigger lời mời bằng email của V2 cũ. Frontend V1 vẫn phục vụ khảo sát qua API công khai sau cả ba bước.

RLS chặn hồ sơ chưa active, bắt buộc đổi mật khẩu, thao tác đổi/cấp lại đang diễn ra, phiên không còn trong `auth.sessions` và phiên tạo trước `session_valid_after`. Supabase sign out toàn cục thu hồi refresh token; JWT cũ có thể còn hạn nhưng không được đọc dữ liệu được bảo vệ qua RLS. Hành vi này đã được kiểm tra bằng Supabase Local trong workflow #3.

## Kiểm thử không phát sinh dịch vụ mới

Máy có Docker CLI/Desktop nhưng chưa có Docker daemon; Supabase CLI `3.5.0` được chạy qua `npx`, không cài vào repository. PGlite, API mock, Playwright và build/lint đã chạy. Workflow `.github/workflows/k12-local-integration.yml` tạo một Supabase Local dùng dữ liệu giả trên GitHub runner, không kết nối K12/K11 cloud. [Run của commit `9bc1110`](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48376611950) đạt Auth, Function, RLS A/B và backup/restore giả. Function được gọi trực tiếp trong kiểm thử tích hợp; runtime `vercel dev`/Vercel Preview vẫn là một cổng kiểm tra riêng.

Không cấu hình `SUPABASE_SECRET_KEY` Production trong Vercel Preview để kiểm thử. `K12_ALLOW_LOCAL_SUPABASE=1` chỉ dùng khi URL là `http://localhost:54321` hoặc `http://127.0.0.1:54321`; Production Function chỉ chấp nhận đúng host Supabase K12. Secret chỉ đặt cho Function server, không dùng tiền tố `VITE_`. Frontend chỉ nhận publishable key.

## Cổng phát hành Vercel sau phê duyệt riêng

1. Cổng database đã hoàn thành: backup sau đổi mật khẩu, restore local, CI `9bc1110`, ba migration trong history và hash dữ liệu V1/Auth giữ nguyên. Giữ archive trong `.local-k12/`.
2. Chốt feature HEAD và CI xanh; kiểm tra lại URL, commit Vercel Production đang phục vụ, cùng tên và scope của bốn biến môi trường K12. Preview chỉ có publishable key hoặc môi trường tách biệt; không dùng secret Production ở Preview.
3. Triển khai frontend/Functions Production **sau phê duyệt merge/deploy riêng**. Cấu hình `SUPABASE_URL`, `SUPABASE_SECRET_KEY` ở Function Production; `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` ở frontend. Giữ signup công khai tắt. Kiểm tra khảo sát V1, Admin và route `/api/*` trước khi tạo tài khoản giả.
4. Sau khi được phép dùng dữ liệu thử, tạo hai tài khoản học sinh **giả** bằng Admin để smoke test đăng nhập, đổi/cấp lại mật khẩu, khóa/mở, cô lập A/B và không tự sửa điểm/xem đáp án sớm. Ghi lại kết quả rồi thu hồi dữ liệu thử theo quy trình được duyệt.
5. Nếu Function/UI lỗi, rollback Vercel về commit V1 trước đó. Giữ các bảng/cột V2 bổ sung và tạm ngừng tạo tài khoản; **không xóa bảng hoặc đảo migration bằng lệnh DROP**. Không restore đè Production khi có khảo sát mới. K11 không nằm trong bất kỳ bước nào.

Rủi ro còn lại **sau Vercel deploy**: Preview không có Supabase tách biệt; POST tạo tài khoản bằng token Admin đạt nhưng đăng nhập, đổi/cấp lại mật khẩu và cô lập RLS A/B chưa được xác minh trên Production. Bộ kiểm duyệt quyền từ chối nhập credential thử qua UI; giáo viên cần thao tác trực tiếp. Chưa đối chiếu giới hạn tần suất đăng nhập. Không cấu hình secret Production cho Preview để bỏ qua các cổng này.
