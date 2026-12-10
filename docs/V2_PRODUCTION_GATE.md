# Cổng triển khai K12 V2

**Ngày 10/12/2026. Ba migration K12 V2 Production, merge `main` và deploy Vercel đã hoàn thành theo phê duyệt.** Smoke test tạo hai tài khoản giả bằng Admin đạt; đăng nhập/phân quyền học sinh còn chờ, nên chưa xác nhận V2 ổn định. Chỉ áp dụng cho Supabase project `aefwauddlaywblmnthhg`, Vercel project `lophoctadao/l-p-h-c-t-nh-th-ng-dufb` và repository K12. Không có bước nào dành cho K11. Xem [báo cáo phát hành](./V2_PRODUCTION_RELEASE_REPORT.md) và [báo cáo từng migration](./V2_PRODUCTION_MIGRATION_REPORT.md).

## Bằng chứng migration đã hoàn thành

1. [Workflow Supabase Local của commit `9bc1110`](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48376611950) đã xanh: build, lint, Auth thật, RLS A/B, migration và backup/restore dữ liệu giả. Cần CI của HEAD sau cùng trước merge.
2. Mốc truy vấn chỉ đọc ngày 10/12: PostgreSQL 17.12, `admin_users=1`, `student_surveys=36`, `survey_settings=1`, `is_open=true`, Auth user/identity đều 1; 2/16/4 cột, cả ba bảng bật RLS, 5 policy và 1 trigger V1 khớp `supabase/schema.sql`. Chạy lại `scripts/verify-k12-v1-readonly.sql` ngay trước và sau migration để bắt thay đổi. Không xuất nội dung khảo sát của học sinh.
3. Sau khi đổi mật khẩu database, URI mới đã kết nối đúng K12 qua TLS phía client. Archive mới `k12-pre-v2-20261210T033012Z.dump` (145817 byte), SHA256 `7813A1A7211AA9DF620A6B0A0FE9F2F9528F961BA0BFE3ACBDB1FBB19BCAE888`, đã restore trên PostgreSQL 17 local. Hash dữ liệu V1/Auth và metadata khớp nguồn; 25 FK validate. File chỉ ở `.local-k12/backups/`, bị Git/Vercel ignore và giới hạn ACL NTFS.
4. Ba migration đã dry-run trên bản restore thật rồi được Supabase CLI `3.5.0` áp dụng **từng file** trên đúng K12 Production. Sau mỗi file đã kiểm tra history, hash dữ liệu V1/Auth, bảng/RLS/policy/FK, cấu hình và API khảo sát V1. Kết quả cuối: 5 bảng V2 bật RLS, 17 policy V2, 35 FK hợp lệ, history đúng 3 version; Auth user/identity/Admin/khảo sát/cài đặt vẫn 1/1/1/36/1, khảo sát vẫn mở. Không dùng `db reset` hoặc restore đè Production.
5. GitHub `main` đã fast-forward tới `c012dd5`, CI đúng commit xanh; Vercel Production deployment `dpl_8cvNR1thNpXvhBHZiUGLLovSo2eg` `READY` ở commit đó. Bốn biến môi trường gồm hai biến frontend và hai biến Function server đều chỉ ở Production; `SUPABASE_SECRET_KEY` là loại Secret/sensitive. Không đọc giá trị secret hoặc gắn vào Preview.

## Thứ tự phát hành đã phê duyệt và trạng thái

Các bước 1–3 dưới đây đã hoàn thành ngày 10/12. Bước 4 đã tạo tối đa hai tài khoản giả; các phần kiểm thử cần credential và RLS A/B còn chờ. ID thử nằm trong báo cáo phát hành.

1. Chốt feature HEAD và CI xanh; kiểm tra lại GitHub `main`, Vercel Production deployment, đúng project và các biến môi trường theo scope mà không mở giá trị secret trong log/chat.
2. Đặt `SUPABASE_URL=https://aefwauddlaywblmnthhg.supabase.co` và `SUPABASE_SECRET_KEY` là **secret API key** của đúng project K12 (khác mật khẩu database), chỉ ở scope **Production** của Vercel project; lưu key ở loại Secret và nhập trực tiếp trong Dashboard, không đưa vào chat/Git. Giữ hai biến frontend publishable hiện có. Không gắn secret Production vào Preview.
3. Merge đúng commit được duyệt vào `main`, theo dõi Vercel Hobby deploy và xác nhận `/api/student-accounts`, `/api/student-password` trả JSON đúng mã khi sai phương thức/thiếu JWT. Kiểm tra khảo sát V1 và Admin trước khi tạo user thử.
4. Sau khi có phê duyệt cho dữ liệu thử, dùng Admin và hai học sinh **giả, đánh dấu rõ** để kiểm tra tạo từ khảo sát và thủ công, username/password, đổi lần đầu, cấp lại, khóa/mở, phiên cũ, cô lập A/B, hồ sơ/mục tiêu, và khảo sát V1. Ghi lại kết quả, rồi thu hồi/xóa dữ liệu giả theo quy trình được duyệt.

## Dừng và quay lại

- Nếu xuất hiện sai lệch dữ liệu sau migration, dừng phát hành; không chạy tiếp bất kỳ migration nào hoặc sửa dữ liệu khi chưa đối chiếu bằng chứng và archive.
- Nếu Function/UI lỗi nhưng khảo sát V1 vẫn bình thường, đưa Vercel về deployment V1 đã ghi nhận; tạm dừng tạo tài khoản. Giữ bảng/cột V2 bổ sung, không chạy lệnh DROP để tránh mất dữ liệu.
- Nếu dữ liệu khảo sát khác trước/sau, giữ website V1, kiểm tra từng thay đổi và archive đã thử restore. Không khôi phục đè toàn bộ Production khi có khảo sát mới sau backup; chỉ phục hồi có kiểm soát sau đối chiếu.

## Công cụ local đã chuẩn bị

- Docker Desktop có CLI nhưng daemon/WSL laptop không dùng được. ZIP PostgreSQL 17.12 từ EDB chính thức đã được kiểm tra SHA256 và giải nén riêng các thư mục `bin`, `lib`, `share` vào `.local-k12/tools/` bị ignore. `pg_dump`, `pg_restore` và server portable chạy được trên máy; bài thử restore dữ liệu giả đã đạt (Auth/identity, survey, Admin, FK, RLS, policy, function).
- Đường dẫn dự án chứa ký tự tiếng Việt mà PostgreSQL Windows không xử lý ổn định. Chạy lệnh với ổ ánh xạ ASCII rồi gỡ ánh xạ sau khi xong: `subst K: "D:\lớp học tình thương"`, `& K:\scripts\backup-k12.ps1`, `& K:\scripts\restore-k12-backup-local.ps1 -BackupFile K:\.local-k12\backups\<tên-archive>.dump`, `subst K: /D`. Chỉ chạy restore với archive thật sau khi backup đã xác minh; script tự tạo database local riêng và tắt server khi xong.
- `.local-k12/` và tệp connection string chỉ cấp quyền cho tài khoản Windows Lenovo, Administrators và SYSTEM. URI mới sau khi đổi mật khẩu đã được kiểm tra đúng định dạng, đúng project K12 và TLS phía client. Không in URI hoặc mật khẩu.

## Rủi ro đang mở

- Bước database Production đã hoàn thành; bản backup mới và bằng chứng hash vẫn được giữ local. Không khôi phục đè Production.
- Preview có Vercel Authentication và không có Supabase Preview riêng. Production đã xác minh GET, POST không token và POST tạo tài khoản bằng token Admin; phân quyền hai học sinh giả vẫn cần thử thực tế.
- Khảo sát V1 vẫn mở, 36 bản ghi và hash không đổi; kiểm tra RLS API công khai đạt. Bộ kiểm duyệt quyền từ chối nhập mật khẩu thử vào UI, nên giáo viên phải thao tác credential trực tiếp để hoàn thành phần còn lại.
