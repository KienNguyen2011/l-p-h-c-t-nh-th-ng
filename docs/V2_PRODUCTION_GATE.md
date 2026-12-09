# Cổng triển khai K12 V2

**Ngày 10/12/2026. Chưa được phê duyệt thay đổi Production.** Chỉ áp dụng cho Supabase project `aefwauddlaywblmnthhg`, Vercel project `lophoctadao/l-p-h-c-t-nh-th-ng-dufb` và repository K12. Không có bước nào dành cho K11.

## Bằng chứng cần đủ trước một lần xin duyệt

1. [Workflow Supabase Local #21](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48369505035) của commit `83a4d61` đã xanh: build, lint, migration V1 rồi V2 theo thứ tự, Auth thật, RLS A/B, khảo sát V1, dump và restore dữ liệu giả vào database riêng, đối chiếu hash dữ liệu và metadata. Khi chốt HEAD mới cần workflow của chính HEAD đó xanh lại.
2. Mốc truy vấn chỉ đọc ngày 10/12: PostgreSQL 17.12, `admin_users=1`, `student_surveys=36`, `survey_settings=1`, `is_open=true`, Auth user/identity đều 1; 2/16/4 cột, cả ba bảng bật RLS, 5 policy và 1 trigger V1 khớp `supabase/schema.sql`. Chạy lại `scripts/verify-k12-v1-readonly.sql` ngay trước và sau migration để bắt thay đổi. Không xuất nội dung khảo sát của học sinh.
3. Ngày 10/12, `scripts/backup-k12.ps1` đã tạo archive thật `k12-pre-v2-20261209T182134Z.dump` (145817 byte), SHA256 `832F5C42BBC60B38E2DC03EEF6A0041510736AED0693A70BEB436751C60F7B79`. File nằm trong `.local-k12/backups/`, bị Git/Vercel ignore và giới hạn ACL NTFS; archive giữ ownership/GRANT gốc. Đã khôi phục trên PostgreSQL 17 local riêng, đối chiếu hash từng bảng V1/Auth và hash metadata cột, constraint, RLS, policy, function, trigger: tất cả khớp. Số hàng Auth user/identity/Admin/khảo sát/cài đặt lần lượt 1/1/1/36/1; 25 FK được validate. Bằng chứng chỉ có hash và số lượng trong `.local-k12/verification/`. Không upload archive lên GitHub/Vercel.
4. Ba migration V2 đã chạy thử theo đúng thứ tự **chỉ trên bản restore local**. Có đủ năm bảng V2 bật RLS, 17 policy, cột username và hai function kiểm tra; toàn bộ hash dữ liệu V1/Auth vẫn nguyên. Cụm database thử đã dừng và xóa; archive thật vẫn được giữ.
5. Xác nhận lại Production Vercel vẫn ở commit V1 `eac8d69` ngay trước thao tác; Preview V2 trả JSON ở cả hai Function. Production hiện thiếu `SUPABASE_URL` và `SUPABASE_SECRET_KEY`; giá trị server chỉ được nhập ở scope Production sau phê duyệt. Không gắn secret Production vào Preview.

## Thứ tự thao tác sau phê duyệt

1. Chốt commit V2 và backup checksum; ghi row count/status khảo sát ngay trước migration. Nếu số liệu khác bất thường, dừng.
2. Áp dụng đúng ba migration `20261130000001`, `20261208000002`, `20261209000003` vào **K12** theo thứ tự bằng Supabase CLI/SQL Editor; không chạy `supabase/schema.sql` hoặc `db reset` lên Production. Kiểm tra bảng/hàm/RLS mới và xác nhận số khảo sát, Admin, trạng thái mở khảo sát không đổi.
3. Đặt hai biến Function `SUPABASE_URL` và `SUPABASE_SECRET_KEY` ở scope **Production** của đúng Vercel project. Giữ hai biến frontend publishable hiện có. Không ghi giá trị vào Git, log hoặc chat.
4. Merge V2 vào `main` và để Vercel deploy Production của đúng commit đã duyệt. Xác nhận `/api/student-accounts` và `/api/student-password` trả JSON đúng mã khi gọi sai phương thức hoặc thiếu JWT; không tạo user thật ở bước này.
5. Sau khi có phê duyệt cho dữ liệu thử, dùng Admin và hai học sinh **giả, đánh dấu rõ** để kiểm tra tạo từ khảo sát và thủ công, username/password, đổi lần đầu, cấp lại, khóa/mở, phiên cũ, cô lập A/B, hồ sơ/mục tiêu, và khảo sát V1. Ghi lại kết quả, rồi thu hồi/xóa dữ liệu giả theo quy trình được duyệt.

## Dừng và quay lại

- Nếu migration báo lỗi, dừng trước deploy. Mỗi migration có `BEGIN`/`COMMIT`; kiểm tra trạng thái thực và không chạy tiếp khi một file thất bại.
- Nếu Function/UI lỗi nhưng khảo sát V1 vẫn bình thường, đưa Vercel về deployment V1 đã ghi nhận; tạm dừng tạo tài khoản. Giữ bảng/cột V2 bổ sung, không chạy lệnh DROP để tránh mất dữ liệu.
- Nếu dữ liệu khảo sát khác trước/sau, giữ website V1, kiểm tra từng thay đổi và archive đã thử restore. Không khôi phục đè toàn bộ Production khi có khảo sát mới sau backup; chỉ phục hồi có kiểm soát sau đối chiếu.

## Công cụ local đã chuẩn bị

- Docker Desktop có CLI nhưng daemon/WSL laptop không dùng được. ZIP PostgreSQL 17.12 từ EDB chính thức đã được kiểm tra SHA256 và giải nén riêng các thư mục `bin`, `lib`, `share` vào `.local-k12/tools/` bị ignore. `pg_dump`, `pg_restore` và server portable chạy được trên máy; bài thử restore dữ liệu giả đã đạt (Auth/identity, survey, Admin, FK, RLS, policy, function).
- Đường dẫn dự án chứa ký tự tiếng Việt mà PostgreSQL Windows không xử lý ổn định. Chạy lệnh với ổ ánh xạ ASCII rồi gỡ ánh xạ sau khi xong: `subst K: "D:\lớp học tình thương"`, `& K:\scripts\backup-k12.ps1`, `& K:\scripts\restore-k12-backup-local.ps1 -BackupFile K:\.local-k12\backups\<tên-archive>.dump`, `subst K: /D`. Chỉ chạy restore với archive thật sau khi backup đã xác minh; script tự tạo database local riêng và tắt server khi xong.
- `.local-k12/` và tệp connection string chỉ cấp quyền cho tài khoản Windows Lenovo, Administrators và SYSTEM. URI đã được kiểm tra đúng định dạng, đúng project K12 và kết nối PostgreSQL qua SSL ở chế độ chỉ đọc. Không in URI hoặc mật khẩu.

## Rủi ro đang mở

- Backup và restore dữ liệu thật đã qua cổng kiểm chứng. Vẫn cần chụp mốc số hàng mới và kiểm tra checksum archive ngay trước migration vì khảo sát có thể thay đổi sau bản sao lưu ngày 10/12.
- Preview có Vercel Authentication và không có Supabase Preview riêng; POST end to end trên cloud chưa được thử. Supabase Local dùng Auth thật và dữ liệu giả bù một phần, nhưng không thay thế kiểm tra sau deploy.
- Số hàng Production có thể thay đổi khi học sinh gửi khảo sát mới; mốc 10/12 phải được đo lại ngay trước migration và so với số liệu sau migration.
