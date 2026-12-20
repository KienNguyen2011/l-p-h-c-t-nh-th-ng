# Ba bài nháp ngắn A1-03, S2-02 và A5-01

**Trạng thái:** `draft`, chưa được giáo viên duyệt, chưa nhập CMS hoặc giao bài. JSON có đáp án và script kiểm chứng nằm trong `content/drafts/`, bị Git ignore.

| Gói | Trọng tâm | Bài học | Ví dụ | Flashcard | Trắc nghiệm | Tự luận |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| A1-03 | Phương trình có ẩn ở mẫu và nghiệm bị loại | 1 | 2 | 6 | 8 | 2 |
| S2-02 | Đếm kết quả có thứ tự và không thứ tự | 1 | 2 | 6 | 8 | 2 |
| A5-01 | Đọc đồ thị `y=ax²` | 1 | 2 | 6 | 8 | 2 |

Các bài có lộ trình luyện tập 10/15/20 phút; phần trọng tâm có thể học trong 10–15 phút. Mỗi gói nêu mục tiêu, kiến thức bản chất, ví dụ từng bước, lỗi sai và cách sửa. A1-03 nhấn mạnh điều kiện mẫu khác 0; S2-02 dùng thẻ và đồng xu giả lập để phân biệt vai trò của thứ tự; A5-01 hướng dẫn tìm điểm, hệ số và đọc tính đối xứng của parabol.

**Nguồn định hướng:** PDF S05 trang 1–3, S06 trang 3–6 và S10 trang 3 trong [danh mục học liệu](./CONTENT_SOURCES.md), cùng [mục ôn tuyển sinh ToanMath](https://thcs.toanmath.com/tai-lieu-toan-on-thi-vao-lop-10). Ví dụ và câu hỏi K12 được viết riêng; không chuyển đề hoặc lời giải từ PDF.

**Kiểm chứng:** `verify-a1-03.mjs`, `verify-s2-02.mjs` và `verify-a5-01.mjs` chạy đạt. Cả ba gói cũng qua `parseDraftPackage` và `lessonBodyOf`. Giáo viên cần rà soát học thuật, ngôn ngữ và mức độ trước khi duyệt.
