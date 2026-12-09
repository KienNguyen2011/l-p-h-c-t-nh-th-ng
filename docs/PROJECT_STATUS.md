# Trạng thái dự án K12

**10/12/2026.** Nhánh làm việc: feature/student-management-v2. Production vẫn ở V1 khảo sát từ `main` commit `eac8d69`; K11 không bị tác động. Chưa chạy migration, merge main hoặc deploy Production.

## Đã làm

- Chuyển Admin V2 và Student App sang username; giữ đăng nhập email Admin.
- Thêm Function tạo/cấp lại tài khoản, đổi mật khẩu, migration Auth UUID/RLS và kiểm thử PGlite/API/UI.
- Đã kiểm kê 13 PDF trong learning-resources và ToanMath; tệp gốc bị gitignore. Bản đồ chuyên đề ở [CURRICULUM.md](./CURRICULUM.md).
- Đã soạn gói A3 nguyên bản gồm bài giảng, 6 flashcard, 10 câu hỏi, 4 bài tập/lời giải và lộ trình 10/15/20 phút; kiểm chứng độc lập bằng script. Vì đáp án của commit ddb6a90 đã hiện trong Git công khai, các câu q1–q10 chỉ còn là bản mẫu, không dùng làm bài giao thật. Bản nháp có đáp án được giữ local ngoài Git.
- Đã soạn thêm gói A1 nguyên bản về lập phương trình: 1 bài giảng, 6 flashcard, 8 câu trắc nghiệm, 3 bài tập có lời giải và lộ trình 10/15/20 phút. Kiểm tra toán học độc lập đã đạt; nội dung vẫn là draft local, chờ giáo viên duyệt.
- Thêm workflow Supabase Local trên GitHub Actions với dữ liệu giả để bù việc Docker daemon laptop chưa hoạt động.
- [Workflow #21](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48369505035) trên commit `83a4d61` đã đạt toàn bộ: build/lint, migration, Auth/Function/RLS thật, dump và restore vào database giả riêng, rồi đối chiếu hash dữ liệu, cột, FK, RLS, policy, function và trigger. Archive giữ ownership/GRANT gốc; chỉ bỏ qua chúng ở đích restore thử.
- Sửa import ESM của Function V2 sau khi thấy lỗi 500 trong log Vercel. Preview commit `4dfaee1` đã trả JSON 405 ở cả hai route API. Thêm `.vercelignore` để CLI không upload PDF, bản nháp, file môi trường hoặc dữ liệu local.
- Sửa runner Playwright trên Windows: 12/12 bài UI đạt với exit code 0; trường hợp lỗi đã trả exit code 1. Thêm kiểm thử dump/restore dữ liệu giả vào database riêng trên GitHub Actions và script backup Production chỉ đọc, chưa chạy.
- Truy vấn chỉ đọc Production K12 ngày 10/12 xác nhận PostgreSQL 17.12, `admin_users=1`, `student_surveys=36`, `survey_settings=1` và khảo sát đang mở; `auth.users=1`, `auth.identities=1`. Cột, 5 RLS policy và trigger V1 khớp `supabase/schema.sql`.

## Còn cần xác nhận

- Workflow [Supabase Local #3](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48241816543) trên commit `28908c4` đã đạt: migration thật, GoTrue Auth, Function, đổi/cấp lại mật khẩu, RLS A/B và giữ khảo sát V1. Bản vá nonce đã giải quyết lỗi workflow #1 và #2.
- Vercel Function GET đã hoạt động; POST trên Preview chưa qua lớp Vercel Authentication. Dashboard Production chỉ có hai biến frontend; cần bổ sung biến Function server sau phê duyệt. Supabase Production có đúng ba bảng V1 và chưa có migration V2.
- Công cụ PostgreSQL 17 portable đã chạy được dù Docker/WSL laptop lỗi; restore dữ liệu giả trên server local riêng đạt. Tệp connection string K12 vẫn rỗng, nên backup/restore dữ liệu Production chưa chạy. Không chạy migration trước khi bản backup thật khôi phục đạt.
- Học liệu draft cần giáo viên kiểm duyệt trước khi xuất bản.

Xem [kiến trúc/triển khai](./USERNAME_AUTH_AND_DEPLOYMENT.md), [kiểm thử](./TEST_REPORT.md), [bảo mật](./SECURITY_REVIEW.md) và [nguồn học liệu](./CONTENT_SOURCES.md).
