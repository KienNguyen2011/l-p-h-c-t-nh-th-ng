# Cổng phát hành K12 V3

**Trạng thái:** nhánh `feature/learning-platform-v3` đang phát triển. Chưa chạy migration V3 trên Supabase K12 Production, chưa merge `main`, chưa deploy Vercel Production và chưa xuất bản học liệu.

**Kết quả kiểm tra mới ngày 20/12:** đã backup/restore K12 hiện thời, dry run đủ bảy migration V3, nhập 15 gói ở trạng thái draft vào Supabase Local và kiểm thử Chrome với học sinh giả. Số liệu Production và điều kiện phê duyệt mới nhất nằm ở [V3_PRODUCTION_GATE.md](./V3_PRODUCTION_GATE.md); các số liệu lịch sử phía dưới chỉ phản ánh mốc trước đó.

## Phạm vi và dữ liệu hiện có

- Đúng repository `KienNguyen2011/l-p-h-c-t-nh-th-ng`, Supabase project `aefwauddlaywblmnthhg`, Vercel project `lophoctadao/l-p-h-c-t-nh-th-ng-dufb`. K11 không thuộc quy trình.
- Main/Production đang phục vụ V2 tại `c012dd5`. Ba migration V2 đã có trong Production history; V3 gồm bảy file bổ sung liên tiếp `20261209000004` đến `20261209000010` (nền học tập, tự luận, tiến độ, Đúng/Sai, duyệt gói, loại bài đánh giá, trả lời ngắn), cần chạy thử và áp dụng lần lượt sau phê duyệt riêng.
- Trong lần kiểm tra chỉ đọc khi đồng bộ V3, K12 có 36 khảo sát, 1 Admin, 25 hồ sơ học sinh và 26 Auth user. 22 hồ sơ đã liên kết khảo sát; hai hồ sơ `TEST_K12_V2_A/B` không liên kết khảo sát thật và chưa được phép dọn. Các số này cần đo lại ngay trước phát hành vì hệ thống đang hoạt động.
- Archive V2 ngày 10/12 đã restore thử nhưng **không còn là ảnh chụp hiện thời** sau khi có tài khoản mới. Trước bất kỳ migration V3 Production nào phải tạo backup mới, kiểm checksum, restore trên PostgreSQL local riêng và đối chiếu Auth/Admin/khảo sát/hồ sơ, schema, FK, RLS, policy, function.

## Điều kiện đưa V3 lên Production

1. Chốt commit V3, kiểm tra diff không chứa `.local-k12/`, `learning-resources/`, `content/drafts/`, đáp án thật, secret hoặc dữ liệu học sinh. CI Supabase Local trên đúng commit phải đạt build, lint, schema, API, GoTrue/RLS A/B, backup/restore và Playwright.
2. Chạy toàn bộ migration V3 lần lượt trên bản restore **mới**; sau từng migration so sánh dữ liệu V1/V2, lịch sử, ràng buộc, quyền RLS và hành vi website V2. Dừng nếu có sai lệch.
3. Kiểm tra Vercel Preview với dữ liệu giả trong môi trường tách biệt; không gắn `SUPABASE_SECRET_KEY` Production vào Preview. Nếu không có staging cloud riêng, dùng Supabase Local/GitHub Actions và ghi rõ khoảng trống kiểm thử cloud.
4. Chuẩn bị danh mục học liệu nháp, báo cáo kiểm chứng độc lập theo gói, nguồn tham khảo và trạng thái duyệt. Giáo viên xem trước, duyệt và xuất bản riêng. [Mười lăm gói để xem xét](./V3_CONTENT_REVIEW_INDEX.md) có 15 bài/138 câu/40 tự luận/90 flashcard; đánh giá đầu vào và ba bài cuối chuyên đề hiện là blueprint, chưa tạo/duyệt trong database. Câu A3-01 q1–q10 từng lộ đáp án không dùng cho bài giao/đánh giá.
5. Chỉ sau phê duyệt riêng của chủ dự án: tạo backup Production hiện thời, chạy migration V3 Production theo thứ tự đã kiểm thử, xác nhận dữ liệu cũ, rồi merge/deploy Vercel. Sau deploy kiểm tra luồng đăng nhập → bài học → luyện tập → nộp → lời giải → tiến độ → Admin xem kết quả bằng tài khoản giả được phê duyệt.

## Dừng và quay lại

- Nếu UI hoặc Function V3 lỗi nghiêm trọng, chuyển traffic Vercel về deployment V2 đã ghi nhận, tạm ngừng học liệu/bài kiểm tra liên quan; giữ schema V3 cộng thêm để không mất bài nộp. Không chạy `db reset`, không DROP bảng và không restore đè Production.
- Nếu dữ liệu khảo sát, Admin, Auth hoặc học sinh có sai lệch, dừng ngay; đối chiếu backup mới và lịch sử giao dịch trước khi quyết định sửa tiến hoặc phục hồi từng phần có kiểm soát.
- Nội dung sai phải được ẩn/retire theo phiên bản, không sửa khóa đáp án của câu đã phát hành khi đã có bài nộp. Giáo viên duyệt bản thay thế trước khi dùng.

Mục tiêu chi phí bổ sung: 0 đồng trên Supabase Free, Vercel Hobby và GitHub hiện có.
