# Gói nháp N0, A2 và bản phác thảo đánh giá

**Trạng thái:** `draft`, chưa được giáo viên duyệt, chưa nhập CMS, chưa giao bài. JSON có đáp án và script kiểm chứng chỉ lưu trong `content/drafts/` bị Git ignore.

| Gói | Trọng tâm | Bài học | Ví dụ | Flashcard | Trắc nghiệm | Tự luận |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| N0-01 | Phân số, tỉ lệ và phần trăm làm nền đánh giá đầu vào | 1 | 2 | 6 | 8 | 2 |
| A2-01 | Bất phương trình bậc nhất, đổi chiều khi nhân hoặc chia số âm | 1 | 2 | 6 | 8 | 2 |

Mỗi bài có lộ trình 10/15/20 phút, mục tiêu, kiến thức cốt lõi, ví dụ từng bước, lỗi thường gặp và cách sửa. N0 dùng dữ liệu giả lập; A2 yêu cầu kiểm tra giá trị biên sau khi giải.

**Bản phác thảo đánh giá:** `assessment-blueprints-01.json` chỉ tham chiếu mã gói và mã câu, gồm một đánh giá đầu vào N0 và ba bài cuối chuyên đề A1, A4, S1. Mỗi bản có 8 câu trắc nghiệm cùng bài tự luận tham chiếu. Không chứa đáp án, chưa được tạo thành bài giao trong hệ thống. Script `verify-assessment-blueprints-01.mjs` xác nhận mọi mã tham chiếu tồn tại, đúng chuyên đề và không có trường đáp án.

**Nguồn định hướng:** PDF S06 trang 1–3 cho cách dùng tỉ lệ/phần trăm; danh mục bất phương trình của S05 trong [danh mục nguồn](./CONTENT_SOURCES.md); đối chiếu [mục ôn tuyển sinh ToanMath](https://thcs.toanmath.com/tai-lieu-toan-on-thi-vao-lop-10). Ví dụ, số liệu và lời giải K12 được viết riêng, không sao chép từ PDF.

**Kiểm chứng:** `verify-n0-01.mjs` và `verify-a2-01.mjs` chạy đạt; cả hai gói qua `parseDraftPackage` và `lessonBodyOf`. Giáo viên cần rà soát học thuật, độ khó và cấu trúc đánh giá trước khi duyệt.
