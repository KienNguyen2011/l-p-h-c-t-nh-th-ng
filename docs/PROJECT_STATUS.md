# Trạng thái dự án K12

**09/12/2026.** Nhánh làm việc: feature/student-management-v2. Production vẫn ở V1 khảo sát; K11 không bị tác động. Các thay đổi username/CI/học liệu đang được hoàn thiện, chưa merge main hoặc deploy Production.

## Đã làm

- Chuyển Admin V2 và Student App sang username; giữ đăng nhập email Admin.
- Thêm Function tạo/cấp lại tài khoản, đổi mật khẩu, migration Auth UUID/RLS và kiểm thử PGlite/API/UI.
- Đã kiểm kê 13 PDF trong learning-resources và ToanMath; tệp gốc bị gitignore. Bản đồ chuyên đề ở [CURRICULUM.md](./CURRICULUM.md).
- Đã soạn gói A3 nguyên bản gồm bài giảng, 6 flashcard, 10 câu hỏi, 4 bài tập/lời giải và lộ trình 10/15/20 phút; kiểm chứng độc lập bằng script. Vì đáp án của commit ddb6a90 đã hiện trong Git công khai, các câu q1–q10 chỉ còn là bản mẫu, không dùng làm bài giao thật. Bản nháp có đáp án được giữ local ngoài Git.
- Đã soạn thêm gói A1 nguyên bản về lập phương trình: 1 bài giảng, 6 flashcard, 8 câu trắc nghiệm, 3 bài tập có lời giải và lộ trình 10/15/20 phút. Kiểm tra toán học độc lập đã đạt; nội dung vẫn là draft local, chờ giáo viên duyệt.
- Thêm workflow Supabase Local trên GitHub Actions với dữ liệu giả để bù việc Docker daemon laptop chưa hoạt động.

## Còn cần xác nhận

- Workflow [Supabase Local #3](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48241816543) trên commit `28908c4` đã đạt: migration thật, GoTrue Auth, Function, đổi/cấp lại mật khẩu, RLS A/B và giữ khảo sát V1. Bản vá nonce đã giải quyết lỗi workflow #1 và #2.
- Vercel Function runtime/route, cấu hình Preview an toàn, backup/restore và smoke Production sau phê duyệt.
- Học liệu draft cần giáo viên kiểm duyệt trước khi xuất bản.

Xem [kiến trúc/triển khai](./USERNAME_AUTH_AND_DEPLOYMENT.md), [kiểm thử](./TEST_REPORT.md), [bảo mật](./SECURITY_REVIEW.md) và [nguồn học liệu](./CONTENT_SOURCES.md).
