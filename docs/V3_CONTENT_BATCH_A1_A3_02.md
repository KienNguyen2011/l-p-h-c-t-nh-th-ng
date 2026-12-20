# Hai gói nháp A1-02 và A3-02

**Trạng thái:** `draft`, chưa được giáo viên duyệt, chưa nhập CMS hoặc giao cho học sinh. Nội dung có đáp án và script kiểm tra lưu trong `content/drafts/`, bị Git ignore.

| Gói | Trọng tâm | Bài học | Ví dụ | Flashcard | Trắc nghiệm | Tự luận | Mức độ |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| A1-02 | Giải và phân loại hệ phương trình hai ẩn; bài toán có đơn vị | 1 | 2 | 6 | 10 | 3 | CB–VD |
| A3-02 | Căn chính, miền xác định, giá trị tuyệt đối, nghiệm ngoại lai | 1 | 2 | 6 | 10 | 3 | CB–VD |

Cả hai gói có lộ trình 10/15/20 phút, lời giải từng bước, phương án nhiễu và lỗi thường gặp. A3-02 dùng câu hỏi mới, tách khỏi 10 câu của A3-01 từng lộ trong Git và đã nghỉ hưu. Chỉ giáo viên mới quyết định duyệt và phát hành.

**Nguồn định hướng:** đã xem trực tiếp PDF S02 trang 1–2 về đặt ẩn và giải toán bằng hệ; đối chiếu PDF S05 trang 1–3 về điều kiện căn thức, cùng [danh mục nguồn](./CONTENT_SOURCES.md) và [mục ôn tuyển sinh ToanMath](https://thcs.toanmath.com/tai-lieu-toan-on-thi-vao-lop-10). Không sao chép đề, hình hoặc lời giải từ PDF.

**Kiểm chứng:** `node content/drafts/verify-a1-02.mjs` kiểm tra số nghiệm, nghiệm cụ thể, tham số, đơn vị và đáp án. `node content/drafts/verify-a3-02.mjs` kiểm tra căn chính, miền xác định, biến đổi số học và nghiệm ngoại lai; đồng thời đối chiếu câu hỏi mới với A3-01 đã nghỉ hưu. Cả hai script đã chạy đạt. Vẫn cần giáo viên rà soát ngôn ngữ và mức độ trước khi duyệt.
