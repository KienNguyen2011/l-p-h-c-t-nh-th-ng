# Trạng thái dự án K12

**10/12/2026.** K12 V2 đã merge fast-forward vào `main` tại `c012dd5` và Vercel Production đã `READY`. Ba migration V2 đã áp dụng từ trước; 36 khảo sát V1 và Admin được giữ nguyên. Admin đã tạo hai tài khoản giả qua Function Production; đăng nhập và phân quyền học sinh vẫn cần kiểm thử, nên chưa kết luận V2 ổn định. K11 không bị tác động. Xem [báo cáo phát hành](./V2_PRODUCTION_RELEASE_REPORT.md) và [báo cáo migration](./V2_PRODUCTION_MIGRATION_REPORT.md).

## Đã làm

- Chuyển Admin V2 và Student App sang username; giữ đăng nhập email Admin.
- Thêm Function tạo/cấp lại tài khoản, đổi mật khẩu, migration Auth UUID/RLS và kiểm thử PGlite/API/UI.
- Đã kiểm kê 13 PDF trong learning-resources và ToanMath; tệp gốc bị gitignore. Bản đồ chuyên đề ở [CURRICULUM.md](./CURRICULUM.md).
- Đã soạn gói A3 nguyên bản gồm bài giảng, 6 flashcard, 10 câu hỏi, 4 bài tập/lời giải và lộ trình 10/15/20 phút; kiểm chứng độc lập bằng script. Vì đáp án của commit ddb6a90 đã hiện trong Git công khai, các câu q1–q10 chỉ còn là bản mẫu, không dùng làm bài giao thật. Bản nháp có đáp án được giữ local ngoài Git.
- Đã soạn thêm gói A1 nguyên bản về lập phương trình: 1 bài giảng, 6 flashcard, 8 câu trắc nghiệm, 3 bài tập có lời giải và lộ trình 10/15/20 phút. Kiểm tra toán học độc lập đã đạt; nội dung vẫn là draft local, chờ giáo viên duyệt.
- Thêm workflow Supabase Local trên GitHub Actions với dữ liệu giả để bù việc Docker daemon laptop chưa hoạt động.
- [Workflow #21](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48369505035) trên commit `83a4d61` đã đạt toàn bộ: build/lint, migration, Auth/Function/RLS thật, dump và restore vào database giả riêng, rồi đối chiếu hash dữ liệu, cột, FK, RLS, policy, function và trigger. Archive giữ ownership/GRANT gốc; chỉ bỏ qua chúng ở đích restore thử.
- Sửa import ESM của Function V2 sau khi thấy lỗi 500 trong log Vercel. Preview commit `4dfaee1` đã trả JSON 405 ở cả hai route API. Thêm `.vercelignore` để CLI không upload PDF, bản nháp, file môi trường hoặc dữ liệu local.
- Sửa runner Playwright trên Windows: 12/12 bài UI đạt với exit code 0; trường hợp lỗi đã trả exit code 1. Thêm kiểm thử dump/restore dữ liệu giả vào database riêng trên GitHub Actions và script backup Production chỉ đọc.
- Truy vấn chỉ đọc Production K12 ngày 10/12 xác nhận PostgreSQL 17.12, `admin_users=1`, `student_surveys=36`, `survey_settings=1` và khảo sát đang mở; `auth.users=1`, `auth.identities=1`. Cột, 5 RLS policy và trigger V1 khớp `supabase/schema.sql`.
- Đã sao lưu K12 thật vào archive `k12-pre-v2-20261209T182134Z.dump` (SHA256 `832F5C42BBC60B38E2DC03EEF6A0041510736AED0693A70BEB436751C60F7B79`) trong thư mục local bị Git/Vercel ignore, giới hạn ACL. Restore sang PostgreSQL 17 local thành công; hash năm bảng dữ liệu V1/Auth và metadata cột, constraint, RLS, policy, function, trigger đều khớp. Ba migration V2 chạy thử trên bản restore, có năm bảng RLS và 17 policy; hash dữ liệu V1/Auth không đổi. Đã xóa cụm database thử, giữ archive.
- Sau khi đổi mật khẩu database, đã xác minh URI mới đúng K12 qua TLS phía client. Archive mới `k12-pre-v2-20261210T033012Z.dump` (SHA256 `7813A1A7211AA9DF620A6B0A0FE9F2F9528F961BA0BFE3ACBDB1FBB19BCAE888`) đã restore khớp toàn bộ fingerprint nguồn và dry-run ba migration thành công. [CI commit `9bc1110`](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48376611950) xanh.
- Đã áp dụng lần lượt ba migration V2 K12 Production bằng Supabase CLI `3.5.0`, có đúng ba bản ghi history. Sau từng file, hash dữ liệu V1/Auth không đổi; API cấu hình khảo sát V1 vẫn hoạt động. Kết quả cuối: 5 bảng V2 bật RLS, 17 policy V2, 35 FK validate, username và nonce/trigger hiện diện; Auth user/identity/Admin/khảo sát/cài đặt vẫn 1/1/1/36/1 và khảo sát vẫn mở. Không reset hoặc restore đè Production.

## Còn cần xác nhận

- `main=c012dd5`; [CI](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48485845686) xanh. Production deployment `dpl_8cvNR1thNpXvhBHZiUGLLovSo2eg` `READY`; route V2 và hai Function đã qua smoke không token. Admin đã tạo `TEST_K12_V2_A/B` qua POST thật; hồ sơ/nhận xét/mục tiêu có ID trong [báo cáo phát hành](./V2_PRODUCTION_RELEASE_REPORT.md). Khảo sát vẫn mở, 36 bản ghi và một Admin không đổi; Auth tăng từ 1 lên 3 đúng hai tài khoản giả. Cần kiểm thử mật khẩu, khóa/mở và RLS A/B.

- Workflow [Supabase Local #3](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48241816543) trên commit `28908c4` đã đạt: migration thật, GoTrue Auth, Function, đổi/cấp lại mật khẩu, RLS A/B và giữ khảo sát V1. Bản vá nonce đã giải quyết lỗi workflow #1 và #2.
- Preview feature có Vercel Authentication; POST trên Preview chưa qua lớp này. Production đã phục vụ V2 và POST tạo tài khoản bằng token Admin đạt; đăng nhập/đổi mật khẩu của hai tài khoản giả còn chờ thao tác credential trực tiếp. Học liệu vẫn là draft.
- Học liệu draft cần giáo viên kiểm duyệt trước khi xuất bản.

Xem [kiến trúc/triển khai](./USERNAME_AUTH_AND_DEPLOYMENT.md), [kiểm thử](./TEST_REPORT.md), [bảo mật](./SECURITY_REVIEW.md) và [nguồn học liệu](./CONTENT_SOURCES.md).
