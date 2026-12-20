# Hai gói nháp A4-02 và S1-02

**Trạng thái:** `draft`, chưa được giáo viên duyệt, chưa nhập CMS hoặc giao cho học sinh. JSON có đáp án và script kiểm tra nằm trong `content/drafts/`, bị Git ignore.

| Gói | Trọng tâm | Bài học | Ví dụ | Flashcard | Trắc nghiệm | Tự luận | Lộ trình |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| A4-02 | Tính giá trị sau rút gọn, miền xác định gốc | 1 | 2 | 6 | 10 | 3 | 10/15/20 phút |
| S1-02 | Bảng ghép nhóm và đọc biểu đồ | 1 | 2 | 6 | 10 | 3 | 10/15/20 phút |

A4-02 hướng dẫn đặt `t=√x`, giữ điểm bị loại ở mẫu, thay số và tìm `x` từ giá trị biểu thức. S1-02 dùng bảng số liệu **giả lập** để luyện đọc nhóm nửa kín, tính tần số, phần trăm và góc quạt. Mỗi câu có bốn lựa chọn, lời giải, mức độ và lỗi thường gặp.

**Nguồn định hướng:** PDF S05 trang 1–3 và S06 trang 1–3 trong [danh mục học liệu](./CONTENT_SOURCES.md); đối chiếu [mục ôn tuyển sinh ToanMath](https://thcs.toanmath.com/tai-lieu-toan-on-thi-vao-lop-10). Ví dụ, dữ liệu và câu hỏi K12 được viết riêng; không sao chép đề, hình hoặc lời giải từ nguồn.

**Kiểm chứng:** `verify-a4-02.mjs` kiểm tra điều kiện, phép rút gọn, giá trị tại điểm hợp lệ và điểm bị loại. `verify-s1-02.mjs` kiểm tra tổng tần số, phần trăm, biên nhóm, góc quạt và cỡ mẫu khi thêm quan sát. Cả hai script chạy đạt; `parseDraftPackage` và `lessonBodyOf` cũng nhận cả hai gói. Giáo viên vẫn cần rà soát học thuật và ngôn ngữ trước khi duyệt.
