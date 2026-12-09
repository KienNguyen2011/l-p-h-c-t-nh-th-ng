# Trạng thái dự án K12

**09/12/2026.** Nhánh V2 `feature/student-management-v2` đã qua Supabase Local CI. Nhánh làm việc hiện tại: `feature/learning-platform-v3`, tách từ V2. Production vẫn ở V1 khảo sát; K11 không bị tác động. Chưa merge main, chạy migration hoặc deploy Production.

## Đã làm

- Chuyển Admin V2 và Student App sang username; giữ đăng nhập email Admin.
- Thêm Function tạo/cấp lại tài khoản, đổi mật khẩu, migration Auth UUID/RLS và kiểm thử PGlite/API/UI.
- Đã kiểm kê 13 PDF trong learning-resources và ToanMath; tệp gốc bị gitignore. Bản đồ chuyên đề ở [CURRICULUM.md](./CURRICULUM.md).
- Đã soạn gói A3 nguyên bản gồm bài giảng, 6 flashcard, 10 câu hỏi, 4 bài tập/lời giải và lộ trình 10/15/20 phút; kiểm chứng độc lập bằng script. Vì đáp án của commit ddb6a90 đã hiện trong Git công khai, các câu q1–q10 chỉ còn là bản mẫu, không dùng làm bài giao thật. Bản nháp có đáp án được giữ local ngoài Git.
- Đã soạn thêm gói A1 nguyên bản về lập phương trình: 1 bài giảng, 6 flashcard, 8 câu trắc nghiệm, 3 bài tập có lời giải và lộ trình 10/15/20 phút. Kiểm tra toán học độc lập đã đạt; nội dung vẫn là draft local, chờ giáo viên duyệt.
- Thêm workflow Supabase Local trên GitHub Actions với dữ liệu giả để bù việc Docker daemon laptop chưa hoạt động.
- V3 đang triển khai trên nhánh riêng: [CI Supabase Local đầu tiên](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48245951583) đã đạt cho học liệu, đáp án riêng, bài giao, chấm trắc nghiệm tại database, flashcard và sổ tay lỗi sai. Migration tiếp theo thêm bài tập tự luận, nộp bài và giáo viên chấm tay đang chờ CI. Giao diện học sinh và CMS giáo viên đã có bản đầu. Không seed nội dung nháp vào website. Chi tiết ở [LEARNING_PLATFORM_V3.md](./LEARNING_PLATFORM_V3.md).

## Còn cần xác nhận

- Workflow [Supabase Local #3](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48241816543) trên commit `28908c4` đã đạt: migration thật, GoTrue Auth, Function, đổi/cấp lại mật khẩu, RLS A/B và giữ khảo sát V1. Bản vá nonce đã giải quyết lỗi workflow #1 và #2.
- Vercel Function runtime/route, cấu hình Preview an toàn, backup/restore và smoke Production sau phê duyệt.
- V3 cần Supabase Local CI cho bài tập tự luận, kiểm thử CMS và xác nhận giáo viên duyệt học liệu trước khi có nội dung xuất bản. Chưa có bài đánh giá đầu vào, lộ trình tự động hoặc 100 câu đủ chất lượng.
- Học liệu draft cần giáo viên kiểm duyệt trước khi xuất bản.

Xem [kiến trúc/triển khai](./USERNAME_AUTH_AND_DEPLOYMENT.md), [kiểm thử](./TEST_REPORT.md), [bảo mật](./SECURITY_REVIEW.md) và [nguồn học liệu](./CONTENT_SOURCES.md).
